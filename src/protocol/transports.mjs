// SPDX-License-Identifier: MIT
import { bytes, ProtocolError } from './frame.mjs';

const unavailable = name => new ProtocolError(`${name} is unavailable in this browser or context`, 'API_UNAVAILABLE');
const disconnected = () => new ProtocolError('Device transport disconnected', 'DISCONNECTED');
const assertOpen = transport => { if (!transport.opened) throw disconnected(); };
const cancelled = () => new ProtocolError('Connection cancelled', 'CANCELLED');
const signalError = signal => signal?.reason instanceof ProtocolError ? signal.reason : cancelled();
const owners = new WeakMap();

// Invoke the browser chooser immediately, in the originating click/touch task.
// The API has no chooser AbortSignal: ignore a late selection after cancellation.
function waitForBrowser(operation, { signal, onLateValue } = {}) {
  if (signal?.aborted) return Promise.reject(signalError(signal));
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (value, error) => {
      if (settled) return;
      settled = true; signal?.removeEventListener('abort', abort);
      error ? reject(error) : resolve(value);
    };
    const abort = () => finish(null, signalError(signal));
    signal?.addEventListener('abort', abort, { once: true });
    let pending;
    try { pending = operation(); }
    catch (error) { finish(null, error); return; }
    Promise.resolve(pending).then(value => {
      if (settled) { Promise.resolve().then(() => onLateValue?.(value)).catch(() => {}); return; }
      finish(value);
    }, error => finish(null, error));
  });
}

/** Logical close is immediate; unfinished native cleanup keeps its resource owned. */
class ConnectionScope {
  constructor(resource, { signal, timeoutMs = 30000, busyCode = 'CONNECTION_BUSY', retainPendingOpen = false } = {}, cleanup, onStop) {
    if (signal?.aborted) throw signalError(signal);
    if (!Number.isFinite(timeoutMs) || timeoutMs < 1 || timeoutMs > 120000)
      throw new TypeError('Connection timeout must be 1..120000 ms');
    const owner = owners.get(resource);
    if (owner) throw new ProtocolError(owner.active ? 'Device connection is already in use' : 'Device connection is still closing',
      owner.active ? busyCode : 'CONNECTION_CLOSING');
    this.resource = resource; this.cleanup = cleanup; this.onStop = onStop;
    this.retainPendingOpen = retainPendingOpen; this.pendingOpens = 0; this.cleaning = false; this.cleanupAgain = false;
    this.active = true; this.controller = new AbortController(); this.parentSignal = signal;
    owners.set(resource, this);
    this.parentAbort = () => this.close(signalError(signal));
    signal?.addEventListener('abort', this.parentAbort, { once: true });
    this.timer = setTimeout(() => this.close(new ProtocolError('Device connection timed out', 'CONNECTION_TIMEOUT')), timeoutMs);
  }
  guard() { if (!this.active) throw this.error ?? disconnected(); }
  canCleanNative() { const owner = owners.get(this.resource); return !owner || owner === this; }
  releaseOwner() {
    if (!this.active && !this.cleaning && !this.pendingOpens && owners.get(this.resource) === this) owners.delete(this.resource);
  }
  cleanNative() {
    if (!this.canCleanNative()) return;
    if (this.cleaning) { this.cleanupAgain = true; return; }
    // Late native completion may require another close. Own that cleanup too,
    // so no new open can race an already-issued asynchronous close operation.
    owners.set(this.resource, this); this.cleaning = true;
    const done = () => {
      this.cleaning = false;
      if (this.cleanupAgain) { this.cleanupAgain = false; this.cleanNative(); }
      else this.releaseOwner();
    };
    try {
      const pending = this.cleanup(this);
      if (pending && typeof pending.then === 'function') Promise.resolve(pending).then(done, done);
      else done(); // GATT disconnect is synchronous; BLE can immediately reopen.
    } catch { done(); }
  }
  trackNativeOpen(operation) {
    this.pendingOpens++;
    const done = () => { this.pendingOpens--; this.releaseOwner(); };
    let pending;
    try { pending = operation(); } catch (error) { done(); throw error; }
    return Promise.resolve(pending).then(value => {
      // Serial/USB open can finish after close. Keep its owner until both the
      // native open and its subsequent cleanup settle, without holding the UI.
      if (!this.active) this.cleanNative();
      done(); return value;
    }, error => { done(); throw error; });
  }
  wait(operation, { cleanLate = false } = {}) {
    this.guard();
    const retainOpen = cleanLate && this.retainPendingOpen;
    return waitForBrowser(retainOpen ? () => this.trackNativeOpen(operation) : operation,
      { signal: this.controller.signal, onLateValue: cleanLate && !retainOpen ? () => this.cleanNative() : undefined });
  }
  finishOpening() {
    this.guard(); clearTimeout(this.timer);
    this.parentSignal?.removeEventListener('abort', this.parentAbort);
  }
  close(error = null) {
    if (!this.active) return;
    this.active = false; this.normalClose = error === null; this.error = error ?? disconnected(); clearTimeout(this.timer);
    this.parentSignal?.removeEventListener('abort', this.parentAbort);
    this.controller.abort(this.error); this.onStop?.(this, error);
    // Native close/cancel/abort promises have no portable timeout guarantee.
    // Start best-effort cleanup, but never make cancellation or UI close await it.
    this.cleanNative();
  }
}

/** Each adapter has async read(): Uint8Array|null, write(bytes), close(). One reader only. */
export class WebSerialTransport {
  constructor(port, { baudRate = 38400 } = {}) {
    if (!Number.isInteger(baudRate) || baudRate <= 0) throw new TypeError('Invalid baud rate');
    this.port = port; this.baudRate = baudRate; this.kind = 'serial'; this.opened = false;
    this.protocolProfile = Object.freeze({ wireMode: 'xor', responseChecksum: 'placeholder', maxFrameLength: 383 });
  }
  static async request({ serial = globalThis.navigator?.serial, filters, signal, timeoutMs, ...options } = {}) {
    if (typeof serial?.requestPort !== 'function') throw unavailable('Web Serial');
    const port = await waitForBrowser(() => serial.requestPort(filters ? { filters } : {}), { signal });
    const transport = new WebSerialTransport(port, options); await transport.open({ signal, timeoutMs }); return transport;
  }
  async open(options = {}) {
    if (this.opened) return this;
    const scope = new ConnectionScope(this.port, { ...options, retainPendingOpen: true }, async record => {
      await Promise.allSettled([record.reader?.cancel(), record.writer?.abort()]);
      try { record.reader?.releaseLock(); } catch { /* Browser may release on removal. */ }
      try { record.writer?.releaseLock(); } catch { /* Browser may release on removal. */ }
      if (record.canCleanNative()) {
        if (record.signaled) await this.port.setSignals({requestToSend: false, dataTerminalReady: false}).catch(() => {});
        await this.port.close();
      }
    }, () => { if (this.scope === scope) this.opened = false; });
    this.scope = scope;
    try {
      await scope.wait(() => this.port.open({ baudRate: this.baudRate, dataBits: 8, stopBits: 1, parity: 'none', flowControl: 'none', bufferSize: 4096 }), { cleanLate: true });
      await scope.wait(() => this.port.setSignals({ requestToSend: false, dataTerminalReady: true }));
      scope.signaled = true;
      scope.reader = this.port.readable.getReader(); scope.writer = this.port.writable.getWriter();
      scope.finishOpening(); this.reader = scope.reader; this.writer = scope.writer; this.opened = true;
      return this;
    } catch (error) { scope.close(error); throw error; }
  }
  async read() {
    assertOpen(this); const scope = this.scope;
    try {
      const { value, done } = await scope.wait(() => scope.reader.read());
      return done ? null : bytes(value).slice();
    } catch (error) {
      if (scope.normalClose && error === scope.error) return null;
      throw error;
    }
  }
  async write(value) { assertOpen(this); const scope = this.scope, data = bytes(value).slice(); await scope.wait(() => scope.writer.write(data)); }
  async close() { this.scope?.close(); }
}

function usbResult(result, operation, expectedBytes) {
  if (result.status !== 'ok' || (expectedBytes !== undefined && result.bytesWritten !== expectedBytes))
    throw new ProtocolError(`USB ${operation} failed or transferred a short packet`, 'USB_TRANSFER_FAILED', { status: result.status });
  return result;
}

/** Stock descriptor profile only. VID/PID is a filter, not proof of radio model. */
export class WebUsbTransport {
  constructor(device, { baudRate = 38400 } = {}) {
    this.device = device; this.baudRate = baudRate; this.kind = 'usb'; this.opened = false; this.claimed = [];
    this.protocolProfile = Object.freeze({ wireMode: 'xor', responseChecksum: 'placeholder', maxFrameLength: 383 });
  }
  static async request({ usb = globalThis.navigator?.usb, signal, timeoutMs, ...options } = {}) {
    if (typeof usb?.requestDevice !== 'function') throw unavailable('WebUSB');
    const device = await waitForBrowser(() => usb.requestDevice({ filters: [{ vendorId: 0x36b7, productId: 0x0001 }] }), { signal });
    const transport = new WebUsbTransport(device, options); await transport.open({ signal, timeoutMs }); return transport;
  }
  async open(options = {}) {
    if (this.opened) return this;
    const d = this.device;
    if (d.vendorId !== 0x36b7 || d.productId !== 0x0001)
      throw new ProtocolError('USB IDs differ from the inspected stock descriptor', 'UNKNOWN_USB_PROFILE');
    const scope = new ConnectionScope(d, { ...options, retainPendingOpen: true }, async record => {
      // Closing USB aborts a pending transfer; releasing its interface first can wait on IN.
      if (record.canCleanNative()) await d.close();
      if (this.scope === record) this.claimed = [];
    }, () => { if (this.scope === scope) this.opened = false; });
    this.scope = scope; this.claimed = [];
    try {
      await scope.wait(() => d.open(), { cleanLate: true });
      if (!d.configuration || d.configuration.configurationValue !== 1) await scope.wait(() => d.selectConfiguration(1));
      const comm = d.configuration.interfaces.find(i => i.interfaceNumber === 0);
      const data = d.configuration.interfaces.find(i => i.interfaceNumber === 1);
      const ca = comm?.alternates.find(a => a.interfaceClass === 2 && a.interfaceSubclass === 2);
      const da = data?.alternates.find(a => a.interfaceClass === 0x0a &&
        a.endpoints.some(e => e.type === 'bulk' && e.direction === 'in' && e.endpointNumber === 1) &&
        a.endpoints.some(e => e.type === 'bulk' && e.direction === 'out' && e.endpointNumber === 2));
      if (!ca || !da) throw new ProtocolError('USB interface/endpoint profile differs from stock', 'UNKNOWN_USB_PROFILE');
      for (const [iface, alt] of [[comm, ca], [data, da]]) {
        await scope.wait(() => d.claimInterface(iface.interfaceNumber)); this.claimed.push(iface.interfaceNumber);
        await scope.wait(() => d.selectAlternateInterface(iface.interfaceNumber, alt.alternateSetting));
      }
      const line = new Uint8Array(7); new DataView(line.buffer).setUint32(0, this.baudRate, true); line[6] = 8;
      usbResult(await scope.wait(() => d.controlTransferOut({ requestType: 'class', recipient: 'interface', request: 0x20, value: 0, index: 0 }, line)), 'SET_LINE_CODING', 7);
      // Assert DTR for older K10 custom builds while leaving RTS low.
      usbResult(await scope.wait(() => d.controlTransferOut({ requestType: 'class', recipient: 'interface', request: 0x22, value: 1, index: 0 })), 'SET_CONTROL_LINE_STATE');
      scope.finishOpening(); this.opened = true;
      return this;
    } catch (error) { scope.close(error); throw error; }
  }
  async read() {
    assertOpen(this);
    const result = usbResult(await this.scope.wait(() => this.device.transferIn(1, 64)), 'IN');
    return result.data ? bytes(result.data).slice() : new Uint8Array();
  }
  async write(value) {
    assertOpen(this); const data = bytes(value);
    // Browser/device bulk transport performs 64-byte USB packetization.
    usbResult(await this.scope.wait(() => this.device.transferOut(2, data)), 'OUT', data.length);
  }
  async close() { this.scope?.close(); }
}

/** Bounded notification queue: overflow fails instead of silently losing framing bytes. */
export class ByteQueue {
  constructor(maxBytes = 32768) { this.maxBytes = maxBytes; this.items = []; this.length = 0; this.waiter = null; this.closed = false; }
  push(value) {
    if (this.closed) return;
    const data = bytes(value).slice(); if (!data.length) return;
    if (this.waiter) { const w = this.waiter; this.waiter = null; w.resolve(data); return; }
    if (this.length + data.length > this.maxBytes) { this.close(new ProtocolError('Transport input overflow', 'INPUT_OVERFLOW')); return; }
    this.items.push(data); this.length += data.length;
  }
  read() {
    if (this.items.length) { const data = this.items.shift(); this.length -= data.length; return Promise.resolve(data); }
    if (this.error) return Promise.reject(this.error);
    if (this.closed) return Promise.resolve(null);
    if (this.waiter) return Promise.reject(new ProtocolError('Only one transport reader is allowed', 'CONCURRENT_READ'));
    return new Promise((resolve, reject) => { this.waiter = { resolve, reject }; });
  }
  close(error = null) {
    this.closed = true; this.error = error; this.items = []; this.length = 0;
    if (this.waiter) { const w = this.waiter; this.waiter = null; error ? w.reject(error) : w.resolve(null); }
  }
}

function bleUuid(value, key) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (typeof value !== 'string' || !uuid.test(value.trim()))
    throw new ProtocolError(`Explicit canonical ${key} required`, 'BLE_PROFILE_REQUIRED');
  return value.trim().toLowerCase();
}

/** Whitelist settings, so UI state, BluetoothDevice handles and passwords cannot be exported. */
export function normalizeBleProfile(profile) {
  if (!profile || typeof profile !== 'object' || Array.isArray(profile))
    throw new ProtocolError('BLE profile must be an object', 'BLE_PROFILE_REQUIRED');
  const result = {};
  for (const key of ['serviceUuid', 'writeUuid', 'notifyUuid']) result[key] = bleUuid(profile[key], key);
  if (!['withResponse', 'withoutResponse'].includes(profile.writeMode))
    throw new ProtocolError('Explicit BLE writeMode required', 'BLE_PROFILE_REQUIRED');
  if (!['plain', 'xor'].includes(profile.wireMode) || !['placeholder', 'crc16-x25', 'crc16-x25-or-placeholder'].includes(profile.responseChecksum))
    throw new ProtocolError('Explicit BLE wireMode and responseChecksum required', 'BLE_PROFILE_REQUIRED');
  const size = profile.mtuPayload ?? 20;
  if (!Number.isInteger(size) || size < 1 || size > 244) throw new ProtocolError('BLE payload size must be 1..244', 'BLE_PROFILE_REQUIRED');
  const writeStrategy = profile.writeStrategy ?? 'chunked', interWriteDelayMs = profile.interWriteDelayMs ?? 0;
  const lengthConvention = profile.lengthConvention ?? 'cps-0.56';
  if (!['chunked', 'whole-frame'].includes(writeStrategy) ||
      (writeStrategy === 'whole-frame' && profile.writeMode !== 'withResponse'))
    throw new ProtocolError('BLE whole-frame writes require withResponse', 'BLE_PROFILE_REQUIRED');
  if (!Number.isInteger(interWriteDelayMs) || interWriteDelayMs < 0 || interWriteDelayMs > 1000)
    throw new ProtocolError('BLE frame delay must be 0..1000 ms', 'BLE_PROFILE_REQUIRED');
  if (!['cps-0.56', 'android-k8'].includes(lengthConvention))
    throw new ProtocolError('Explicit K8 request length convention required', 'BLE_PROFILE_REQUIRED');
  return Object.freeze({ ...result, writeMode: profile.writeMode, wireMode: profile.wireMode,
    responseChecksum: profile.responseChecksum, mtuPayload: size, writeStrategy, interWriteDelayMs, lengthConvention });
}

/** APK 1.1.0-68 AOT call/data flow, not a hardware acceptance claim. See docs/ble-profile.md. */
export const DEFAULT_K8_BLE_PROFILE = normalizeBleProfile({
  serviceUuid: '0000ff12-0000-1000-8000-00805f9b34fb',
  writeUuid: '0000fff2-0000-1000-8000-00805f9b34fb',
  notifyUuid: '0000fff3-0000-1000-8000-00805f9b34fb',
  writeMode: 'withResponse', wireMode: 'plain', responseChecksum: 'crc16-x25-or-placeholder',
  writeStrategy: 'whole-frame', interWriteDelayMs: 120, mtuPayload: 20, lengthConvention: 'android-k8',
});

const BLE_PROFILE_FORMAT = 'uv-k10pro-ble-profile';
const BLE_MODEL = 'UV-K10-PRO-K8';

/** A connection configuration is portable; it does not certify the attached radio's model. */
export function serializeBleProfile(profile) {
  return JSON.stringify({ format: BLE_PROFILE_FORMAT, version: 1, model: BLE_MODEL,
    profile: normalizeBleProfile(profile) }, null, 2) + '\n';
}

export function parseBleProfile(text) {
  if (typeof text !== 'string' || text.length > 16384 || new TextEncoder().encode(text).length > 16384)
    throw new ProtocolError('BLE profile must be a JSON file no larger than 16 KiB', 'INVALID_BLE_PROFILE_FILE');
  let document;
  try { document = JSON.parse(text.replace(/^\uFEFF/, '')); }
  catch { throw new ProtocolError('Invalid BLE profile JSON', 'INVALID_BLE_PROFILE_FILE'); }
  if (!document || document.format !== BLE_PROFILE_FORMAT || document.version !== 1 || document.model !== BLE_MODEL)
    throw new ProtocolError('BLE profile format, version or radio model does not match UV-K10 Pro / K8', 'INVALID_BLE_PROFILE_FILE');
  return normalizeBleProfile(document.profile);
}

const GATT_PROPERTIES = Object.freeze(['broadcast', 'read', 'writeWithoutResponse', 'write',
  'notify', 'indicate', 'authenticatedSignedWrites', 'reliableWrite', 'writableAuxiliaries']);

/** Inspect exactly the user-supplied service; never probe candidate UUIDs or send K8 commands. */
export async function discoverBleCharacteristics({ serviceUuid, bluetooth = globalThis.navigator?.bluetooth,
  device: grantedDevice, signal, timeoutMs } = {}) {
  serviceUuid = bleUuid(serviceUuid, 'serviceUuid');
  if (!grantedDevice && typeof bluetooth?.requestDevice !== 'function') throw unavailable('Web Bluetooth');
  // A peripheral need not advertise every service. The chooser is still explicit,
  // and optionalServices grants access only to this one supplied service.
  const device = grantedDevice ?? await waitForBrowser(() => bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: [serviceUuid] }), { signal });
  if (!device?.gatt) throw new ProtocolError('Selected Bluetooth device has no GATT server', 'BLE_GATT_UNAVAILABLE');
  if (device.gatt.connected)
    throw new ProtocolError('Disconnect the active Bluetooth session before inspecting its service', 'BLE_DISCOVERY_BUSY');
  const scope = new ConnectionScope(device, { signal, timeoutMs, busyCode: 'BLE_CONNECTION_BUSY' }, record => {
    if (record.canCleanNative()) device.gatt.disconnect();
  });
  try {
    const server = await scope.wait(() => device.gatt.connect(), { cleanLate: true });
    const service = await scope.wait(() => server.getPrimaryService(serviceUuid));
    const characteristics = await scope.wait(() => service.getCharacteristics());
    return { device, serviceUuid, characteristics: characteristics.map(characteristic => ({
      uuid: bleUuid(characteristic.uuid, 'characteristic UUID'),
      properties: Object.fromEntries(GATT_PROPERTIES.map(key => [key, characteristic.properties?.[key] === true])),
    })) };
  } finally {
    // No notification subscription, characteristic read, HELLO, or data write is
    // performed here. Reconnection must acquire fresh service/characteristic objects.
    scope.close();
  }
}

function checkBleCharacteristics(tx, rx, profile) {
  const writeProperty = profile.writeMode === 'withResponse' ? 'write' : 'writeWithoutResponse';
  const writeMethod = profile.writeMode === 'withResponse' ? 'writeValueWithResponse' : 'writeValueWithoutResponse';
  if (tx?.properties?.[writeProperty] !== true || typeof tx?.[writeMethod] !== 'function')
    throw new ProtocolError(`Selected BLE characteristic does not support ${profile.writeMode}`, 'BLE_CHARACTERISTIC_MISMATCH');
  if (!(rx?.properties?.notify === true || rx?.properties?.indicate === true) || typeof rx?.startNotifications !== 'function')
    throw new ProtocolError('Selected BLE receive characteristic does not support notifications or indications', 'BLE_CHARACTERISTIC_MISMATCH');
}

/** Model-scoped APK preset or explicit profile; GATT properties are rechecked on connection. */
export class WebBluetoothTransport {
  constructor(device, profile) {
    this.profile = normalizeBleProfile(profile); this.device = device; this.kind = 'ble'; this.opened = false;
    this.protocolProfile = Object.freeze({ wireMode: this.profile.wireMode, responseChecksum: this.profile.responseChecksum,
      lengthConvention: this.profile.lengthConvention, maxFrameLength: 199 });
    this.queue = new ByteQueue(); this.writeSequence = Promise.resolve(); this.connectionGeneration = 0;
  }
  static async request({ bluetooth = globalThis.navigator?.bluetooth, device: grantedDevice, signal, timeoutMs, ...input } = {}) {
    const profile = normalizeBleProfile(input); if (!grantedDevice && typeof bluetooth?.requestDevice !== 'function') throw unavailable('Web Bluetooth');
    // The official K8 App scans without service filters. A GATT service need
    // not appear in advertisements; grant only this explicit service, then
    // check its exact characteristics instead of guessing other services.
    const device = grantedDevice ?? await waitForBrowser(() => bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: [profile.serviceUuid] }), { signal });
    const transport = new WebBluetoothTransport(device, profile); await transport.open({ signal, timeoutMs }); return transport;
  }
  async open({ signal, timeoutMs } = {}) {
    if (this.opened) return this;
    if (!this.device?.gatt) throw new ProtocolError('Selected Bluetooth device has no GATT server', 'BLE_GATT_UNAVAILABLE');
    if (this.device.gatt.connected)
      throw new ProtocolError('Disconnect the active GATT connection before opening another session', 'BLE_CONNECTION_BUSY');
    const generation = this.connectionGeneration + 1, queue = new ByteQueue();
    const scope = new ConnectionScope(this.device, { signal, timeoutMs, busyCode: 'BLE_CONNECTION_BUSY' }, record => {
      record.rx?.removeEventListener('characteristicvaluechanged', record.notify);
      this.device.removeEventListener('gattserverdisconnected', record.disconnected);
      if (record.canCleanNative()) this.device.gatt.disconnect();
    }, (record, error) => {
      queue.close(error);
      if (this.scope === record) { this.connectionGeneration++; this.opened = false; }
    });
    this.scope = scope; this.connectionGeneration = generation; this.queue = queue;
    // A stalled promise from an old browser connection must not hold the new queue.
    this.writeSequence = Promise.resolve();
    scope.disconnected = () => {
      // A browser may deliver an older queued disconnect event after reconnect.
      if (!this.device.gatt.connected) scope.close(disconnected());
    };
    this.device.addEventListener('gattserverdisconnected', scope.disconnected);
    try {
      const server = await scope.wait(() => this.device.gatt.connect(), { cleanLate: true });
      const service = await scope.wait(() => server.getPrimaryService(this.profile.serviceUuid));
      scope.tx = await scope.wait(() => service.getCharacteristic(this.profile.writeUuid));
      scope.rx = this.profile.writeUuid === this.profile.notifyUuid ? scope.tx
        : await scope.wait(() => service.getCharacteristic(this.profile.notifyUuid));
      checkBleCharacteristics(scope.tx, scope.rx, this.profile);
      scope.notify = event => {
        if (scope.active && this.scope === scope && generation === this.connectionGeneration) queue.push(event.target.value);
      };
      scope.rx.addEventListener('characteristicvaluechanged', scope.notify);
      await scope.wait(() => scope.rx.startNotifications());
      if (!this.device.gatt.connected || queue.closed) throw disconnected();
      scope.finishOpening(); this.server = server; this.tx = scope.tx; this.rx = scope.rx;
      this.opened = true; return this;
    } catch (error) { scope.close(error); throw error; }
  }
  async read() { return this.queue.read(); }
  async write(value) {
    assertOpen(this); const data = bytes(value).slice();
    if (this.profile.writeStrategy === 'whole-frame' && data.length > 512)
      throw new ProtocolError('BLE characteristic values cannot exceed 512 bytes', 'FRAME_TOO_LONG');
    // Replies can arrive before the platform write promise completes. Preserve
    // frame ordering and the APK's post-frame pacing across that race.
    const generation = this.connectionGeneration, scope = this.scope;
    const operation = this.writeSequence.then(() => this._write(data, generation, scope));
    this.writeSequence = operation.catch(() => {}); return operation;
  }
  async _write(data, generation, scope) {
    const checkConnection = () => {
      assertOpen(this);
      if (generation !== this.connectionGeneration || this.scope !== scope) throw disconnected();
      scope.guard();
    };
    checkConnection(); if (!data.length) return;
    const { mtuPayload, writeMode, writeStrategy, interWriteDelayMs } = this.profile;
    try {
      if (writeStrategy === 'whole-frame') {
        // Web Bluetooth has no requestMtu/allowLongWrite control. Hand the whole
        // value to the browser; do not retry failed long writes as byte chunks.
        await scope.wait(() => scope.tx.writeValueWithResponse(data));
      } else {
        for (let i = 0; i < data.length; i += mtuPayload) {
          checkConnection(); const chunk = data.slice(i, i + mtuPayload);
          if (writeMode === 'withResponse') await scope.wait(() => scope.tx.writeValueWithResponse(chunk));
          else await scope.wait(() => scope.tx.writeValueWithoutResponse(chunk));
        }
      }
      checkConnection();
      if (interWriteDelayMs) await scope.wait(() => new Promise(resolve => setTimeout(resolve, interWriteDelayMs)));
      checkConnection();
    } catch (error) {
      // A failed value write may have had a partial effect. Do not continue a
      // queued stream after it, or silently change framing/packet boundaries.
      if (this.scope === scope) scope.close(error);
      throw error;
    }
  }
  async close() { this.scope?.close(); }
}

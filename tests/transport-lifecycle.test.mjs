// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import { WebBluetoothTransport, WebSerialTransport, WebUsbTransport, discoverBleCharacteristics,
  DEFAULT_K8_BLE_PROFILE, ProtocolError } from '../src/protocol/index.mjs';

const tick = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const promptly = promise => Promise.race([promise, tick().then(() => assert.fail('Logical cancellation/close did not settle by the next task'))]);

function fakeWired(kind) {
  const calls = [];
  const reader = { async cancel() { calls.push('cancel'); }, releaseLock() { calls.push('release-reader'); } };
  const writer = { async abort() { calls.push('abort'); }, releaseLock() { calls.push('release-writer'); } };
  const resource = {
    vendorId: 0x36b7, productId: 1,
    configuration: { configurationValue: 1, interfaces: [
      { interfaceNumber: 0, alternates: [{ alternateSetting: 0, interfaceClass: 2, interfaceSubclass: 2, endpoints: [] }] },
      { interfaceNumber: 1, alternates: [{ alternateSetting: 0, interfaceClass: 10, endpoints: [
        { endpointNumber: 1, type: 'bulk', direction: 'in' }, { endpointNumber: 2, type: 'bulk', direction: 'out' },
      ] }] },
    ] },
    async open() { calls.push('open'); }, async close() { calls.push('close'); },
    async setSignals() { calls.push('settings'); }, async claimInterface() { calls.push('settings'); },
    async selectAlternateInterface() {},
    async controlTransferOut(_setup, data) { return { status: 'ok', bytesWritten: data?.length ?? 0 }; },
    readable: { getReader() { return reader; } }, writable: { getWriter() { return writer; } },
  };
  const Transport = kind === 'serial' ? WebSerialTransport : WebUsbTransport;
  return { calls, resource, reader, writer, Transport, transport: new Transport(resource) };
}

function fakeBle() {
  const calls = [], deviceEvents = new Map(), notifications = new Map();
  const tx = { properties: { write: true }, async writeValueWithResponse(value) { calls.push(['write', [...value]]); } };
  const rx = { uuid: DEFAULT_K8_BLE_PROFILE.notifyUuid, properties: { notify: true },
    addEventListener(name, fn) { notifications.set(name, fn); }, removeEventListener(name, fn) { if (notifications.get(name) === fn) notifications.delete(name); },
    async startNotifications() { calls.push(['subscribe']); } };
  const service = { async getCharacteristic(uuid) { calls.push(['characteristic', uuid]); return uuid === DEFAULT_K8_BLE_PROFILE.writeUuid ? tx : rx; },
    async getCharacteristics() { calls.push(['enumerate']); return [rx]; } };
  const server = { async getPrimaryService(uuid) { calls.push(['service', uuid]); return service; } };
  const device = { addEventListener(name, fn) { deviceEvents.set(name, fn); },
    removeEventListener(name, fn) { if (deviceEvents.get(name) === fn) deviceEvents.delete(name); },
    gatt: { connected: false, async connect() { calls.push(['connect']); this.connected = true; return server; },
      disconnect() { calls.push(['disconnect']); this.connected = false; } } };
  return { calls, deviceEvents, notifications, tx, rx, server, service, device,
    notify(value) { notifications.get('characteristicvaluechanged')?.({ target: { value: new DataView(Uint8Array.from(value).buffer) } }); } };
}

test('all browser choosers run in the click task and late selections after cancellation are never opened', async () => {
  for (const [Transport, key, method, profile] of [
    [WebSerialTransport, 'serial', 'requestPort', {}], [WebUsbTransport, 'usb', 'requestDevice', {}],
    [WebBluetoothTransport, 'bluetooth', 'requestDevice', DEFAULT_K8_BLE_PROFILE],
  ]) {
    const chosen = deferred(), controller = new AbortController(); let chooserCalls = 0, opened = 0;
    const device = { async open() { opened++; }, gatt: { async connect() { opened++; } } };
    const pending = Transport.request({ ...profile, signal: controller.signal, [key]: { [method]() { chooserCalls++; return chosen.promise; } } });
    assert.equal(chooserCalls, 1, 'chooser must be invoked before the request method first yields');
    controller.abort(); await assert.rejects(pending, { code: 'CANCELLED' }); chosen.resolve(device); await tick();
    assert.equal(opened, 0);
    await assert.rejects(Transport.request({ ...profile, signal: controller.signal, [key]: { [method]() { chooserCalls++; } } }), { code: 'CANCELLED' });
    assert.equal(chooserCalls, 1);
  }
});

test('cancelled late GATT connect is disconnected without service requests or protocol writes', async () => {
  const mock = fakeBle(), connect = deferred(), controller = new AbortController();
  mock.device.gatt.connect = () => connect.promise.then(() => { mock.device.gatt.connected = true; return mock.server; });
  const pending = WebBluetoothTransport.request({ ...DEFAULT_K8_BLE_PROFILE, device: mock.device, signal: controller.signal });
  controller.abort(); await assert.rejects(pending, { code: 'CANCELLED' });
  connect.resolve(); await tick();
  assert.equal(mock.device.gatt.connected, false); assert.equal(mock.calls.some(([name]) => ['service', 'subscribe', 'write'].includes(name)), false);
  assert.equal(mock.deviceEvents.size, 0); assert.equal(mock.notifications.size, 0);
});

test('a late cancelled GATT result cannot disconnect a newer owner of the same device', async () => {
  const mock = fakeBle(), firstConnect = deferred(), controller = new AbortController();
  const immediate = mock.device.gatt.connect.bind(mock.device.gatt); let attempts = 0;
  mock.device.gatt.connect = () => ++attempts === 1 ? firstConnect.promise.then(() => { mock.device.gatt.connected = true; return mock.server; }) : immediate();
  const first = WebBluetoothTransport.request({ ...DEFAULT_K8_BLE_PROFILE, device: mock.device, signal: controller.signal });
  controller.abort(); await assert.rejects(first, { code: 'CANCELLED' });
  const current = await WebBluetoothTransport.request({ ...DEFAULT_K8_BLE_PROFILE, device: mock.device, interWriteDelayMs: 0 });
  const disconnects = mock.calls.filter(([name]) => name === 'disconnect').length;
  firstConnect.resolve(); await tick();
  assert.equal(mock.calls.filter(([name]) => name === 'disconnect').length, disconnects);
  assert.equal(mock.device.gatt.connected, true); assert.equal(current.opened, true);
  mock.notify([4, 5]); assert.deepEqual(await current.read(), Uint8Array.of(4, 5)); await current.close();
});

test('GATT setup timeout also cleans late native completion', async () => {
  const mock = fakeBle(), connect = deferred();
  mock.device.gatt.connect = () => connect.promise.then(() => { mock.device.gatt.connected = true; return mock.server; });
  await assert.rejects(WebBluetoothTransport.request({ ...DEFAULT_K8_BLE_PROFILE, device: mock.device, timeoutMs: 5 }), { code: 'CONNECTION_TIMEOUT' });
  connect.resolve(); await tick(); assert.equal(mock.device.gatt.connected, false);
  assert.equal(mock.calls.some(([name]) => name === 'write'), false);
});

test('discovery cancellation ignores late enumeration and performs no notifications or radio commands', async () => {
  const mock = fakeBle(), enumeration = deferred(), controller = new AbortController();
  mock.service.getCharacteristics = () => enumeration.promise;
  const pending = discoverBleCharacteristics({ serviceUuid: DEFAULT_K8_BLE_PROFILE.serviceUuid, device: mock.device, signal: controller.signal });
  await tick(); controller.abort(); await assert.rejects(pending, { code: 'CANCELLED' });
  enumeration.resolve([mock.rx]); await tick(); assert.equal(mock.device.gatt.connected, false);
  assert.equal(mock.calls.some(([name]) => ['subscribe', 'write'].includes(name)), false);
});

test('old notifications and a stalled old write cannot enter or block a reopened BLE connection', async () => {
  const mock = fakeBle(), transport = await WebBluetoothTransport.request({ ...DEFAULT_K8_BLE_PROFILE,
    device: mock.device, interWriteDelayMs: 0 });
  const oldNotify = mock.notifications.get('characteristicvaluechanged'), stuck = deferred(), oldWrite = mock.tx.writeValueWithResponse;
  mock.tx.writeValueWithResponse = () => stuck.promise;
  const pendingWrite = transport.write(Uint8Array.of(1));
  const checkedWrite = assert.rejects(pendingWrite, { code: 'DISCONNECTED' }); await tick();
  await transport.close(); await checkedWrite; mock.tx.writeValueWithResponse = oldWrite;
  await transport.open();
  oldNotify({ target: { value: new DataView(Uint8Array.of(99).buffer) } });
  mock.notify([7]); assert.deepEqual(await transport.read(), Uint8Array.of(7));
  await transport.write(Uint8Array.of(2)); assert.deepEqual(mock.calls.filter(([name]) => name === 'write'), [['write', [2]]]);
  stuck.reject(new Error('old browser operation finally failed')); await tick(); assert.equal(transport.opened, true);
  await transport.close();
});

test('a physical BLE disconnect removes callbacks, closes pending reads and allows a clean reopen', async () => {
  const mock = fakeBle(), transport = await WebBluetoothTransport.request({ ...DEFAULT_K8_BLE_PROFILE, device: mock.device });
  mock.deviceEvents.get('gattserverdisconnected')();
  assert.equal(transport.opened, true, 'a queued old event cannot close a currently connected GATT server');
  const pendingRead = assert.rejects(transport.read(), { code: 'DISCONNECTED' });
  mock.device.gatt.connected = false; mock.deviceEvents.get('gattserverdisconnected')(); await pendingRead;
  assert.equal(transport.opened, false); assert.equal(mock.deviceEvents.size, 0); assert.equal(mock.notifications.size, 0);
  await transport.open(); mock.notify([8]); assert.deepEqual(await transport.read(), Uint8Array.of(8)); await transport.close();
});

test('late USB/serial opens after cancellation close without programming or interface setup', async () => {
  for (const kind of ['usb', 'serial']) {
    const opened = deferred(), controller = new AbortController(); let closes = 0, settings = 0;
    const resource = { vendorId: 0x36b7, productId: 1, async open() { await opened.promise; },
      async close() { closes++; }, async selectConfiguration() { settings++; }, async setSignals() { settings++; } };
    const Transport = kind === 'usb' ? WebUsbTransport : WebSerialTransport;
    const transport = new Transport(resource), pending = transport.open({ signal: controller.signal });
    controller.abort(); await assert.rejects(pending, { code: 'CANCELLED' });
    opened.resolve(); await tick(); assert.equal(transport.opened, false); assert.equal(settings, 0); assert.ok(closes >= 1);
  }
});

test('Serial/USB cancellation returns its original error while native close never finishes', async () => {
  for (const kind of ['serial', 'usb']) {
    const mock = fakeWired(kind), nativeOpen = deferred(), nativeClose = deferred(), controller = new AbortController();
    mock.resource.open = () => { mock.calls.push('open'); return nativeOpen.promise; };
    mock.resource.close = () => { mock.calls.push('close'); return nativeClose.promise; };
    const reason = new ProtocolError('cancel this connection only', 'CANCELLED');
    const pending = mock.transport.open({ signal: controller.signal });
    controller.abort(reason);
    await assert.rejects(promptly(pending), error => error === reason);
    await promptly(mock.transport.close()); assert.equal(mock.transport.opened, false);
    await assert.rejects(mock.transport.open(), { code: 'CONNECTION_CLOSING' });
    await assert.rejects(new mock.Transport(mock.resource).open(), { code: 'CONNECTION_CLOSING' });
    nativeOpen.resolve(); await tick();
    assert.deepEqual(mock.calls, ['open', 'close'], 'late open cannot initiate setup or a concurrent native close');
    await assert.rejects(mock.transport.open(), { code: 'CONNECTION_CLOSING' });
    nativeClose.resolve(); await tick();
    assert.deepEqual(mock.calls, ['open', 'close', 'close'], 'late open is cleaned before releasing ownership');
    await mock.transport.open(); assert.equal(mock.transport.opened, true);
    await mock.transport.close(); await tick();
  }
});

test('Serial/USB connection timeout returns even when native cleanup never finishes', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const kind of ['serial', 'usb']) {
    const mock = fakeWired(kind), nativeOpen = deferred(), nativeClose = deferred();
    mock.resource.open = () => { mock.calls.push('open'); return nativeOpen.promise; };
    mock.resource.close = () => { mock.calls.push('close'); return nativeClose.promise; };
    const pending = mock.transport.open({ timeoutMs: 30000 });
    t.mock.timers.tick(30000);
    await assert.rejects(promptly(pending), { code: 'CONNECTION_TIMEOUT' });
    assert.equal(mock.transport.opened, false); assert.deepEqual(mock.calls, ['open', 'close']);
    await assert.rejects(new mock.Transport(mock.resource).open(), { code: 'CONNECTION_CLOSING' });
    nativeOpen.resolve(); nativeClose.resolve(); await tick();
  }
});

test('Serial logical close does not wait for a stalled reader cancel or writer abort', async () => {
  for (const blocked of ['cancel', 'abort']) {
    const mock = fakeWired('serial'), cleanup = deferred(), nativeRead = deferred();
    const stream = blocked === 'cancel' ? mock.reader : mock.writer;
    stream[blocked] = () => { mock.calls.push(blocked); return cleanup.promise; };
    mock.reader.read = () => nativeRead.promise;
    await mock.transport.open(); const pendingRead = mock.transport.read();
    await promptly(mock.transport.close()); assert.equal(await promptly(pendingRead), null);
    assert.equal(mock.transport.opened, false);
    assert.ok(mock.calls.includes('cancel')); assert.ok(mock.calls.includes('abort'));
    assert.equal(mock.calls.includes('close'), false, 'native port close waits for stream locks in the background');
    await assert.rejects(new mock.Transport(mock.resource).open(), { code: 'CONNECTION_CLOSING' });
    cleanup.resolve(); await tick();
    assert.ok(mock.calls.includes('release-reader')); assert.ok(mock.calls.includes('release-writer'));
    assert.equal(mock.calls.at(-1), 'close');
    await mock.transport.open();
    nativeRead.resolve({ value: Uint8Array.of(99), done: false }); await tick();
    assert.equal(mock.transport.opened, true, 'a late old native read cannot close the new logical session');
    await mock.transport.close(); await tick();
  }
});

test('an already-issued native Serial/USB close cannot race a new owner', async () => {
  for (const kind of ['serial', 'usb']) {
    const mock = fakeWired(kind), nativeClose = deferred();
    mock.resource.close = async () => { mock.calls.push('close-start'); await nativeClose.promise; mock.calls.push('close-done'); };
    await mock.transport.open(); await promptly(mock.transport.close());
    const next = new mock.Transport(mock.resource);
    await assert.rejects(next.open(), { code: 'CONNECTION_CLOSING' });
    assert.equal(mock.calls.filter(name => name === 'open').length, 1);
    nativeClose.resolve(); await tick(); await next.open();
    const secondOpen = mock.calls.lastIndexOf('open');
    assert.ok(secondOpen > mock.calls.indexOf('close-done'));
    await tick(); assert.equal(next.opened, true);
    await next.close(); await tick();
  }
});

test('Serial/USB retain a cancelled native open after its first cleanup has already finished', async () => {
  for (const kind of ['serial', 'usb']) {
    const mock = fakeWired(kind), nativeOpen = deferred(), controller = new AbortController();
    mock.resource.open = () => { mock.calls.push('open'); return nativeOpen.promise; };
    const pending = mock.transport.open({ signal: controller.signal });
    controller.abort(); await assert.rejects(promptly(pending), { code: 'CANCELLED' }); await tick();
    assert.deepEqual(mock.calls, ['open', 'close']);
    await assert.rejects(new mock.Transport(mock.resource).open(), { code: 'CONNECTION_CLOSING' });
    nativeOpen.resolve(); await tick(); assert.deepEqual(mock.calls, ['open', 'close', 'close']);
    await mock.transport.open(); await mock.transport.close(); await tick();
  }
});

test('a Serial/USB setup failure preserves the original error while cleanup remains pending', async () => {
  for (const kind of ['serial', 'usb']) {
    const mock = fakeWired(kind), nativeClose = deferred(), failure = new Error('original setup failure');
    const setup = kind === 'serial' ? 'setSignals' : 'claimInterface';
    mock.resource[setup] = async () => { throw failure; };
    mock.resource.close = () => nativeClose.promise;
    await assert.rejects(promptly(mock.transport.open()), error => error === failure);
    await promptly(mock.transport.close());
    await assert.rejects(mock.transport.open(), { code: 'CONNECTION_CLOSING' });
    nativeClose.resolve(); await tick();
  }
});

// SPDX-License-Identifier: MIT
// Real app + DOM integration using synthetic browser APIs and device memory.
// No Android browser process, BLE radio, or physical UV-K10 Pro is exercised.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { WebBluetoothTransport } from '../src/protocol/transports.mjs';
import { MockTransport } from '../src/protocol/mock-transport.mjs';
import { COMMAND, CHUNK_SIZE } from '../src/protocol/frame.mjs';
import { CONFIG_BYTES, READ_REGIONS } from '../src/core/profile.mjs';
import { createDemoWorkspace } from '../src/demo.mjs';

const { JSDOM, VirtualConsole } = createRequire(import.meta.url)('jsdom');
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');

function environment(bluetooth) {
  const errors = [], timers = new Set(), originalTimeout = globalThis.setTimeout;
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => errors.push(error));
  const dom = new JSDOM(html, { url: 'https://example.test/uv-k10pro-web/', pretendToBeVisual: true, virtualConsole });
  const { window } = dom;
  // Simulate only the modal properties/events used by the real app, as in
  // ui-dom.test.mjs. Capability detection still runs in production code.
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new window.Event('close')); };
  Object.defineProperties(window.navigator, {
    userAgent: { configurable: true, value: 'Mozilla/5.0 (Linux; Android 15; Synthetic) AppleWebKit/537.36 Chrome/148.0.0.0 Mobile Safari/537.36' },
    bluetooth: { configurable: true, value: bluetooth },
  });
  window.addEventListener('error', event => errors.push(event.error || new Error(event.message)));
  window.addEventListener('unhandledrejection', event => errors.push(event.reason));
  const unhandled = reason => errors.push(reason);
  process.on('unhandledRejection', unhandled);
  const replacements = {
    window, document: window.document, navigator: window.navigator,
    Event: window.Event, CustomEvent: window.CustomEvent, AbortController: window.AbortController,
    File: window.File, Node: window.Node, HTMLElement: window.HTMLElement, isSecureContext: true,
    setTimeout(callback, milliseconds, ...args) {
      const timer = originalTimeout(callback, milliseconds, ...args); timers.add(timer); return timer;
    },
  };
  const originals = new Map();
  for (const [key, value] of Object.entries(replacements)) {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  return { window, errors, cleanup() {
    for (const timer of timers) clearTimeout(timer);
    process.off('unhandledRejection', unhandled);
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key];
    }
    window.close();
  } };
}

async function eventually(predicate, message, timeoutMs = 3000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) { if (predicate()) return; await delay(5); }
  assert.ok(predicate(), message);
}
function required(selector, root = document) {
  const result = root.querySelector(selector); assert.ok(result, `Missing ${selector}`); return result;
}
function namedButton(name, root = document) {
  const result = [...root.querySelectorAll('button')].find(button => button.textContent.trim() === name);
  assert.ok(result, `Missing button: ${name}`); return result;
}
async function press(button) {
  assert.equal(button.disabled, false, `Disabled: ${button.textContent}`); button.click(); await delay(0);
}
function change(field, value) {
  if (field.type === 'checkbox') field.checked = value; else field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  field.dispatchEvent(new Event('change', { bubbles: true }));
}
function submit(form) { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }
async function nav(view) { await press(required(`.nav-item[data-view="${view}"]`)); }
async function editFirstChannel(name) {
  await press(required('#view-host tbody tr .cell-actions button'));
  change(required('[data-field-key="name"]', required('#editor-dialog')), name);
  submit(required('#editor-dialog form'));
  await eventually(() => !required('#editor-dialog').open, 'Channel editor did not save');
  assert.ok(required('#view-host tbody tr').textContent.includes(name));
}
async function chooseBluetooth() {
  await press(required('#connect-button'));
  const dialog = required('#connection-dialog');
  assert.equal(dialog.open, true);
  assert.equal(required('[data-transport="ble"]', dialog).getAttribute('aria-pressed'), 'true', 'Android capability detection should select the available BLE method');
  assert.equal(required('[data-transport="serial"]', dialog).disabled, true);
  assert.equal(required('[data-transport="usb"]', dialog).disabled, true);
  change(required('#connection-model-confirm', dialog), true);
  assert.equal(namedButton('选择设备并连接', dialog).disabled, false);
  submit(required('form', dialog));
}

function lateBluetoothDevice(window) {
  const counters = { connections: 0, writes: [] };
  const device = new window.EventTarget();
  const characteristic = new window.EventTarget();
  characteristic.properties = { write: true, writeWithoutResponse: true, notify: true };
  characteristic.startNotifications = async () => characteristic;
  characteristic.writeValueWithResponse = async value => { counters.writes.push(new Uint8Array(value).slice()); };
  characteristic.writeValueWithoutResponse = characteristic.writeValueWithResponse;
  const server = { getPrimaryService: async () => ({ getCharacteristic: async () => characteristic }) };
  device.gatt = {
    connected: false,
    async connect() { counters.connections++; this.connected = true; return server; },
    disconnect() {
      const wasConnected = this.connected; this.connected = false;
      if (wasConnected) device.dispatchEvent(new window.Event('gattserverdisconnected'));
    },
  };
  return { device, counters };
}

test('real app: cancelling the actual BLE chooser ignores a late device and preserves offline edits', async () => {
  let resolveChooser, chooserCalls = 0;
  const env = environment({ requestDevice() { chooserCalls++; return new Promise(resolve => { resolveChooser = resolve; }); } });
  const { device, counters } = lateBluetoothDevice(env.window);
  try {
    // Do not stub WebBluetoothTransport.request in this test: the real
    // adapter must propagate cancellation from the real app's controller.
    await import('../src/app.mjs?connection-cancel');
    await press(namedButton('载入演示工作区'));
    await editFirstChannel('KEEPLOCAL');
    const dirtyBefore = required('#summary-changes').textContent;
    assert.notEqual(dirtyBefore.trim(), '0 字节');
    await chooseBluetooth();
    assert.equal(chooserCalls, 1, 'The chooser must run in the original submit gesture');
    assert.equal(required('#connection-state').textContent, '连接中');
    assert.equal(required('#connection-dialog').open, false);
    assert.equal(required('#read-button').disabled, true);

    await press(required('#cancel-button'));
    await eventually(() => required('#connection-state').textContent === '未连接', 'Cancellation left the app connecting');
    assert.equal(required('#cancel-button').disabled, true);
    assert.equal(required('#connect-button').disabled, false);
    resolveChooser(device);
    await delay(0); await delay(0);
    assert.equal(counters.connections, 0, 'A device selected after cancellation must never open GATT');
    assert.deepEqual(counters.writes, [], 'A cancelled choice must not send HELLO or any characteristic value');
    assert.equal(required('#connection-state').textContent, '未连接');
    assert.equal(required('#read-button').disabled, true);
    assert.match(required('#workspace-mode').textContent, /演示/);
    assert.match(required('#view-host tbody tr').textContent, /KEEPLOCAL/);
    assert.equal(required('#summary-changes').textContent, dirtyBefore);
    await press(required('#write-button'));
    assert.equal(required('#write-review-confirm').disabled, true);
    assert.equal(namedButton('确认写入设备', required('#preview-dialog')).disabled, true);
    assert.deepEqual(env.errors.map(String), []);
  } finally {
    // Also release a still-pending synthetic chooser if an earlier assertion
    // failed, so no asynchronous work leaks into the following app instance.
    const cancel = document.querySelector('#cancel-button');
    if (cancel && !cancel.disabled) cancel.click();
    resolveChooser?.(device); await delay(0); device.gatt.disconnect(); await delay(0);
    env.cleanup();
  }
});

test('real app: synthetic idle link loss revokes an approved write preview and reconnect requires a new read', async () => {
  const env = environment({ requestDevice() { throw new Error('Synthetic test must use the explicit MockTransport override'); } });
  const originalRequest = WebBluetoothTransport.request;
  const transports = [], connectionRequests = [], memory = createDemoWorkspace().data;
  // This replaces only device selection/opening. The real ProgrammingSession,
  // HELLO, full configuration reads, app workspace and UI gates all execute.
  WebBluetoothTransport.request = async options => {
    connectionRequests.push(options);
    const transport = new MockTransport({ memory, fragments: [512] });
    transports.push(transport); return transport;
  };
  try {
    await import('../src/app.mjs?connection-idle-close');
    await chooseBluetooth();
    await eventually(() => required('#connection-state').textContent === '已连接' && required('#cancel-button').disabled, 'Synthetic session did not connect');
    assert.equal(connectionRequests.length, 1);
    assert.equal(connectionRequests[0].selectedModel, 'UV-K10 Pro');
    assert.equal(connectionRequests[0].modelConfirmed, true);
    assert.equal(transports[0].requests.filter(request => request.command === COMMAND.HELLO).length, 1);
    assert.equal(required('#read-button').disabled, false);
    await press(required('#read-button'));
    await eventually(() => required('#workspace-mode').classList.contains('is-device') && required('#cancel-button').disabled,
      'The synthetic full read did not establish the real app workspace', 15000);
    const reads = transports[0].requests.filter(request => request.command === COMMAND.READ);
    assert.equal(reads.reduce((sum, request) => sum + request.count, 0), CONFIG_BYTES);
    const expectedReads = READ_REGIONS.flatMap(region => Array.from({ length: Math.ceil(region.length / CHUNK_SIZE) }, (_, index) => ({
      address: region.address + index * CHUNK_SIZE, count: Math.min(CHUNK_SIZE, region.length - index * CHUNK_SIZE),
    })));
    assert.deepEqual(reads.map(({ address, count }) => ({ address, count })), expectedReads, 'Every configuration region must come from the current synthetic session');
    await nav('live');
    assert.equal(namedButton('同步一次位置与时间').disabled, false, 'Current authenticated synthetic session should authorize live controls');
    await nav('channels');
    await editFirstChannel('LINKLOCAL');
    const dirtyBefore = required('#summary-changes').textContent;
    await press(required('#write-button'));
    const preview = required('#preview-dialog'), review = required('#write-review-confirm'), write = namedButton('确认写入设备', preview);
    assert.equal(review.disabled, false, 'A freshly read current-session baseline should allow review');
    change(review, true);
    assert.equal(write.disabled, false, 'The review should be committable before the idle link loss');

    // Close with no request outstanding: the session's reader must inform
    // the app without waiting for the user to try another device operation.
    const requestCount = transports[0].requests.length;
    await transports[0].close();
    await eventually(() => required('#connection-state').textContent !== '已连接', 'Idle link loss did not reach the app UI');
    assert.equal(required('#read-button').disabled, true);
    assert.equal(review.disabled, true, 'An already-open review checkbox must lose authorization immediately');
    assert.equal(write.disabled, true, 'An already-approved write button must lose authorization immediately');
    change(review, true);
    assert.equal(write.disabled, true, 'A stale checkbox event must not restore the old write authorization');
    write.click(); await delay(0);
    assert.equal(transports[0].requests.length, requestCount, 'No operation may reach the closed transport');
    assert.equal(transports[0].requests.some(request => request.command === COMMAND.WRITE), false);
    assert.match(required('#view-host tbody tr').textContent, /LINKLOCAL/);
    assert.equal(required('#summary-changes').textContent, dirtyBefore);
    // The toolbar may still offer a local difference preview while offline;
    // only the actual device commit is revoked, preserving useful editing.
    await press(namedButton('返回编辑', preview));
    await nav('live');
    assert.equal(namedButton('发送一次').disabled, true);
    assert.equal(namedButton('同步一次位置与时间').disabled, true);
    await nav('channels');

    await chooseBluetooth();
    await eventually(() => required('#connection-state').textContent === '已连接' && required('#cancel-button').disabled, 'Synthetic reconnection did not complete');
    assert.equal(connectionRequests.length, 2, 'An ordinary reconnect must request a new transport');
    assert.equal(connectionRequests[1].device, undefined, 'An ordinary reconnect must not reuse a previously selected BLE device');
    assert.equal(connectionRequests[1].reuseDiscoveredDevice, false, 'Reusing discovery is an explicit one-dialog choice');
    assert.notEqual(transports[0], transports[1]);
    assert.equal(required('#read-button').disabled, false);
    assert.deepEqual(transports[1].requests.map(request => request.command), [COMMAND.HELLO], 'Reconnection alone must not read, write, or inherit a configuration baseline');
    assert.match(required('#view-host tbody tr').textContent, /LINKLOCAL/);
    assert.equal(required('#summary-changes').textContent, dirtyBefore);
    change(review, true);
    assert.equal(write.disabled, true, 'A previously revoked preview must remain invalid after reconnect');
    await press(required('#write-button'));
    assert.equal(required('#write-review-confirm').disabled, true, 'Local edits from the old session must require a new read before writing');
    assert.equal(namedButton('确认写入设备', required('#preview-dialog')).disabled, true);
    assert.match(required('#preview-dialog').textContent, /本次设备配置/);
    assert.deepEqual(env.errors.map(String), []);
  } finally {
    WebBluetoothTransport.request = originalRequest;
    for (const transport of transports) await transport.close();
    await delay(0); env.cleanup();
  }
});

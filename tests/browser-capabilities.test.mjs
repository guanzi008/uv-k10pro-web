// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectBrowserCapabilities, formatConnectionError, ProtocolError } from '../src/protocol/index.mjs';

const interfaces = () => ({ serial: { requestPort() { assert.fail('Detection must not open a chooser'); } },
  usb: { requestDevice() { assert.fail('Detection must not open a chooser'); } },
  bluetooth: { requestDevice() { assert.fail('Detection must not open a chooser'); } } });

test('Android connection detection supports current Serial APIs and prefers the available K8 BLE path', () => {
  const result = inspectBrowserCapabilities({ navigator: { ...interfaces(), userAgent: 'Mozilla/5.0 (Linux; Android 16) Chrome/148.0.0.0 Mobile' },
    document: {}, secureContext: true, topLevel: true });
  assert.equal(result.platform, 'android'); assert.equal(result.serial, true); assert.equal(result.usb, true); assert.equal(result.ble, true);
  assert.equal(result.recommendedTransport, 'ble'); assert.match(result.serialReason, /148/);
  assert.equal(Object.isFrozen(result), true);
});

test('capability decisions use real methods and policy instead of browser name allowlists', () => {
  const result = inspectBrowserCapabilities({ navigator: { userAgent: 'Firefox/151.0', serial: interfaces().serial,
    bluetooth: {}, usb: { requestDevice: true } }, document: {}, secureContext: true, topLevel: true });
  assert.equal(result.serial, true); assert.equal(result.usb, false); assert.equal(result.ble, false);
  assert.equal(result.recommendedTransport, 'serial');
  const blocked = inspectBrowserCapabilities({ navigator: interfaces(), secureContext: true, topLevel: false,
    document: { permissionsPolicy: { allowsFeature: name => name !== 'bluetooth' } } });
  assert.equal(blocked.serial, true); assert.equal(blocked.ble, false); assert.match(blocked.bleReason, /权限策略/);
  assert.match(blocked.environmentSummary, /嵌入/);
});

test('insecure contexts stay offline and embedded/mobile hints do not override actual APIs', () => {
  const insecure = inspectBrowserCapabilities({ navigator: interfaces(), document: {}, secureContext: false, topLevel: true });
  assert.equal(insecure.serial, false); assert.equal(insecure.usb, false); assert.equal(insecure.ble, false);
  assert.equal(insecure.recommendedTransport, null); assert.match(insecure.environmentSummary, /离线/);
  assert.match(insecure.bleReason, /HTTP 局域网/);
  const embedded = inspectBrowserCapabilities({ navigator: { ...interfaces(), userAgent: 'Linux; Android 14; wv) MicroMessenger' },
    document: {}, secureContext: true, topLevel: true });
  assert.equal(embedded.ble, true); assert.equal(embedded.embedded, true); assert.match(embedded.environmentSummary, /完整浏览器/);
  const ios = inspectBrowserCapabilities({ navigator: { userAgent: 'Macintosh', maxTouchPoints: 5 }, document: {}, secureContext: true, topLevel: true });
  assert.equal(ios.platform, 'ios'); assert.equal(ios.recommendedTransport, null);
});

test('missing or throwing policy inspection is unknown rather than a fabricated denial', () => {
  for (const document of [{}, { featurePolicy: { allowsFeature() { throw new Error('not supported'); } } }]) {
    const result = inspectBrowserCapabilities({ navigator: interfaces(), document, secureContext: true, topLevel: true });
    assert.equal(result.ble, true);
  }
});

test('connection errors explain permission, cancellation, long connection waits and GATT failures', () => {
  assert.match(formatConnectionError(new ProtocolError('cancel', 'CANCELLED'), 'ble'), /已取消/);
  assert.match(formatConnectionError(new ProtocolError('timeout', 'CONNECTION_TIMEOUT'), 'ble'), /超时/);
  assert.match(formatConnectionError({ name: 'SecurityError' }, 'ble'), /HTTPS/);
  assert.match(formatConnectionError({ name: 'NotFoundError' }, 'ble'), /附近设备/);
  assert.match(formatConnectionError({ name: 'NetworkError' }, 'ble'), /GATT/);
  assert.match(formatConnectionError(new ProtocolError('busy', 'BLE_CONNECTION_BUSY'), 'ble'), /已有连接/);
  assert.match(formatConnectionError(new ProtocolError('closing', 'CONNECTION_CLOSING'), 'serial'), /清理.*不能重新打开/);
  assert.equal(formatConnectionError(new Error('a specific protocol error'), 'ble'), 'a specific protocol error');
});

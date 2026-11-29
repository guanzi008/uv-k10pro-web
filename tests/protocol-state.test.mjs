// SPDX-License-Identifier: MIT
// Synthetic transport lifecycle tests, not a physical Bluetooth acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ProgrammingSession } from '../src/protocol/session.mjs';
import { MockTransport } from '../src/protocol/mock-transport.mjs';

const options = { selectedModel: 'UV-K10 Pro', sessionToken: 0x11223344, timeoutMs: 100 };

test('idle transport loss immediately publishes loss of write capability', async () => {
  const transport = new MockTransport(), session = new ProgrammingSession(transport, options), changes = [];
  session.onStateChange(change => changes.push(change));
  await session.connect();
  assert.deepEqual(changes.map(change => change.state), ['connecting', 'connected']);
  assert.equal(changes.at(-1).writeEnabled, true);
  // No request is pending: the UI must still hear the loss of this link.
  await transport.close();
  await session.readerTask;
  assert.equal(changes.at(-1).state, 'error');
  assert.equal(changes.at(-1).previousState, 'connected');
  assert.equal(changes.at(-1).error.code, 'DISCONNECTED');
  assert.equal(changes.at(-1).connected, false);
  assert.equal(changes.at(-1).writeEnabled, false);
  await session.close();
  await session.close();
  assert.deepEqual(changes.map(change => change.state), ['connecting', 'connected', 'error', 'closed']);
});

test('cancelled handshake reports cancellation without publishing a connected state', async () => {
  const transport = new MockTransport(), session = new ProgrammingSession(transport, options), changes = [];
  transport.dropReplies = true;
  session.onStateChange(change => changes.push(change));
  const controller = new AbortController(), pending = session.connect({ signal: controller.signal });
  queueMicrotask(() => controller.abort());
  await assert.rejects(pending, { code: 'CANCELLED' });
  assert.equal(changes.some(change => change.connected), false);
  assert.equal(changes.at(-1).error.code, 'CANCELLED');
  await session.close();
});

test('state subscribers can unsubscribe and cannot interrupt protocol cleanup', async () => {
  const transport = new MockTransport(), session = new ProgrammingSession(transport, options), changes = [];
  assert.throws(() => session.onStateChange(null), TypeError);
  const unsubscribe = session.onStateChange(change => changes.push(change.state));
  session.onStateChange(() => { throw new Error('view rendering failed'); });
  session.onStateChange(async () => { throw new Error('async view failed'); });
  await session.connect();
  unsubscribe();
  await session.close();
  await Promise.resolve();
  assert.deepEqual(changes, ['connecting', 'connected']);
  assert.equal(transport.opened, false);
  assert.equal(session.state, 'closed');
  assert.equal(session.diagnostics.stateListenerErrors, 6);
});

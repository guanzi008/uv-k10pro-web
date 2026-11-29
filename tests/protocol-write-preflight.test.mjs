// SPDX-License-Identifier: MIT
// Synthetic protocol peer; stock instruction checks are separate evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ProgrammingSession, MockTransport, COMMAND } from '../src/protocol/index.mjs';

async function fixture() {
  const transport = new MockTransport({ fragments: [512] });
  for (let i = 0; i < 8192; i++) transport.memory[0x50000 + i] = (i * 19 + 7) % 251;
  const session = new ProgrammingSession(transport, { selectedModel: 'UV-K10 Pro', sessionToken: 0x12345678, timeoutMs: 100 });
  await session.connect(); return { session, transport };
}

test('a changed baseline in a later sector prevents all resource writes', async () => {
  const { session, transport } = await fixture();
  try {
    const expected = transport.memory.slice(0x50020, 0x51080), desired = expected.slice();
    desired[0] ^= 1; desired[desired.length - 1] ^= 1;
    transport.memory[0x51030] ^= 1;
    let persisted = false;
    await assert.rejects(session.writeMemory(0x50020, desired, { expectedOriginal: expected,
      onPrepared() { persisted = true; } }), { code: 'STALE_BASELINE' });
    assert.equal(persisted, false);
    assert.equal(transport.requests.some(request => request.command === COMMAND.WRITE), false);
    assert.equal(session.connected, true);
  } finally { await session.close(); }
});

test('one atomic resource backup receives complete neighboring sectors and can stop the first write', async () => {
  const { session, transport } = await fixture();
  try {
    const before = transport.memory.slice(0x50000, 0x52000), expected = before.slice(0xffe, 0x1002);
    const desired = expected.map(value => value ^ 1); let prepared = 0;
    await assert.rejects(session.writeMemory(0x50ffe, desired, { expectedOriginal: expected,
      async onPrepared(snapshot) {
        prepared++;
        assert.deepEqual(snapshot.backups.map(item => [item.address, item.data.length]), [[0x50000, 4096], [0x51000, 4096]]);
        assert.deepEqual(snapshot.backups[0].data, before.subarray(0, 4096));
        assert.deepEqual(snapshot.backups[1].data, before.subarray(4096));
        assert.equal(snapshot.writeBytes, 8192);
        assert.equal(transport.requests.some(request => request.command === COMMAND.WRITE), false);
        throw new Error('Synthetic persistent storage failure');
      } }), /persistent storage failure/);
    assert.equal(prepared, 1);
    assert.equal(transport.requests.some(request => request.command === COMMAND.WRITE), false);
    assert.deepEqual(transport.memory.slice(0x50000, 0x52000), before);
  } finally { await session.close(); }
});

test('resource preflight and sector reconstruction preserve adjacent bytes and isolate backup callback buffers', async () => {
  const { session, transport } = await fixture();
  try {
    const before = transport.memory.slice(0x50000, 0x52000), expected = before.slice(0xffe, 0x1002);
    const desired = expected.map(value => value ^ 1), after = before.slice(); after.set(desired, 0xffe);
    let prepared = false; const phases = new Set();
    transport.onRequest = request => { if (request.command === COMMAND.WRITE) assert.equal(prepared, true); };
    const result = await session.writeMemory(0x50ffe, desired, { expectedOriginal: expected,
      onPrepared(snapshot) { prepared = true; snapshot.backups.forEach(item => item.data.fill(0)); },
      onProgress(event) { phases.add(event.operation); } });
    assert.equal(result.verified, true); assert.equal(result.writtenBytes, 8192);
    assert.deepEqual(transport.memory.slice(0x50000, 0x52000), after);
    assert.deepEqual(result.backups[0].data, before.subarray(0, 4096));
    assert.deepEqual(phases, new Set(['write-preflight', 'write-verified']));
    assert.throws(() => session.writeMemory(0x50000, desired, { expectedOriginal: Uint8Array.of(0) }), { code: 'INVALID_ARGUMENT' });
  } finally { await session.close(); }
});

for (const [name, changedAddress] of [['neighbor', 0x50010], ['target', 0x50020]]) {
  test(`a ${name} changed while persisting the recovery snapshot prevents the first high-sector write`, async () => {
    const { session, transport } = await fixture();
    try {
      const before = transport.memory.slice(0x50000, 0x51000);
      const expected = before.slice(0x20, 0x30), desired = expected.map(value => value ^ 1);
      const changed = before.slice(); changed[changedAddress - 0x50000] ^= 0x80;
      let prepared = 0;
      await assert.rejects(session.writeMemory(0x50020, desired, { expectedOriginal: expected,
        onPrepared(snapshot) {
          prepared++;
          assert.deepEqual(snapshot.backups[0].data, before);
          transport.memory[changedAddress] = changed[changedAddress - 0x50000];
        } }), error => {
        assert.equal(error.code, 'STALE_BASELINE');
        assert.equal(error.details.address, 0x50000);
        assert.equal(error.mayHaveModifiedDevice, false);
        assert.equal(error.recovery.length, 1);
        assert.deepEqual(error.recovery[0].data, before);
        return true;
      });
      assert.equal(prepared, 1);
      assert.equal(transport.requests.some(request => request.command === COMMAND.WRITE), false);
      assert.deepEqual(transport.memory.slice(0x50000, 0x51000), changed);
      assert.equal(session.connected, false);
    } finally { await session.close(); }
  });
}

test('a later high-sector change stops that sector and retains recovery after earlier writes', async () => {
  const { session, transport } = await fixture();
  try {
    const before = transport.memory.slice(0x50000, 0x52000);
    const expected = before.slice(0xffe, 0x1002), desired = expected.map(value => value ^ 1);
    const after = before.slice(); after.set(desired.subarray(0, 2), 0xffe); after[0x1010] ^= 0x80;
    let prepared = false, changed = false;
    transport.onRequest = request => {
      if (request.command === COMMAND.WRITE && request.address === 0x50000) {
        assert.equal(prepared, true);
        transport.memory[0x51010] = after[0x1010]; changed = true;
      }
    };
    await assert.rejects(session.writeMemory(0x50ffe, desired, { expectedOriginal: expected,
      onPrepared(snapshot) {
        prepared = true;
        assert.deepEqual(snapshot.backups.map(item => [item.address, item.data.length]), [[0x50000, 4096], [0x51000, 4096]]);
      } }), error => {
      assert.equal(error.code, 'STALE_BASELINE');
      assert.equal(error.details.address, 0x51000);
      assert.equal(error.mayHaveModifiedDevice, true);
      assert.equal(error.recovery.length, 2);
      assert.deepEqual(error.recovery[0].data, before.subarray(0, 4096));
      assert.deepEqual(error.recovery[1].data, before.subarray(4096));
      return true;
    });
    assert.equal(changed, true);
    const writes = transport.requests.filter(request => request.command === COMMAND.WRITE);
    assert.equal(writes.length, 32);
    assert.ok(writes.every(request => request.address >= 0x50000 && request.address < 0x51000));
    assert.deepEqual(transport.memory.slice(0x50000, 0x52000), after);
    assert.equal(session.connected, false);
  } finally { await session.close(); }
});

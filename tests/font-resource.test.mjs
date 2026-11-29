// SPDX-License-Identifier: MIT
// Synthetic resources and a framed protocol peer. No vendor font, physical
// radio, browser transport, or durable-storage behavior is simulated as proven.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  FONT_RESOURCE_RANGE, FONT_FILE_ACCEPT, MAX_FONT_FILE_BYTES,
  fontAccess, importFontFile, fontReadLength, readFontSnapshot,
  isCurrentFontSnapshot, invalidateFontSnapshot, serializeFontSnapshot,
  createFontWritePlan, executeFontWrite,
} from '../src/core/font-resource.mjs';
import { ProgrammingSession, MockTransport, COMMAND } from '../src/protocol/index.mjs';

const START = 0x50000, END = 0x1ff000, SECTOR = 4096;
const utf8 = value => new TextEncoder().encode(value);
const digest = value => createHash('sha256').update(value).digest('hex');
const pattern = (length, seed = 7) => Uint8Array.from({ length }, (_, index) => (index * 19 + seed) % 251);
const spans = value => value.ranges.map(({ address, length }) => [address, length]);
const writes = transport => transport.requests.filter(request => request.command === COMMAND.WRITE);
const difference = (a, b) => a.reduce((count, value, index) => count + Number(value !== b[index]), 0);

function backupObject(segments, overrides = {}) {
  return {
    format: 'uv-k10pro-font-backup', version: 1, profile: 'UV-K10-PRO-K8',
    kind: 'resource-backup', name: 'Synthetic resource backup', created_at: '2026-11-29T00:00:00Z',
    segments: segments.map(({ address, data }) => ({
      address, length: data.length, sha256: digest(data), data: Buffer.from(data).toString('base64'),
    })), ...overrides,
  };
}
const packageBytes = (segments, overrides) => utf8(JSON.stringify(backupObject(segments, overrides)));
const contents = segment => Uint8Array.from(Buffer.from(segment.data, 'base64'));

async function fixture(t, options = {}) {
  const { sessionOptions, ...transportOptions } = options;
  const transport = new MockTransport({ fragments: [512], ...transportOptions });
  if (!options.memory) transport.memory.set(pattern(4 * SECTOR), START);
  const session = new ProgrammingSession(transport, {
    selectedModel: 'UV-K10 Pro', sessionToken: 0x12345678, timeoutMs: 500, ...sessionOptions,
  });
  t.after(() => session.close());
  await session.connect();
  return { session, transport };
}

test('font import is offline, hashes the supplied raw file, and records CPS padding without exposing mutable payloads', async () => {
  assert.equal(FONT_RESOURCE_RANGE.address, START);
  assert.equal(FONT_RESOURCE_RANGE.length, END - START);
  assert.equal(MAX_FONT_FILE_BYTES, 12 * 1024 * 1024);
  assert.match(FONT_FILE_ACCEPT, /\.zk/i);
  assert.match(FONT_FILE_ACCEPT, /\.k10font/);
  assert.deepEqual([fontAccess(null).canRead, fontAccess(null).canWrite], [false, false]);
  const raw = pattern(129, 41), expectedHash = digest(raw);
  const image = await importFontFile(raw, 'synthetic.ZK');
  raw.fill(0);
  assert.equal(image.valid, true);
  assert.equal(image.bytes, 129);
  assert.equal(image.sha256, expectedHash);
  assert.equal(Object.isFrozen(image), true);
  assert.equal(Object.isFrozen(image.ranges), true);
  assert.equal(Object.isFrozen(image.warnings), true);
  assert.deepEqual(spans(image), [[START, 256]]);
  assert.equal(fontReadLength(image), SECTOR);
  assert.ok(image.warnings.some(warning => /型号/.test(warning)));
  assert.throws(() => fontReadLength({ ...image }), { code: 'FONT_INVALID_IMAGE' });
});

test('raw resource import rejects empty, oversized, wrong-extension and recognizable non-resource files', async t => {
  const vector = pattern(256);
  new DataView(vector.buffer).setUint32(0, 0x20008000, true);
  new DataView(vector.buffer).setUint32(4, 0x08002001, true);
  const cases = [
    ['empty', new Uint8Array(), 'empty.ZK'],
    ['beyond resource window', new Uint8Array(END - START + 1), 'too-large.ZK'],
    ['beyond parser limit', new Uint8Array(MAX_FONT_FILE_BYTES + 1), 'too-large.k10font'],
    ['MCU extension', pattern(256), 'firmware.bin'],
    ['Windows PE', Uint8Array.of(0x4d, 0x5a, 0, 0), 'renamed.ZK'],
    ['ELF', Uint8Array.of(0x7f, 0x45, 0x4c, 0x46), 'renamed.ZK'],
    ['ZIP', Uint8Array.of(0x50, 0x4b, 3, 4), 'renamed.ZK'],
    ['ARM MCU vectors', vector, 'renamed.ZK'],
    ['renamed configuration JSON', utf8('{"format":"uv-k10pro-project","regions":[]}'), 'renamed.ZK'],
  ];
  for (const [name, data, filename] of cases) await t.test(name, async () => {
    await assert.rejects(importFontFile(data, filename), error => /^(FONT_INVALID_FILE|FONT_RANGE)$/.test(error.code));
  });
});

test('resource backup import validates model scope, exact bytes, canonical base64 and non-overlapping whole-sector ranges', async t => {
  const segment = { address: START, data: pattern(SECTOR) };
  const cases = [
    ['wrong format', value => { value.format = 'uv-k10pro-project'; }],
    ['unknown version', value => { value.version = 2; }],
    ['other model', value => { value.profile = 'UV-K5'; }],
    ['unknown backup kind', value => { value.kind = 'firmware'; }],
    ['no segments', value => { value.segments = []; }],
    ['missing segment', value => { value.segments = [null]; }],
    ['address below resources', value => { value.segments[0].address = START - SECTOR; }],
    ['address beyond handler', value => { value.segments[0].address = END; }],
    ['non-numeric address', value => { value.segments[0].address = String(START); }],
    ['non-sector address', value => { value.segments[0].address++; }],
    ['partial sector', value => { value.segments[0].length--; }],
    ['overlap', value => { value.segments.push({ ...value.segments[0] }); }],
    ['descending order', value => {
      value.segments = [{ ...value.segments[0], address: START + SECTOR }, value.segments[0]];
    }],
    ['data does not match checksum', value => { value.segments[0].sha256 = '0'.repeat(64); }],
    ['invalid checksum syntax', value => { value.segments[0].sha256 = 'not-a-hash'; }],
    ['truncated base64', value => { value.segments[0].data = value.segments[0].data.slice(0, -4); }],
    ['base64 whitespace', value => { value.segments[0].data = ' ' + value.segments[0].data.slice(1); }],
    ['noncanonical base64 padding bits', value => {
      const data = new Uint8Array(SECTOR);
      value.segments[0].sha256 = digest(data);
      value.segments[0].data = Buffer.from(data).toString('base64').slice(0, -3) + 'B==';
    }],
  ];
  for (const [name, mutate] of cases) await t.test(name, async () => {
    const value = backupObject([segment]); mutate(value);
    await assert.rejects(importFontFile(utf8(JSON.stringify(value)), 'invalid.k10font'),
      error => /^(FONT_INVALID_FILE|FONT_RANGE|FONT_HASH_MISMATCH)$/.test(error.code));
  });
  await assert.rejects(importFontFile(Uint8Array.of(0xff, 0xfe, 0xff), 'invalid.k10font'), { code: 'FONT_INVALID_FILE' });
  const raw = packageBytes([segment]);
  const image = await importFontFile(raw, 'valid.k10font');
  assert.equal(image.sha256, digest(raw));
  assert.deepEqual(spans(image), [[START, SECTOR]]);
  assert.equal(fontReadLength(image), SECTOR);
});

test('font access requires the supported live identity and normal password authentication', async t => {
  for (const options of [{ firmware: '8.99.99' }, { paramsVersion: 1 }, { sessionOptions: { selectedModel: 'UV-K5' } }]) {
    const { session, transport } = await fixture(t, options);
    assert.equal(fontAccess(session).canRead, false);
    assert.equal(fontAccess(session).canWrite, false);
    await assert.rejects(readFontSnapshot(session, { length: SECTOR }), { code: 'FONT_ACCESS' });
    assert.equal(transport.requests.some(request => request.command === COMMAND.READ), false);
  }
  const { session, transport } = await fixture(t, { passwordValid: 1, password: 'synthetic-font-password' });
  assert.equal(fontAccess(session).canRead, false);
  const image = await importFontFile(pattern(128), 'offline.ZK');
  assert.equal(image.valid, true, 'Local validation must not attempt or require radio authentication');
  await assert.rejects(readFontSnapshot(session, { length: SECTOR }), { code: 'FONT_ACCESS' });
  assert.equal(transport.requests.some(request => request.command === COMMAND.READ), false);
  await session.authenticate({ password: 'synthetic-font-password' });
  assert.deepEqual([fontAccess(session).canRead, fontAccess(session).canWrite], [true, true]);
  await session.close();
  assert.deepEqual([fontAccess(session).canRead, fontAccess(session).canWrite], [false, false]);
});

test('live snapshot binding cannot be recreated from metadata, another session token, or an imported backup', async t => {
  const first = await fixture(t), second = await fixture(t);
  const snapshot = await readFontSnapshot(first.session, { length: 129 });
  assert.equal(snapshot.bytes, SECTOR);
  assert.equal(isCurrentFontSnapshot(snapshot, first.session, SECTOR), true);
  assert.equal(isCurrentFontSnapshot(snapshot, first.session, 2 * SECTOR), false);
  assert.equal(isCurrentFontSnapshot(snapshot, second.session), false, 'Identical numeric tokens are not the same live session');
  assert.equal(isCurrentFontSnapshot({ ...snapshot }, first.session), false);
  await assert.rejects(serializeFontSnapshot({ ...snapshot }), { code: 'FONT_INVALID_SNAPSHOT' });
  const payload = JSON.parse(await serializeFontSnapshot(snapshot));
  payload.currentSession = true; payload.writeEnabled = true;
  payload.sessionToken = first.session.sessionToken;
  payload.baselineGeneration = first.session.baselineGeneration;
  payload.binding = { session: 'forged', generation: first.session.baselineGeneration };
  const imported = await importFontFile(utf8(JSON.stringify(payload)), 'forged-metadata.k10font');
  assert.equal(imported.valid, true);
  assert.equal(isCurrentFontSnapshot(imported, first.session), false);
  assert.throws(() => createFontWritePlan(imported, imported, first.session), { code: 'STALE_BASELINE' });
  invalidateFontSnapshot(snapshot);
  assert.equal(isCurrentFontSnapshot(snapshot, first.session), false);
  assert.equal(JSON.parse(await serializeFontSnapshot(snapshot)).segments[0].sha256,
    digest(first.transport.memory.subarray(START, START + SECTOR)));
  assert.equal(writes(first.transport).length, 0);
});

test('a new HELLO generation invalidates the live snapshot while retaining its exportable bytes', async t => {
  const { session } = await fixture(t);
  const snapshot = await readFontSnapshot(session, { length: SECTOR });
  const oldGeneration = session.baselineGeneration, exported = await serializeFontSnapshot(snapshot);
  await session.synchronizeLocation({ latitude: 30.5, longitude: 114.3, altitudeMeters: 20, utcSeconds: 0 });
  assert.notEqual(session.baselineGeneration, oldGeneration);
  assert.equal(isCurrentFontSnapshot(snapshot, session), false);
  assert.equal(await serializeFontSnapshot(snapshot), exported);
  await session.close();
  assert.equal(await serializeFontSnapshot(snapshot), exported);
});

test('the default backup ends at the verified handler boundary and exports only actually read bytes', async t => {
  const { session, transport } = await fixture(t);
  const snapshot = await readFontSnapshot(session);
  assert.equal(snapshot.bytes, END - START);
  assert.deepEqual(spans(snapshot), [[START, END - START]]);
  assert.equal(isCurrentFontSnapshot(snapshot, session, END - START), true);
  const reads = transport.requests.filter(request => request.command === COMMAND.READ && request.address >= START);
  assert.equal(reads[0].address, START);
  assert.equal(reads.at(-1).address + reads.at(-1).count, END);
  assert.ok(reads.every(request => request.address + request.count <= END));
  const file = JSON.parse(await serializeFontSnapshot(snapshot));
  assert.equal(file.format, 'uv-k10pro-font-backup');
  assert.equal(file.profile, 'UV-K10-PRO-K8');
  assert.equal(file.kind, 'resource-backup');
  assert.equal(file.segments.length, 1);
  assert.deepEqual(contents(file.segments[0]), transport.memory.subarray(START, END));
  assert.equal(file.segments[0].sha256, digest(transport.memory.subarray(START, END)));
  assert.equal(writes(transport).length, 0);
});

test('snapshot bounds reject invalid reads and a pre-cancelled read never starts I/O', async t => {
  const { session, transport } = await fixture(t);
  for (const length of [0, -1, 1.5, NaN, Infinity, END - START + 1]) {
    await assert.rejects(readFontSnapshot(session, { length }), { code: 'FONT_RANGE' });
  }
  const controller = new AbortController(); controller.abort();
  await assert.rejects(readFontSnapshot(session, { length: SECTOR, signal: controller.signal }), { code: 'CANCELLED' });
  assert.equal(transport.requests.some(request => request.command === COMMAND.READ), false);
});

test('all-zero resource bytes are distinguishable from gated zero replies using independent access probes', async t => {
  const { session, transport } = await fixture(t);
  transport.memory.fill(0, START, START + SECTOR);
  const snapshot = await readFontSnapshot(session, { length: SECTOR });
  const file = JSON.parse(await serializeFontSnapshot(snapshot));
  assert.equal(file.segments[0].sha256, digest(new Uint8Array(SECTOR)));
  transport.gatedReads = true;
  await assert.rejects(readFontSnapshot(session, { length: SECTOR }), { code: 'AMBIGUOUS_READ_ACCESS' });
  assert.equal(writes(transport).length, 0);
});

test('an access gate change after resource reading prevents a trusted snapshot', async t => {
  const { session, transport } = await fixture(t);
  let resourceStarted = false;
  transport.onRequest = request => {
    if (request.command !== COMMAND.READ) return;
    if (request.address >= START) resourceStarted = true;
    else if (resourceStarted) transport.gatedReads = true;
  };
  await assert.rejects(readFontSnapshot(session, { length: SECTOR }), { code: 'ACCESS_CHANGED' });
  assert.equal(resourceStarted, true);
  assert.equal(writes(transport).length, 0);
});

test('a ZK write preserves the final sector tail, persists its full original sector, and consumes its opaque plan', async t => {
  const { session, transport } = await fixture(t);
  const before = transport.memory.slice(), raw = pattern(129, 61), importedBytes = raw.slice();
  const image = await importFontFile(raw, 'synthetic.ZK'); raw.fill(0);
  const snapshot = await readFontSnapshot(session, { length: fontReadLength(image) });
  const plan = createFontWritePlan(snapshot, image, session);
  const expected = before.slice(); expected.set(importedBytes, START); expected.fill(0, START + 129, START + 256);
  assert.equal(Object.isFrozen(plan), true);
  assert.equal(plan.canWrite, true);
  assert.equal(plan.changedBytes, difference(before.subarray(START, START + SECTOR), expected.subarray(START, START + SECTOR)));
  assert.equal(plan.writeBytes, SECTOR); assert.equal(plan.sectorCount, 1);
  await assert.rejects(executeFontWrite(session, { ...plan }, { persistRecovery: async () => {} }), { code: 'STALE_BASELINE' });
  let persisted, saves = 0;
  transport.onRequest = request => { if (request.command === COMMAND.WRITE) assert.ok(persisted); };
  const result = await executeFontWrite(session, plan, { async persistRecovery(json) {
    saves++; persisted = JSON.parse(json);
    assert.equal(writes(transport).length, 0);
    assert.equal(persisted.kind, 'font-before-write');
    assert.deepEqual(persisted.segments.map(({ address, length }) => [address, length]), [[START, SECTOR]]);
    assert.deepEqual(contents(persisted.segments[0]), before.subarray(START, START + SECTOR));
    assert.equal(persisted.segments[0].sha256, digest(before.subarray(START, START + SECTOR)));
  } });
  assert.equal(saves, 1); assert.equal(result.verified, true); assert.equal(result.recoverySaved, true);
  assert.deepEqual(transport.memory, expected);
  assert.equal(writes(transport).length, SECTOR / 128);
  assert.ok(writes(transport).every(request => request.flag === 0 && request.count === 128));
  assert.equal(isCurrentFontSnapshot(snapshot, session), false);
  await assert.rejects(executeFontWrite(session, plan, { persistRecovery: async () => {} }), { code: 'STALE_BASELINE' });
  assert.equal(writes(transport).length, SECTOR / 128);
  assert.equal(JSON.parse(await serializeFontSnapshot(snapshot)).segments[0].sha256,
    digest(before.subarray(START, START + SECTOR)));
});

test('sparse recovery packages restore only their sectors and leave independently changed gaps intact', async t => {
  const { session, transport } = await fixture(t);
  const before = transport.memory.slice(START, START + 3 * SECTOR);
  const first = before.slice(0, SECTOR), last = before.slice(2 * SECTOR);
  first[11] ^= 0x80; last[97] ^= 0x40;
  const image = await importFontFile(packageBytes([
    { address: START, data: first }, { address: START + 2 * SECTOR, data: last },
  ]), 'sparse.k10font');
  assert.equal(fontReadLength(image), 3 * SECTOR);
  const snapshot = await readFontSnapshot(session, { length: fontReadLength(image) });
  const plan = createFontWritePlan(snapshot, image, session);
  assert.equal(plan.changedBytes, 2); assert.equal(plan.sectorCount, 2); assert.equal(plan.writeBytes, 2 * SECTOR);
  assert.deepEqual(spans(plan), [[START, SECTOR], [START + 2 * SECTOR, SECTOR]]);
  let recoveryFile;
  await executeFontWrite(session, plan, { async persistRecovery(json) { recoveryFile = utf8(json); } });
  assert.deepEqual(transport.memory.subarray(START + SECTOR, START + 2 * SECTOR), before.subarray(SECTOR, 2 * SECTOR));
  assert.ok(writes(transport).every(request => request.address < START + SECTOR || request.address >= START + 2 * SECTOR));
  const recovery = JSON.parse(new TextDecoder().decode(recoveryFile));
  assert.deepEqual(recovery.segments.map(({ address, length }) => [address, length]), [[START, SECTOR], [START + 2 * SECTOR, SECTOR]]);
  // A change outside the package belongs to the newly read live baseline.
  transport.memory[START + SECTOR + 123] ^= 0x20;
  const restored = before.slice(); restored[SECTOR + 123] ^= 0x20;
  const importedRecovery = await importFontFile(recoveryFile, 'downloaded-recovery.k10font');
  assert.equal(isCurrentFontSnapshot(importedRecovery, session), false);
  const current = await readFontSnapshot(session, { length: fontReadLength(importedRecovery) });
  const restorePlan = createFontWritePlan(current, importedRecovery, session);
  const result = await executeFontWrite(session, restorePlan, { persistRecovery: async () => {} });
  assert.equal(result.verified, true);
  assert.deepEqual(transport.memory.subarray(START, START + 3 * SECTOR), restored);
});

test('a changed later target invalidates the entire reviewed resource baseline before persistence or writes', async t => {
  const { session, transport } = await fixture(t);
  const image = await importFontFile(pattern(SECTOR + 128, 83), 'two-sectors.ZK');
  const snapshot = await readFontSnapshot(session, { length: fontReadLength(image) });
  const plan = createFontWritePlan(snapshot, image, session);
  transport.memory[START + SECTOR + 4] ^= 0x40;
  const current = transport.memory.slice(); let saved = false;
  await assert.rejects(executeFontWrite(session, plan, { async persistRecovery() { saved = true; } }), { code: 'STALE_BASELINE' });
  assert.equal(saved, false); assert.equal(writes(transport).length, 0);
  assert.deepEqual(transport.memory, current);
  assert.equal(isCurrentFontSnapshot(snapshot, session), false);
});

test('recovery persistence is mandatory and rejection prevents every device write', async t => {
  const { session, transport } = await fixture(t);
  const image = await importFontFile(pattern(128, 101), 'synthetic.ZK');
  const snapshot = await readFontSnapshot(session, { length: SECTOR });
  const plan = createFontWritePlan(snapshot, image, session), before = transport.memory.slice();
  await assert.rejects(executeFontWrite(session, plan), { code: 'FONT_RECOVERY_REQUIRED' });
  assert.equal(writes(transport).length, 0);
  let saves = 0;
  await assert.rejects(executeFontWrite(session, plan, { async persistRecovery(json) {
    saves++; assert.equal(JSON.parse(json).segments[0].length, SECTOR);
    throw new Error('Synthetic storage quota failure');
  } }), /storage quota failure/);
  assert.equal(saves, 1); assert.equal(writes(transport).length, 0);
  assert.deepEqual(transport.memory, before);
  assert.equal(isCurrentFontSnapshot(snapshot, session), false);
  await assert.rejects(executeFontWrite(session, plan, { persistRecovery: async () => {} }), { code: 'STALE_BASELINE' });
});

test('unchanged images and pre-cancelled plans do not persist recovery or send writes', async t => {
  const { session, transport } = await fixture(t);
  const snapshot = await readFontSnapshot(session, { length: SECTOR });
  const image = await importFontFile(transport.memory.slice(START, START + 128), 'same.ZK');
  const unchanged = createFontWritePlan(snapshot, image, session);
  assert.deepEqual([unchanged.changedBytes, unchanged.writeBytes, unchanged.sectorCount, unchanged.canWrite], [0, 0, 0, false]);
  let saved = false;
  await assert.rejects(executeFontWrite(session, unchanged, { async persistRecovery() { saved = true; } }), { code: 'FONT_NO_CHANGES' });
  const changed = await importFontFile(pattern(128, 151), 'changed.ZK');
  const plan = createFontWritePlan(snapshot, changed, session), controller = new AbortController(); controller.abort();
  await assert.rejects(executeFontWrite(session, plan, { signal: controller.signal, async persistRecovery() { saved = true; } }), { code: 'CANCELLED' });
  assert.equal(saved, false); assert.equal(writes(transport).length, 0);
});

test('cancellation after a verified block leaves a usable exported recovery file that restores the erased tail through normal writes', async t => {
  const { session, transport } = await fixture(t);
  const before = transport.memory.slice(), image = await importFontFile(pattern(256, 173), 'cancel-test.ZK');
  const snapshot = await readFontSnapshot(session, { length: SECTOR });
  const plan = createFontWritePlan(snapshot, image, session), controller = new AbortController();
  let recoveryFile, cancelledAfterWrite = false;
  await assert.rejects(executeFontWrite(session, plan, {
    signal: controller.signal,
    async persistRecovery(json) { recoveryFile = utf8(json); },
    onProgress(event) {
      if (event.operation === 'write-verified' && !cancelledAfterWrite) {
        cancelledAfterWrite = true; controller.abort();
      }
    },
  }), error => {
    assert.equal(error.mayHaveModifiedDevice, true);
    assert.equal(error.fontRecoverySaved, true);
    return true;
  });
  assert.equal(cancelledAfterWrite, true); assert.equal(writes(transport).length, 1);
  assert.equal(session.connected, false);
  assert.notDeepEqual(transport.memory.subarray(START, START + SECTOR), before.subarray(START, START + SECTOR));
  assert.equal(isCurrentFontSnapshot(snapshot, session), false);
  assert.ok(recoveryFile?.length);
  // Re-import the exported file and use a fresh framed session/baseline. No
  // direct assignment of original bytes is used to simulate recovery.
  const second = await fixture(t, { memory: transport.memory });
  const recovery = await importFontFile(recoveryFile, 'recovery-after-cancel.k10font');
  const current = await readFontSnapshot(second.session, { length: fontReadLength(recovery) });
  const restore = createFontWritePlan(current, recovery, second.session);
  const result = await executeFontWrite(second.session, restore, { persistRecovery: async () => {} });
  assert.equal(result.verified, true);
  assert.deepEqual(second.transport.memory, before);
});

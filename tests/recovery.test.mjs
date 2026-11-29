// SPDX-License-Identifier: MIT
// IndexedDB transaction simulation, not a claim of disk persistence on a phone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { saveRecovery, latestRecovery, saveFontRecovery, latestFontRecovery } from '../src/core/recovery.mjs';

const DB_NAME = 'uv-k10pro-web-recovery';
function environment() {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB'), factory = new IDBFactory();
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: factory });
  return { factory, cleanup() { if (descriptor) Object.defineProperty(globalThis, 'indexedDB', descriptor); else delete globalThis.indexedDB; } };
}
function open(factory, version, upgrade) {
  return new Promise((resolve, reject) => {
    const request = factory.open(DB_NAME, version);
    request.onupgradeneeded = () => upgrade?.(request.result);
    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
  });
}

test('adding the font store upgrades v1 without replacing existing configuration backups', async () => {
  const env = environment();
  try {
    const db = await open(env.factory, 1, db => db.createObjectStore('snapshots', { keyPath: 'id', autoIncrement: true }));
    await new Promise((resolve, reject) => {
      const transaction = db.transaction('snapshots', 'readwrite');
      transaction.objectStore('snapshots').add({ time: '2026-11-26T00:00:00Z', project: 'old-configuration-project' });
      transaction.oncomplete = resolve; transaction.onerror = () => reject(transaction.error);
    }); db.close();
    const saved = await saveFontRecovery('font-recovery-snapshot');
    assert.equal(saved.kind, 'font-before-write');
    assert.equal((await latestFontRecovery()).snapshot, 'font-recovery-snapshot');
    assert.equal((await latestRecovery()).project, 'old-configuration-project');
  } finally { env.cleanup(); }
});

test('font and configuration retention are independent and successful saves are immediately readable', async () => {
  const env = environment();
  try {
    assert.equal(await latestFontRecovery(), null);
    for (let i = 0; i < 7; i++) { await saveRecovery(`configuration-${i}`); await saveFontRecovery(`font-${i}`); }
    assert.equal((await latestRecovery()).project, 'configuration-6');
    assert.equal((await latestFontRecovery()).snapshot, 'font-6');
    const db = await open(env.factory, 2);
    for (const [name, expected] of [['snapshots', 5], ['fontSnapshots', 3]]) {
      const count = await new Promise((resolve, reject) => {
        const request = db.transaction(name).objectStore(name).count();
        request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
      }); assert.equal(count, expected);
    } db.close();
    assert.throws(() => saveFontRecovery(new Uint8Array(10)), /无效/);
  } finally { env.cleanup(); }
});

test('blocked schema migration reports failure and a later retry can complete after the old page closes', async () => {
  const env = environment(); let blocker;
  try {
    blocker = await open(env.factory, 1, db => db.createObjectStore('snapshots', { keyPath: 'id', autoIncrement: true }));
    await assert.rejects(saveFontRecovery('must-not-save'), /另一个页面占用/);
    blocker.close(); blocker = null;
    await saveFontRecovery('retry-after-close');
    assert.equal((await latestFontRecovery()).snapshot, 'retry-after-close');
    assert.equal(await latestRecovery(), null);
  } finally { blocker?.close(); env.cleanup(); }
});

test('missing IndexedDB cannot silently bypass recovery persistence', async () => {
  const env = environment();
  try {
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: undefined });
    await assert.rejects(saveFontRecovery('not-persisted'), /未开始写入/);
    await assert.rejects(saveRecovery('not-persisted'), /未开始写入/);
  } finally { env.cleanup(); }
});

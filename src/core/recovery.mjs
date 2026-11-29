// SPDX-License-Identifier: MIT
// A completed IndexedDB transaction is required before an online write begins.
const DB_NAME = 'uv-k10pro-web-recovery';
async function database() {
  if (!globalThis.indexedDB) throw new Error('当前浏览器无法保存写前恢复快照，未开始写入。');
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 2); let settled = false;
    const fail = message => { if (!settled) { settled = true; reject(new Error(message)); } };
    request.onupgradeneeded = () => {
      if (settled) { request.transaction.abort(); return; }
      for (const name of ['snapshots', 'fontSnapshots'])
        if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name, { keyPath: 'id', autoIncrement: true });
    };
    request.onsuccess = () => {
      const db = request.result;
      if (settled) { db.close(); return; }
      settled = true; db.onversionchange = () => db.close(); resolve(db);
    };
    request.onerror = () => fail('无法打开恢复存储：' + (request.error?.message ?? '未知错误'));
    request.onblocked = () => fail('恢复存储被另一个页面占用，请关闭旧工作台后重试。');
  });
}
async function saveRecord(storeName, values, limit) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite', { durability: 'strict' });
      const store = transaction.objectStore(storeName), record = { time: new Date().toISOString(), ...values };
      const added = store.add(record);
      const ids = store.getAllKeys();
      ids.onsuccess = () => ids.result.slice(0, Math.max(0, ids.result.length - limit)).forEach(id => store.delete(id));
      transaction.oncomplete = () => resolve({ ...record, id: added.result });
      transaction.onerror = transaction.onabort = () => reject(new Error('写前备份保存失败，未开始设备写入：' + (transaction.error?.message ?? '事务未提交')));
    });
  } finally { db.close(); }
}
async function latestRecord(storeName) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(storeName).objectStore(storeName).openCursor(null, 'prev');
      request.onsuccess = () => resolve(request.result?.value ?? null);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}
export function saveRecovery(project) { return saveRecord('snapshots', { project }, 5); }
export function latestRecovery() { return latestRecord('snapshots'); }
export function saveFontRecovery(snapshot) {
  if (typeof snapshot !== 'string' || !snapshot.length || snapshot.length > 12 * 1024 * 1024)
    throw new Error('字库恢复快照无效或超过 12 MiB。');
  return saveRecord('fontSnapshots', { kind: 'font-before-write', snapshot }, 3);
}
export function latestFontRecovery() { return latestRecord('fontSnapshots'); }

// SPDX-License-Identifier: MIT
// Model-scoped NOR resources; these are not MCU firmware or configuration.
// Evidence: docs/font-cps-evidence.md and docs/font-firmware-evidence.md.
import { PROFILE } from './profile.mjs';
import { bytes, hex } from './encoding.mjs';
import { CHUNK_SIZE, SECTOR_SIZE, ProtocolError } from '../protocol/frame.mjs';

export const FONT_RESOURCE_RANGE = Object.freeze({ label: '完整可访问资源区（含字库及其他资源）', address: 0x50000, length: 0x1af000 });
export const FONT_FILE_ACCEPT = '.zk,.ZK,.k10font';
export const MAX_FONT_FILE_BYTES = 12 * 1024 * 1024;
const START = FONT_RESOURCE_RANGE.address, END = START + FONT_RESOURCE_RANGE.length;
const FORMAT = 'uv-k10pro-font-backup', VERSION = 1;
const snapshots = new WeakMap(), images = new WeakMap(), plans = new WeakMap();
const equal = (a, b) => a.length === b.length && a.every((value, index) => value === b[index]);
const aligned = (value, size) => Math.ceil(value / size) * size;
const fail = (message, code = 'FONT_INVALID_FILE') => { throw new ProtocolError(message, code); };
const cancelled = signal => { if (signal?.aborted) fail('字库操作已取消，请检查连接状态并重新读取后继续。', 'CANCELLED'); };
const frozenRanges = segments => Object.freeze(segments.map(segment => Object.freeze({
  label: '外部 Flash 资源', address: segment.address, length: segment.data.length,
})));

async function sha256(value) {
  if (!globalThis.crypto?.subtle) fail('浏览器未提供 SHA-256，请在 HTTPS 安全页面中打开工作台。', 'CRYPTO_UNAVAILABLE');
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', value)));
}
function nameOf(value, fallback) { return typeof value === 'string' && value.length ? value.slice(0, 240) : fallback; }
function boundedSegment(address, length, sector = true) {
  if (!Number.isSafeInteger(address) || !Number.isSafeInteger(length) || length < 1 || address < START || address + length > END)
    fail('字库范围超出已验证的 UV-K10 Pro 资源访问窗口。', 'FONT_RANGE');
  if (sector && (address % SECTOR_SIZE || length % SECTOR_SIZE))
    fail('资源备份必须保存完整的 4096 字节扇区。', 'FONT_RANGE');
}
function base64(data) {
  let text = '';
  for (let offset = 0; offset < data.length; offset += 0x8000)
    text += String.fromCharCode(...data.subarray(offset, offset + 0x8000));
  return btoa(text);
}
function fromBase64(text, length) {
  if (typeof text !== 'string' || text.length !== Math.ceil(length / 3) * 4 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(text))
    fail('备份数据不是有效的 Base64，或长度与声明不符。');
  let decoded;
  try { decoded = atob(text); } catch { fail('备份数据无法解码。'); }
  if (decoded.length !== length) fail('备份数据长度与声明不符。');
  // Avoid the iterable-to-array intermediate used by TypedArray.from on a
  // multi-megabyte string; Android needs only the final byte allocation.
  const data = new Uint8Array(length);
  for (let index = 0; index < length; index++) data[index] = decoded.charCodeAt(index);
  if (base64(data) !== text) fail('备份数据必须使用规范 Base64 编码。');
  return data;
}

export function fontAccess(session) {
  if (!session?.connected) return { canRead: false, canWrite: false, reason: '请先连接 UV-K10 Pro，并确认设备型号。' };
  if (!session.identity?.versionMatched) return { canRead: false, canWrite: false, reason: '字库流程目前仅开放给已确认的 UV-K10 Pro / K8、8.02.16 固件及参数版本 0。' };
  if (session.identity.passwordValid !== 0 && !session.identity.authenticated)
    return { canRead: false, canWrite: false, reason: '请先输入设备当前密码，完成正常认证。' };
  return { canRead: true, canWrite: Boolean(session.writeEnabled), reason: session.writeEnabled
    ? '可以单独备份资源；写入需先读取本次设备范围、审阅差异并保存恢复包。'
    : '当前连接仅允许读取资源，写入权限尚未就绪。' };
}
function requireAccess(session, write = false) {
  const access = fontAccess(session);
  if (!(write ? access.canWrite : access.canRead)) fail(access.reason, 'FONT_ACCESS');
}
function generationMatches(session, generation) {
  return session?.connected && session.baselineGeneration === generation;
}
function requireGeneration(session, generation) {
  if (!generationMatches(session, generation)) fail('连接或认证基线已变化，请重新读取资源并生成预览。', 'STALE_BASELINE');
}

async function makeSnapshot(segments, { kind = 'resource-backup', name = 'UV-K10 Pro 资源备份', time = new Date().toISOString() } = {}) {
  const copied = [], manifest = [];
  let end = START;
  for (const segment of segments) {
    const data = bytes(segment.data).slice(); boundedSegment(segment.address, data.length);
    if (segment.address < end) fail('资源备份范围必须有序且互不重叠。', 'FONT_RANGE');
    end = segment.address + data.length;
    const hash = await sha256(data);
    copied.push({ address: segment.address, data, sha256: hash });
    manifest.push({ address: segment.address, length: data.length, sha256: hash });
  }
  if (!copied.length) fail('没有可保存的资源数据。');
  // This digest binds addresses, lengths and segment digests. Individual raw
  // byte digests are included in the exported package for independent checks.
  const digest = await sha256(new TextEncoder().encode(JSON.stringify(manifest)));
  const snapshot = Object.freeze({ id: crypto.randomUUID(), name, bytes: copied.reduce((sum, segment) => sum + segment.data.length, 0),
    sha256: digest, time, ranges: frozenRanges(copied) });
  snapshots.set(snapshot, { segments: copied, kind, binding: null });
  return snapshot;
}

export async function serializeFontSnapshot(snapshot) {
  const record = snapshots.get(snapshot);
  if (!record) fail('这不是工作台读取或生成的资源备份。', 'FONT_INVALID_SNAPSHOT');
  return JSON.stringify({ format: FORMAT, version: VERSION, profile: PROFILE.id, kind: record.kind,
    name: snapshot.name, created_at: snapshot.time, segments: record.segments.map(segment => ({
      address: segment.address, length: segment.data.length, sha256: segment.sha256, data: base64(segment.data),
    })) });
}

function rejectOtherFile(data) {
  const first = (...values) => values.every((value, index) => data[index] === value);
  if (first(0x4d, 0x5a) || first(0x7f, 0x45, 0x4c, 0x46) || first(0x50, 0x4b, 0x03, 0x04)
    || first(0x50, 0x4b, 0x05, 0x06) || first(0x52, 0x61, 0x72, 0x21) || first(0x37, 0x7a, 0xbc, 0xaf))
    fail('文件看起来是程序或压缩包，请选择对应型号的原始 .ZK 资源文件。');
  if (data.length >= 8) {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const stack = view.getUint32(0, true), reset = view.getUint32(4, true);
    if (stack >= 0x20000000 && stack < 0x21000000 && (reset & 1) && reset >= 0x08000000 && reset < 0x09000000)
      fail('检测到 MCU 向量表；MCU 固件不能作为字库写入。');
  }
  // Known text backup formats cannot become font bytes simply by renaming.
  const prefix = new TextDecoder().decode(data.subarray(0, Math.min(data.length, 4096))).trimStart();
  if (prefix.startsWith('{') && /"(?:format|profile|segments|regions)"\s*:/.test(prefix))
    fail('检测到 JSON 备份；请保留正确扩展名，不能把配置项目改名为 .ZK。');
}

export async function importFontFile(value, filename) {
  const data = bytes(value).slice(), name = nameOf(filename, '未命名字库');
  const sourceName = typeof filename === 'string' ? filename : '';
  if (!data.length || data.length > MAX_FONT_FILE_BYTES) fail('字库文件为空，或超过 12 MiB 文件检查上限。');
  let segments, format, warnings;
  if (/\.zk$/i.test(sourceName)) {
    if (data.length > FONT_RESOURCE_RANGE.length) fail('字库文件超出已验证的资源窗口，未生成写入计划。', 'FONT_RANGE');
    rejectOtherFile(data);
    const padded = new Uint8Array(aligned(data.length, CHUNK_SIZE)); padded.set(data);
    boundedSegment(START, padded.length, false);
    segments = [{ address: START, data: padded }]; format = '官方 .ZK 原始资源';
    warnings = ['.ZK 没有已核验的型号头；结构检查不能证明文件适用于本机，请确认文件来源和 UV-K10 Pro 型号。',
      '按官方 CPS 规则从 0x50000 写入，末块补 00 到 128 字节；资源文件可能同时包含字形、图形和 Si47xx 补丁。'];
  } else if (/\.k10font$/i.test(sourceName)) {
    let payload;
    try { payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data)); }
    catch { fail('无法解析 .k10font 备份包。'); }
    if (payload?.format !== FORMAT || payload.version !== VERSION || payload.profile !== PROFILE.id
      || !['resource-backup', 'font-before-write'].includes(payload.kind))
      fail('资源备份格式、版本或目标型号不匹配。');
    if (!Array.isArray(payload.segments) || !payload.segments.length || payload.segments.length > FONT_RESOURCE_RANGE.length / SECTOR_SIZE)
      fail('资源备份没有有效的数据段。');
    segments = []; let end = START;
    for (const segment of payload.segments) {
      if (!segment || typeof segment !== 'object') fail('资源备份段无效。');
      boundedSegment(segment.address, segment.length);
      if (segment.address < end) fail('资源备份段重叠或顺序错误。', 'FONT_RANGE');
      end = segment.address + segment.length;
      if (typeof segment.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(segment.sha256)) fail('资源备份缺少有效 SHA-256。');
      const contents = fromBase64(segment.data, segment.length);
      if (await sha256(contents) !== segment.sha256) fail('资源备份 SHA-256 不匹配；文件可能已损坏。', 'FONT_HASH_MISMATCH');
      segments.push({ address: segment.address, data: contents });
    }
    format = payload.kind === 'font-before-write' ? '.k10font 写前恢复包' : '.k10font 资源备份';
    warnings = ['备份范围和逐段 SHA-256 已检查；文件内的型号标签不是设备身份凭据，恢复前仍需读取当前设备。'];
  } else fail('请选择 .ZK 字库资源或 .k10font 备份包；不接受 MCU .bin、配置 .k10 或压缩包。');
  const image = Object.freeze({ id: crypto.randomUUID(), name, bytes: data.length, sha256: await sha256(data),
    format, valid: true, warnings: Object.freeze(warnings), ranges: frozenRanges(segments) });
  images.set(image, { segments }); return image;
}

export function fontReadLength(image) {
  const record = images.get(image);
  if (!record) fail('请先导入并检查字库文件。', 'FONT_INVALID_IMAGE');
  return aligned(record.segments.at(-1).address + record.segments.at(-1).data.length - START, SECTOR_SIZE);
}

async function readProbe(session, signal) {
  for (const address of [0x11000, 0x13000, 0x19000, 0x20000, 0]) {
    cancelled(signal);
    const data = await session.readMemory(address, CHUNK_SIZE, { signal });
    if (data.some(value => value !== 0)) return { address, data };
  }
  fail('设备仅返回全零数据，无法确认资源访问权限；未生成可信备份。', 'AMBIGUOUS_READ_ACCESS');
}

export async function readFontSnapshot(session, { length = FONT_RESOURCE_RANGE.length, signal, onProgress } = {}) {
  cancelled(signal); requireAccess(session);
  if (!Number.isSafeInteger(length) || length < 1 || length > FONT_RESOURCE_RANGE.length) fail('资源读取长度无效。', 'FONT_RANGE');
  length = aligned(length, SECTOR_SIZE); boundedSegment(START, length);
  const generation = session.baselineGeneration, probe = await readProbe(session, signal);
  requireGeneration(session, generation);
  const data = await session.readMemory(START, length, { signal, onProgress: value => onProgress?.({ ...value, operation: 'font-read' }) });
  const currentProbe = await session.readMemory(probe.address, probe.data.length, { signal });
  if (!equal(currentProbe, probe.data)) fail('读取期间设备访问状态或配置发生变化，请重新读取资源。', 'ACCESS_CHANGED');
  cancelled(signal); requireGeneration(session, generation); requireAccess(session);
  const snapshot = await makeSnapshot([{ address: START, data }]);
  cancelled(signal); requireGeneration(session, generation); requireAccess(session);
  snapshots.get(snapshot).binding = { session, generation };
  return snapshot;
}

export function isCurrentFontSnapshot(snapshot, session, requiredLength = 0) {
  const record = snapshots.get(snapshot), binding = record?.binding;
  return Boolean(binding && binding.session === session && generationMatches(session, binding.generation)
    && fontAccess(session).canRead && Number.isSafeInteger(requiredLength) && requiredLength >= 0
    && record.segments.length === 1 && record.segments[0].address === START && record.segments[0].data.length >= requiredLength);
}
export function invalidateFontSnapshot(snapshot) { const record = snapshots.get(snapshot); if (record) record.binding = null; }

export function createFontWritePlan(snapshot, image, session) {
  requireAccess(session, true);
  const length = fontReadLength(image);
  if (!isCurrentFontSnapshot(snapshot, session, length)) fail('请先在当前连接读取待写文件涉及的完整资源扇区。', 'STALE_BASELINE');
  const original = snapshots.get(snapshot).segments[0].data.slice(0, length), desired = original.slice();
  for (const segment of images.get(image).segments) desired.set(segment.data, segment.address - START);
  let changedBytes = 0, sectorCount = 0; const ranges = [];
  for (let offset = 0; offset < length; offset += SECTOR_SIZE) {
    let changed = 0;
    for (let index = offset; index < offset + SECTOR_SIZE; index++) if (original[index] !== desired[index]) changed++;
    if (!changed) continue;
    changedBytes += changed; sectorCount++;
    const previous = ranges.at(-1);
    if (previous && previous.address + previous.length === START + offset) previous.length += SECTOR_SIZE;
    else ranges.push({ label: '需要重建并回读的完整扇区', address: START + offset, length: SECTOR_SIZE });
  }
  const plan = Object.freeze({ id: crypto.randomUUID(), imageId: image.id, changedBytes, sectorCount,
    writeBytes: sectorCount * SECTOR_SIZE, canWrite: changedBytes > 0,
    reason: changedBytes ? '提交前重新核对当前数据并持久保存恢复包；只重建有变化的完整扇区。' : '文件内容与当前设备相同，无需写入。',
    ranges: Object.freeze(ranges.map(Object.freeze)) });
  plans.set(plan, { session, generation: session.baselineGeneration, snapshot, original, desired, used: false });
  return plan;
}

export async function executeFontWrite(session, plan, { signal, onProgress, persistRecovery } = {}) {
  const record = plans.get(plan);
  if (!record || record.used || record.session !== session) fail('写入预览已失效，请重新生成并审阅。', 'STALE_BASELINE');
  cancelled(signal); requireAccess(session, true); requireGeneration(session, record.generation);
  if (!isCurrentFontSnapshot(record.snapshot, session, record.original.length)) fail('资源读取基线已失效，请重新预览。', 'STALE_BASELINE');
  if (!plan.canWrite || !plan.changedBytes) fail('当前资源没有差异，不需要写入。', 'FONT_NO_CHANGES');
  if (typeof persistRecovery !== 'function') fail('未提供持久恢复存储，未开始写入。', 'FONT_RECOVERY_REQUIRED');
  record.used = true; invalidateFontSnapshot(record.snapshot);
  let recoverySaved = false;
  try {
    const result = await session.writeMemory(START, record.desired, { signal, expectedOriginal: record.original, onProgress,
      onPrepared: async prepared => {
        cancelled(signal); requireGeneration(session, record.generation); requireAccess(session, true);
        if (prepared.writeBytes !== plan.writeBytes || prepared.backups.length !== plan.sectorCount)
          fail('写前核对的扇区与已审阅计划不一致，请重新读取。', 'STALE_BASELINE');
        const recovery = await makeSnapshot(prepared.backups, { kind: 'font-before-write', name: 'UV-K10 Pro 字库写前恢复包' });
        await persistRecovery(await serializeFontSnapshot(recovery)); recoverySaved = true;
        cancelled(signal); requireGeneration(session, record.generation); requireAccess(session, true);
      },
    });
    if (result.verified !== true) fail('设备未完成资源读回验证，请重新连接并核对。', 'VERIFY_MISMATCH');
    return { ...result, recoverySaved };
  } catch (error) { error.fontRecoverySaved = recoverySaved; throw error; }
}

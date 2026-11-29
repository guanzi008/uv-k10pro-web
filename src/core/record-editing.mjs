// SPDX-License-Identifier: MIT
// Local, single-cell edits for the UV-K10 Pro / K8 codecs. These functions do
// not apply a workspace revision, create write authority, or talk to a device.
import { MemoryWorkspace } from './workspace.mjs';
import { integer, span, parseMHz, formatMHz, frequencyUnits } from './encoding.mjs';
import { CHANNEL_COUNT, CHANNEL_SIZE, VFO_BAND_COUNT, CHANNEL_ENUMS, CHANNEL_FIELDS, STEP_HZ,
  channelOffset, attributeOffset, vfoOffset, readChannel, readVfo, patchChannelInImage, patchVfoInImage } from './channel-codec.mjs';
import { BAND_PLAN_COVERAGE, deriveChannelAttribute } from './band-codec.mjs';
import { RADIO_CHIPS, RADIO_BANKS, RADIO_DEMODULATIONS, RADIO_STATION_SIZE, BFO_HZ_LIMITS,
  radioStationOffset, decodeRadioStation, patchRadioStation } from './radio-codec.mjs';
import { STRUCTURED_TABLES, readContact, patchContactInImage } from './settings-codec.mjs';

const CHANNEL_SELECTS = Object.freeze({
  mode: { field: 'modulation', label: '模式', labels: CHANNEL_ENUMS.modulation },
  power: { field: 'power', label: '功率', labels: CHANNEL_ENUMS.power },
  bandwidth: { field: 'bandwidth', label: '带宽', labels: CHANNEL_ENUMS.bandwidth },
  step: { field: 'step_index', label: '步进', labels: STEP_HZ.map(hz => `${hz} Hz`) },
  reverse: { field: 'reverse', label: '倒频', labels: ['关闭', '开启'] },
  busyLockout: { field: 'busy_lockout', label: '繁忙禁发', labels: ['关闭', '开启'] },
  scanList: { field: 'scan_list', label: '扫描列表', labels: Object.fromEntries([
    ...Array.from({ length: 32 }, (_, index) => [index, `扫描列表 ${index + 1}`]), [32, '扫描全部信道'], [255, '无'],
  ]) },
  squelch: { field: 'squelch', label: '静噪', labels: Array.from({ length: 10 }, (_, index) => String(index)) },
});
const TONE_LABELS = ['无', 'CTCSS', 'DCS-N', 'DCS-I', 'U23', 'U24'];
const NO_BAND_PLAN = '尚未完整读取当前频段定义，不能快捷修改 RX；请先读取频段计划，或在完整编辑器中明确选择属性。';
const UNKNOWN_DIRECTION = '当前频差方向为未知原值，不能快捷修改 RX/TX；其他字段仍可编辑。';

function object(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(value)))
    throw new TypeError(`${label} 必须为普通对象。`);
}

function targetKeys(target, allowed) {
  const keys = Object.keys(target);
  if (keys.some(key => !allowed.includes(key)) || allowed.some(key => !Object.hasOwn(target, key)))
    throw new TypeError('记录定位字段不完整或包含未知字段。');
}

function locate(workspace, target) {
  if (!(workspace instanceof MemoryWorkspace) || !(workspace.data instanceof Uint8Array))
    throw new TypeError('需要有效的 MemoryWorkspace。');
  object(target, '记录定位');
  if (target.kind === 'channel') {
    targetKeys(target, ['kind', 'index']);
    const index = integer(target.index, 0, CHANNEL_COUNT - 1, 'channel index');
    workspace.require(channelOffset(index), CHANNEL_SIZE);
    workspace.require(attributeOffset(index), 1);
    const record = readChannel(workspace.data, index);
    return { kind: target.kind, index, record, empty: record.deleted };
  }
  if (target.kind === 'vfo') {
    targetKeys(target, ['kind', 'index']);
    const index = integer(target.index, 0, VFO_BAND_COUNT * 2 - 1, 'VFO index');
    const band = Math.floor(index / 2), side = index % 2;
    workspace.require(vfoOffset(band, side), CHANNEL_SIZE);
    workspace.require(attributeOffset(CHANNEL_COUNT + band), 1);
    return { kind: target.kind, index, band, side, record: readVfo(workspace.data, band, side), empty: false };
  }
  if (target.kind === 'radio') {
    targetKeys(target, ['kind', 'chip', 'band', 'index']);
    const { chip, band } = target;
    if (typeof chip !== 'string' || !Object.hasOwn(RADIO_CHIPS, chip) || typeof band !== 'string' ||
      !Object.hasOwn(RADIO_BANKS, band) || !RADIO_CHIPS[chip].bands.includes(band))
      throw new RangeError('广播芯片与波段不匹配。');
    const index = integer(target.index, 0, RADIO_BANKS[band].count - 1, 'radio station index');
    const offset = radioStationOffset(chip, band, index);
    workspace.require(offset, RADIO_STATION_SIZE);
    const record = decodeRadioStation(span(workspace.data, offset, RADIO_STATION_SIZE), { band, index });
    return { kind: target.kind, chip, band, index, record, empty: record.empty };
  }
  if (target.kind === 'contact') {
    targetKeys(target, ['kind', 'contactKind', 'index']);
    const { contactKind } = target;
    if (contactKind !== 'dtmf' && contactKind !== 'five_tone') throw new RangeError('联系人类型必须为 dtmf 或 five_tone。');
    const table = STRUCTURED_TABLES[`${contactKind}_contacts`];
    const index = integer(target.index, 0, table.count - 1, 'contact index');
    workspace.require(table.offset + index * table.size, table.size);
    return { kind: target.kind, contactKind, index, record: readContact(workspace.data, contactKind, index), empty: false };
  }
  throw new RangeError('不支持此记录类型。');
}

function textCell(key, label, value, extra = {}) {
  return { key, label, type: 'text', value: String(value), display: String(value), ...extra };
}

function selectCell(key, label, raw, labels, allowed, extra = {}) {
  const options = allowed.map(value => ({ value: String(value), label: labels[value] ?? String(value) }));
  if (!allowed.includes(raw)) options.unshift({ value: String(raw), label: `保留原始值 ${raw}` });
  return { key, label, type: 'select', value: String(raw), display: labels[raw] ?? `未知原值 ${raw}`, options, ...extra };
}

function toneCell(key, label, tone) {
  const { kind, value } = tone;
  const text = kind === 1 ? `${Math.floor(value / 10)}.${value % 10}`
    : kind === 2 || kind === 3 ? value.toString(8).padStart(3, '0') : String(value);
  const options = TONE_LABELS.map((label, value) => ({ value: String(value), label }));
  if (!Object.hasOwn(TONE_LABELS, kind)) options.unshift({ value: String(kind), label: `保留原始类型 ${kind}` });
  const display = kind === 0 ? '无' : kind === 1 ? `CTCSS ${text} Hz`
    : kind === 2 || kind === 3 ? `${TONE_LABELS[kind]} ${text}`
      : kind === 4 || kind === 5 ? `${TONE_LABELS[kind]} ${text}` : `未知类型 ${kind} · ${text}`;
  return { key, label, type: 'tone', value: { kind: String(kind), value: text }, options,
    display: `${display}${tone.valid ? '' : '（保留原始值）'}`,
    help: 'CTCSS 填 Hz（如 88.5）；DCS-N/I 填八进制（如 023）；U23/U24 填十进制原始值。未修改的异常原值保持不变。' };
}

function hasBandPlan(workspace) {
  return BAND_PLAN_COVERAGE.every(({ address, length }) => workspace.has(address, length));
}

function displayMHz(hz) {
  try { return formatMHz(hz); } catch { return '—'; }
}

function channelCells(workspace, located) {
  const c = located.record;
  const directionKnown = CHANNEL_FIELDS.offset_direction.allowed.includes(c.offset_direction);
  const rawTx = c.rx_frequency_hz + (c.offset_direction === 1 ? c.offset_hz : c.offset_direction === 2 ? -c.offset_hz : 0);
  // The decoder mirrors stock wrap/clamp arithmetic. A displayed 25/580 MHz
  // can therefore conceal an invalid raw pair; leave its repair to the full
  // editor instead of silently rebuilding the offset from the clamped value.
  const clamped = !Number.isSafeInteger(c.derived_tx_frequency_hz_before_reverse) ||
    c.derived_tx_frequency_hz_before_reverse < 25000000 || c.derived_tx_frequency_hz_before_reverse > 580000000 ||
    c.rx_frequency_hz < 25000000 || c.rx_frequency_hz > 580000000 || rawTx < 25000000 || rawTx > 580000000;
  const frequencyProblem = !directionKnown ? UNKNOWN_DIRECTION : clamped
    ? '当前 RX/TX 原始组合超出 25–580 MHz，会触发固件边界夹紧；请在完整编辑器中同时确认 RX/TX。' : '';
  const rxDisabled = frequencyProblem || (located.kind === 'channel' && !hasBandPlan(workspace) ? NO_BAND_PLAN : '');
  const txDisabled = frequencyProblem;
  const cells = [
    textCell('name', '信道名称', c.name, { maxLength: 10, help: '最多 10 个 GB2312 字节；汉字通常占 2 字节。' }),
    textCell('rxMHz', '接收频率 / MHz', displayMHz(c.rx_frequency_hz), { inputMode: 'decimal', disabled: Boolean(rxDisabled),
      help: rxDisabled || `精度 10 Hz，范围 25–580 MHz；修改 RX 时保持当前倒频前 TX。${located.kind === 'vfo' ? 'VFO A/B 共享属性保持不变。' : '频段属性依当前已读计划更新，保留高位。'}` }),
    textCell('txMHz', '发射频率 / MHz（倒频前）', displayMHz(c.derived_tx_frequency_hz_before_reverse), { inputMode: 'decimal', disabled: Boolean(txDisabled),
      help: txDisabled || '精度 10 Hz，范围 25–580 MHz；修改 TX 时保持当前 RX，倒频设置保持不变。' }),
  ];
  for (const key of ['mode', 'power', 'bandwidth', 'step']) {
    const spec = CHANNEL_SELECTS[key];
    cells.push(selectCell(key, spec.label, c[spec.field], spec.labels, CHANNEL_FIELDS[spec.field].allowed));
  }
  cells.push(toneCell('rxTone', '接收亚音', c.rx_tone), toneCell('txTone', '发射亚音', c.tx_tone));
  for (const key of ['reverse', 'busyLockout', 'scanList', 'squelch']) {
    const spec = CHANNEL_SELECTS[key];
    cells.push(selectCell(key, spec.label, c[spec.field], spec.labels, CHANNEL_FIELDS[spec.field].allowed));
  }
  return cells;
}

function radioCells(located) {
  const { record: r, band, index } = located, bounds = RADIO_BANKS[band], fm = band === 'fm';
  const cells = [textCell('frequency', '频率 / MHz', formatMHz(r.frequency_hz), { display: `${formatMHz(r.frequency_hz)} MHz`, inputMode: 'decimal',
    help: `${band.toUpperCase()} 范围 ${formatMHz(bounds.min_hz)}–${formatMHz(bounds.max_hz)} MHz，精度 10 Hz。${index === 0 ? 'VFO 不可清空。' : '留空可清空此存台，其他字段保持不变。'}` })];
  cells.push(fm
    ? selectCell('mode', '模式', r.demodulation, { [r.demodulation]: 'FM' }, [r.demodulation], { disabled: true, help: 'FM 广播不开放 AM/SSB 模式编辑，原始模式字节保持不变。' })
    : selectCell('mode', '模式', r.demodulation, RADIO_DEMODULATIONS, [1, 2, 3]));
  cells.push(textCell('bfo', 'BFO / Hz', r.bfo_hz, { display: fm ? '—' : `${r.bfo_hz} Hz`, inputMode: 'decimal', disabled: fm,
    help: fm ? 'FM 广播不开放 BFO 编辑，原始字节保持不变。' : '带符号 BFO：−16380…16380 Hz，步进 10 Hz；未修改的异常原值保持不变。' }));
  return cells;
}

function cellsFor(workspace, located) {
  if (located.empty) return [];
  if (located.kind === 'channel' || located.kind === 'vfo') return channelCells(workspace, located);
  if (located.kind === 'radio') return radioCells(located);
  return [textCell('name', '联系人名称', located.record.name, { maxLength: 16, help: '最多 16 个 GB2312 字节；不修改信令编码。' }),
    textCell('code', '信令编码', located.record.code, { maxLength: 8, inputMode: 'numeric', help: '最多 8 位数字 0–9，保留前导零；上线/下线码是不同字段。' })];
}

/** Values are form strings (raw enum values); tone values contain kind/value strings.
 * Unknown originals remain available as a preserve-only option, never a new enum.
 */
export function describeRecordCells(workspace, target) {
  return cellsFor(workspace, locate(workspace, target));
}

function integerText(value, min, max, label) {
  if (typeof value !== 'string' || !/^-?\d+$/.test(value)) throw new TypeError(`${label} 必须为整数字符串。`);
  return integer(Number(value), min, max, label);
}

function toneValue(value) {
  const kind = integerText(value.kind, 0, 5, '亚音类型');
  if (kind === 0) return { kind, value: 0 };
  if (kind === 1) {
    if (!/^\d{2,3}(?:\.\d)?$/.test(value.value)) throw new RangeError('CTCSS 应为一位小数的 Hz 值。');
    const [whole, fraction = '0'] = value.value.split('.');
    return { kind, value: Number(whole) * 10 + Number(fraction) };
  }
  if (kind === 2 || kind === 3) {
    if (!/^[0-7]{1,3}$/.test(value.value)) throw new RangeError('DCS 应为 000–777 范围内的八进制码。');
    return { kind, value: Number.parseInt(value.value, 8) };
  }
  return { kind, value: integerText(value.value, 0, kind === 4 ? 0x7fffff : 0xffffff, 'U23/U24') };
}

function validateValueType(descriptor, value) {
  if (descriptor.type === 'tone') {
    object(value, '亚音值');
    targetKeys(value, ['kind', 'value']);
    if (typeof value.kind !== 'string' || typeof value.value !== 'string') throw new TypeError('亚音类型和值必须为字符串。');
  } else if (typeof value !== 'string') throw new TypeError('单元格值必须为字符串。');
}

function sameValue(descriptor, value) {
  if (descriptor.type === 'tone') return descriptor.value.kind === value.kind && descriptor.value.value === value.value;
  if (descriptor.value === value) return true;
  if (['rxMHz', 'txMHz', 'frequency'].includes(descriptor.key) && value.trim()) {
    // Merely changing decimal formatting must not normalize a dormant offset
    // or repair malformed storage, especially when quick editing is disabled.
    try { return parseMHz(descriptor.value) === parseMHz(value); } catch { return false; }
  }
  return false;
}

function channelFrequency(value) {
  const hz = parseMHz(value);
  frequencyUnits(hz);
  if (hz < 25000000 || hz > 580000000) throw new RangeError('频率超出固件当前已验证的 25–580 MHz 解析边界。');
  return hz;
}

function patchChannelCell(workspace, located, key, value) {
  const c = located.record, patch = {};
  let attribute;
  if (key === 'name') patch.name = value;
  else if (key === 'rxMHz' || key === 'txMHz') {
    const rx = key === 'rxMHz' ? channelFrequency(value) : c.rx_frequency_hz;
    const tx = key === 'txMHz' ? channelFrequency(value) : c.derived_tx_frequency_hz_before_reverse;
    frequencyUnits(rx); frequencyUnits(tx);
    if (rx < 25000000 || rx > 580000000 || tx < 25000000 || tx > 580000000)
      throw new RangeError('RX/TX 必须保持在已验证的 25–580 MHz 解析边界内。');
    // RX and TX are paired user values; preserve the untouched frequency and
    // encode only the resulting delta, without submitting a partial full form.
    if (key === 'rxMHz') patch.rx_frequency_hz = rx;
    patch.offset_hz = Math.abs(tx - rx); patch.offset_direction = tx === rx ? 0 : tx > rx ? 1 : 2;
    if (key === 'rxMHz' && located.kind === 'channel') {
      for (const { address, length } of BAND_PLAN_COVERAGE) workspace.require(address, length);
      attribute = deriveChannelAttribute(workspace.data, rx, c.attribute);
    }
  } else if (key === 'rxTone' || key === 'txTone') patch[key === 'rxTone' ? 'rx_tone' : 'tx_tone'] = toneValue(value);
  else {
    const spec = CHANNEL_SELECTS[key];
    const parsed = integerText(value, 0, 255, spec.label);
    if (!CHANNEL_FIELDS[spec.field].allowed.includes(parsed)) throw new RangeError(`${spec.label} 不在已验证的枚举中。`);
    patch[spec.field] = parsed;
  }
  return located.kind === 'vfo' ? patchVfoInImage(workspace.data, located.band, located.side, patch)
    : patchChannelInImage(workspace.data, located.index, patch, { attribute });
}

/** Return a new image; the controller owns revision checks and ws.apply(). */
export function patchRecordCell(workspace, target, key, value) {
  const located = locate(workspace, target);
  if (typeof key !== 'string') throw new TypeError('单元格字段必须为字符串。');
  const descriptor = cellsFor(workspace, located).find(cell => cell.key === key);
  if (!descriptor) throw new RangeError(located.empty ? '空槽须通过完整编辑器明确初始化。' : '不支持此快捷编辑字段。');
  validateValueType(descriptor, value);
  // Never normalize an untouched original, including malformed names, enums,
  // BFO words or tone values that cannot be emitted as a newly edited value.
  if (sameValue(descriptor, value)) return new Uint8Array(workspace.data);
  if (descriptor.disabled) throw new RangeError(descriptor.help || '此字段不能快捷修改。');
  if (located.kind === 'channel' || located.kind === 'vfo') return patchChannelCell(workspace, located, key, value);
  if (located.kind === 'contact') return patchContactInImage(workspace.data, located.contactKind, located.index, { [key]: value });
  const patch = {};
  if (key === 'frequency') {
    patch.frequency_hz = value.trim() ? parseMHz(value) : 0;
    if (patch.frequency_hz === 0 && located.index === 0) throw new RangeError('VFO 不可清空。');
  } else if (key === 'mode') patch.demodulation = integerText(value, 1, 3, '广播模式');
  else patch.bfo_hz = integerText(value, BFO_HZ_LIMITS.min, BFO_HZ_LIMITS.max, 'BFO / Hz');
  return patchRadioStation(workspace.data, located.chip, located.band, located.index, patch);
}

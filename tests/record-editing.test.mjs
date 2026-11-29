// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import { describeRecordCells, patchRecordCell } from '../src/core/record-editing.mjs';
import { MemoryWorkspace } from '../src/core/workspace.mjs';
import { READ_REGIONS } from '../src/core/profile.mjs';
import { createDemoWorkspace } from '../src/demo.mjs';
import { readChannel, readVfo, vfoOffset, attributeOffset, patchChannelInImage } from '../src/core/channel-codec.mjs';
import { BAND_PLAN_COVERAGE, patchVfoBandInImage } from '../src/core/band-codec.mjs';
import { radioStationOffset, decodeRadioBank } from '../src/core/radio-codec.mjs';
import { readContact, STRUCTURED_TABLES } from '../src/core/settings-codec.mjs';

const fixture = createDemoWorkspace().data;
const channel = index => ({ kind: 'channel', index });
const radio = (band, index = 1, chip = 'si4732') => ({ kind: 'radio', chip, band, index });
const contact = (index = 0, contactKind = 'dtmf') => ({ kind: 'contact', contactKind, index });
const workspace = (coverage = READ_REGIONS, data = fixture) => new MemoryWorkspace({ data, coverage });
const cell = (ws, target, key) => {
  const found = describeRecordCells(ws, target).find(item => item.key === key);
  assert.ok(found, `Missing ${key} descriptor`);
  return found;
};
function unchangedOutside(before, after, ranges) {
  let cursor = 0;
  for (const [offset, length] of ranges.toSorted((a, b) => a[0] - b[0])) {
    assert.deepEqual(after.subarray(cursor, offset), before.subarray(cursor, offset), `Unexpected edit before 0x${offset.toString(16)}`);
    cursor = offset + length;
  }
  assert.deepEqual(after.subarray(cursor), before.subarray(cursor));
}

test('channel descriptors expose form strings, stock enum values and explicit pre-reverse TX', () => {
  const ws = workspace(), target = channel(1), before = ws.data.slice();
  const cells = describeRecordCells(ws, target);
  assert.deepEqual(cells.map(item => item.key), ['name', 'rxMHz', 'txMHz', 'mode', 'power', 'bandwidth', 'step',
    'rxTone', 'txTone', 'reverse', 'busyLockout', 'scanList', 'squelch']);
  assert.equal(cell(ws, target, 'step').value, '9');
  assert.equal(cell(ws, target, 'step').display, '12500 Hz');
  assert.equal(cell(ws, target, 'scanList').value, '0');
  assert.equal(cell(ws, target, 'scanList').display, '扫描列表 1');
  assert.match(cell(ws, target, 'txMHz').label, /倒频前/);
  assert.deepEqual(cell(ws, target, 'txTone').value, { kind: '1', value: '88.5' });
  assert.equal(cell(ws, target, 'txTone').display, 'CTCSS 88.5 Hz');
  assert.deepEqual(ws.data, before);
  assert.equal(ws.revision, 0);
});

test('editing a name preserves enabled attribute, unknown bytes and every other record without applying', () => {
  const ws = workspace(), target = channel(0);
  ws.data[0x11000] = 0xa2;
  ws.data[0x0c] = 0x7f; // Unknown direction must not block non-frequency fields.
  ws.data[0x10] = 0xe5;
  ws.data[0x22] = 0xb2; ws.data[0x27] = 0x81; ws.data[0x3f] = 0x52;
  const before = ws.data.slice(), output = patchRecordCell(ws, target, 'name', '武汉守听');
  assert.equal(readChannel(output, 0).name, '武汉守听');
  assert.equal(readChannel(output, 0).deleted, false);
  assert.equal(output[0x11000], 0xa2);
  unchangedOutside(before, output, [[0x18, 10]]);
  assert.deepEqual(ws.data, before);
  assert.equal(ws.revision, 0); assert.equal(ws.undoStack.length, 0);
  assert.notEqual(output.buffer, ws.data.buffer);
});

test('unchanged unknown enums, tones and undecodable name bytes are never normalized', () => {
  const ws = workspace(), target = channel(0);
  ws.data[0x10] = 254;
  ws.data[0x18] = 0x81; ws.data[0x19] = 0;
  ws.data[0x0a] = 9;
  new DataView(ws.data.buffer).setUint32(0x28, 0x12345678, true);
  const before = ws.data.slice();
  for (const key of ['name', 'power', 'rxTone']) {
    const descriptor = cell(ws, target, key);
    const output = patchRecordCell(ws, target, key, descriptor.value);
    assert.deepEqual(output, before);
    assert.notEqual(output.buffer, ws.data.buffer);
  }
  assert.ok(cell(ws, target, 'power').options.some(option => option.value === '254' && /保留/.test(option.label)));
  assert.match(cell(ws, target, 'rxTone').display, /未知类型 9/);
  assert.throws(() => patchRecordCell(ws, target, 'power', '253'), /枚举/);
  assert.throws(() => patchRecordCell(ws, target, 'rxTone', { kind: '8', value: '123' }), /0\.\.5/);
  assert.deepEqual(ws.data, before);
});

test('RX edit keeps pre-reverse TX, updates only the required bytes and retains band attribute high bits', () => {
  const ws = workspace(), target = channel(1);
  ws.data[0x11001] = 0xa2;
  ws.data[64 + 0x12] = 1;
  const original = readChannel(ws.data, 1), before = ws.data.slice();
  const output = patchRecordCell(ws, target, 'rxMHz', '430.000010');
  const edited = readChannel(output, 1);
  assert.equal(edited.rx_frequency_hz, 430000010);
  assert.equal(edited.derived_tx_frequency_hz_before_reverse, original.derived_tx_frequency_hz_before_reverse);
  assert.equal(edited.offset_direction, 2);
  assert.equal(edited.reverse, 1);
  assert.equal(edited.attribute, 0xa5);
  unchangedOutside(before, output, [[64, 8], [64 + 0x0c, 1], [0x11001, 1]]);
  assert.deepEqual(ws.data, before);
});

test('TX edit keeps RX and attribute, and handles plus, minus and simplex without touching reverse', () => {
  const ws = workspace(), target = channel(0);
  ws.data[0x12] = 1;
  const before = ws.data.slice(), rx = readChannel(before, 0).rx_frequency_hz;
  for (const [text, tx, direction] of [['146.100010', 146100010, 1], ['144.900010', 144900010, 2], ['145.500000', 145500000, 0]]) {
    const output = patchRecordCell(ws, target, 'txMHz', text), c = readChannel(output, 0);
    assert.equal(c.rx_frequency_hz, rx);
    assert.equal(c.derived_tx_frequency_hz_before_reverse, tx);
    assert.equal(c.offset_direction, direction);
    assert.equal(c.reverse, 1);
    assert.equal(c.attribute, before[0x11000]);
    unchangedOutside(before, output, [[4, 4], [0x0c, 1]]);
  }
});

test('channel frequencies use exact 10 Hz units and enforce validated parsing bounds', () => {
  const ws = workspace(), before = ws.data.slice();
  for (const value of ['145.000001', '145.000009', '24.999990', '580.000010', '1e2', '0x91', '-145', '145.0000001'])
    assert.throws(() => patchRecordCell(ws, channel(0), 'rxMHz', value));
  assert.equal(readChannel(patchRecordCell(ws, channel(0), 'rxMHz', '25.000000'), 0).rx_frequency_hz, 25000000);
  assert.equal(readChannel(patchRecordCell(ws, channel(0), 'rxMHz', '580.000000'), 0).rx_frequency_hz, 580000000);
  assert.throws(() => patchRecordCell(ws, channel(0), 'txMHz', 145.5), /字符串/);
  assert.deepEqual(ws.data, before);
});

test('RX requires the complete loaded band plan; TX and other fields remain editable on a partial read', () => {
  const coverage = [{ address: 0, length: 64 }, { address: 0x11000, length: 1 }];
  for (const ranges of [coverage, [...coverage, BAND_PLAN_COVERAGE[0]], [...coverage, BAND_PLAN_COVERAGE[1]]]) {
    const ws = workspace(ranges);
    assert.equal(cell(ws, channel(0), 'rxMHz').disabled, true);
    assert.match(cell(ws, channel(0), 'rxMHz').help, /频段/);
    assert.throws(() => patchRecordCell(ws, channel(0), 'rxMHz', '145.600000'), /频段/);
    assert.equal(readChannel(patchRecordCell(ws, channel(0), 'txMHz', '145.600000'), 0).derived_tx_frequency_hz_before_reverse, 145600000);
    assert.equal(readChannel(patchRecordCell(ws, channel(0), 'power', '2'), 0).power, 2);
  }
});

test('RX attributes follow active custom ranges and reject a disabled band or a factory gap', () => {
  const ws = workspace();
  ws.data = patchVfoBandInImage(ws.data, 2, { rx_start_hz: 144000000, rx_end_hz: 146000000 });
  ws.data[0x19008] = 1;
  ws.data[0x11000] = 0xd2;
  assert.equal(readChannel(patchRecordCell(ws, channel(0), 'rxMHz', '144.000000'), 0).attribute, 0xd2);
  assert.equal(readChannel(patchRecordCell(ws, channel(0), 'rxMHz', '146.000000'), 0).attribute, 0xd2);
  assert.throws(() => patchRecordCell(ws, channel(0), 'rxMHz', '143.999990'), /active band ranges/);
  ws.data = patchVfoBandInImage(ws.data, 2, { rx_enabled: false });
  assert.throws(() => patchRecordCell(ws, channel(0), 'rxMHz', '145.000000'), /disabled band/);
  const factory = workspace();
  assert.throws(() => patchRecordCell(factory, channel(0), 'rxMHz', '90.000000'), /active band ranges/);
});

test('unknown offset direction blocks only changed frequencies and preserves an unchanged original', () => {
  const ws = workspace(), target = channel(0);
  ws.data[0x0c] = 17;
  for (const key of ['rxMHz', 'txMHz']) {
    const descriptor = cell(ws, target, key);
    assert.equal(descriptor.disabled, true);
    assert.throws(() => patchRecordCell(ws, target, key, '146.000000'), /未知/);
    assert.deepEqual(patchRecordCell(ws, target, key, descriptor.value), ws.data);
  }
  const output = patchRecordCell(ws, target, 'squelch', '7');
  assert.equal(readChannel(output, 0).squelch, 7);
  assert.equal(readChannel(output, 0).offset_direction, 17);
});

test('raw offset underflow or overflow is inspectable and blocks only quick frequency repairs', () => {
  for (const [direction, offset] of [[2, 200000000], [1, 500000000]]) {
    const ws = workspace();
    ws.data = patchChannelInImage(ws.data, 0, { offset_hz: offset, offset_direction: direction });
    const before = ws.data.slice(), target = channel(0);
    assert.doesNotThrow(() => describeRecordCells(ws, target));
    assert.equal(cell(ws, target, 'rxMHz').disabled, true);
    assert.equal(cell(ws, target, 'txMHz').disabled, true);
    assert.match(cell(ws, target, 'txMHz').help, /夹紧/);
    for (const key of ['rxMHz', 'txMHz']) assert.throws(() => patchRecordCell(ws, target, key, '146.000000'), /夹紧/);
    const output = patchRecordCell(ws, target, 'name', '原值保留');
    unchangedOutside(before, output, [[0x18, 10]]);
    assert.equal(readChannel(output, 0).offset_hz, offset);
    assert.equal(readChannel(output, 0).offset_direction, direction);
  }
});

test('equivalent frequency formatting is a no-op and preserves an unused raw offset', () => {
  const ws = workspace();
  ws.data = patchChannelInImage(ws.data, 0, { offset_hz: 987654320, offset_direction: 0 });
  const before = ws.data.slice();
  for (const key of ['rxMHz', 'txMHz']) assert.deepEqual(patchRecordCell(ws, channel(0), key, '145.5'), before);
});

test('VFO edits require the shared attribute coverage and preserve it across A/B without a band plan', () => {
  const band = 3, offset = vfoOffset(band, 1), attr = attributeOffset(999 + band);
  const ws = workspace([{ address: offset, length: 64 }, { address: attr, length: 1 }]);
  ws.data[attr] = 0xa3;
  const before = ws.data.slice(), target = { kind: 'vfo', index: band * 2 + 1 };
  assert.equal(cell(ws, target, 'rxMHz').disabled, false);
  const output = patchRecordCell(ws, target, 'rxMHz', '430.100010');
  const edited = readVfo(output, band, 1);
  assert.equal(edited.rx_frequency_hz, 430100010);
  assert.equal(edited.derived_tx_frequency_hz_before_reverse, readVfo(before, band, 1).derived_tx_frequency_hz_before_reverse);
  assert.equal(edited.attribute, 0xa3);
  unchangedOutside(before, output, [[offset, 8], [offset + 0x0c, 1]]);
  const incomplete = workspace([{ address: offset, length: 64 }]);
  assert.throws(() => describeRecordCells(incomplete, target), /未读取/);
});

test('tone editing parses octal DCS, keeps inversion separate and clears both type and value', () => {
  const ws = workspace(), target = channel(0), before = ws.data.slice();
  for (const [kind, expectedDisplay] of [['2', 'DCS-N 023'], ['3', 'DCS-I 023']]) {
    const output = patchRecordCell(ws, target, 'rxTone', { kind, value: '023' });
    assert.equal(readChannel(output, 0).rx_tone.value, 0o23);
    assert.equal(readChannel(output, 0).rx_tone.kind, Number(kind));
    unchangedOutside(before, output, [[0x0a, 1], [0x28, 4]]);
    assert.equal(cell(workspace(READ_REGIONS, output), target, 'rxTone').display, expectedDisplay);
  }
  const withTone = workspace(READ_REGIONS, patchRecordCell(ws, target, 'txTone', { kind: '1', value: '88.5' }));
  assert.equal(readChannel(withTone.data, 0).tx_tone.value, 885);
  const cleared = readChannel(patchRecordCell(withTone, target, 'txTone', { kind: '0', value: '88.5' }), 0);
  assert.equal(cleared.tx_tone.kind, 0); assert.equal(cleared.tx_tone.value, 0);
});

test('tone ranges and value types match full-editor encoding, including U23 and U24', () => {
  const ws = workspace(), target = channel(0);
  for (const [kind, value] of [['1', '59.9'], ['1', '260.1'], ['1', '88.55'], ['2', '089'], ['2', '1000'], ['4', '8388608'], ['5', '16777216']])
    assert.throws(() => patchRecordCell(ws, target, 'txTone', { kind, value }));
  for (const [kind, value] of [['4', '8388607'], ['5', '16777215']]) {
    const output = patchRecordCell(ws, target, 'txTone', { kind, value });
    assert.equal(readChannel(output, 0).tx_tone.value, Number(value));
    assert.match(cell(workspace(READ_REGIONS, output), target, 'txTone').display, new RegExp(`U2[34] ${value}`));
  }
  for (const value of [null, '023', [], { kind: 2, value: '023' }, { kind: '2', value: 23 }, { kind: '2', value: '023', raw: 1 }])
    assert.throws(() => patchRecordCell(ws, target, 'rxTone', value));
});

test('select descriptors map only their stock fields; unknown and unsupported keys cannot write', () => {
  const ws = workspace(), target = channel(0);
  for (const [key, value, field] of [['mode', '3', 'modulation'], ['power', '2', 'power'], ['bandwidth', '1', 'bandwidth'],
    ['step', '6', 'step_index'], ['reverse', '1', 'reverse'], ['busyLockout', '1', 'busy_lockout'],
    ['scanList', '255', 'scan_list'], ['squelch', '9', 'squelch']]) {
    const edited = readChannel(patchRecordCell(ws, target, key, value), 0);
    assert.equal(edited[field], Number(value));
    assert.equal(edited.attribute, readChannel(ws.data, 0).attribute);
  }
  for (const [key, value] of [['mode', '4'], ['power', '3'], ['bandwidth', '2'], ['step', '13'], ['reverse', '2'], ['scanList', '33'], ['squelch', '10']])
    assert.throws(() => patchRecordCell(ws, target, key, value), /枚举/);
  for (const key of ['active', 'attribute', 'offset_direction', 'raw', '__proto__', 'toString'])
    assert.throws(() => patchRecordCell(ws, target, key, '0'), /不支持/);
  assert.throws(() => patchRecordCell(ws, target, 'reverse', true), /字符串/);
});

test('channel names enforce GB2312 byte limits while preserving the remaining name allocation', () => {
  const ws = workspace(), target = channel(0), before = ws.data.slice();
  const output = patchRecordCell(ws, target, 'name', '武汉守听台');
  assert.equal(readChannel(output, 0).name, '武汉守听台');
  unchangedOutside(before, output, [[0x18, 10]]);
  assert.throws(() => patchRecordCell(ws, target, 'name', '武汉守听频道'), /maximum|bytes/);
  assert.throws(() => patchRecordCell(ws, target, 'name', '📻'), /representable/);
});

test('empty channels and broadcast records require full initialization, while empty contacts remain editable', () => {
  const ws = workspace();
  assert.deepEqual(describeRecordCells(ws, channel(20)), []);
  assert.deepEqual(describeRecordCells(ws, radio('sw', 20)), []);
  assert.throws(() => patchRecordCell(ws, channel(20), 'name', 'test'), /空槽/);
  assert.throws(() => patchRecordCell(ws, radio('sw', 20), 'frequency', '14.100000'), /空槽/);
  assert.deepEqual(describeRecordCells(ws, contact(5)).map(item => item.key), ['name', 'code']);
  assert.equal(readContact(patchRecordCell(ws, contact(5), 'code', '00123'), 'dtmf', 5).code, '00123');
});

test('FM edits from either chip share exactly the same storage and never expose AM/BFO writes', () => {
  const ws = workspace(), target = radio('fm', 1, 'bk1080');
  const offset = radioStationOffset('bk1080', 'fm', 1);
  ws.data[offset + 4] = 0x83; ws.data[offset + 5] = 0x79;
  new DataView(ws.data.buffer).setUint16(offset + 6, 0x9a71, true);
  const before = ws.data.slice(), output = patchRecordCell(ws, target, 'frequency', '99.100010');
  assert.equal(decodeRadioBank(output, 'si4732', 'fm').stations[1].frequency_hz, 99100010);
  assert.equal(decodeRadioBank(output, 'bk1080', 'fm').stations[1].frequency_hz, 99100010);
  unchangedOutside(before, output, [[offset, 4]]);
  assert.equal(cell(ws, target, 'mode').display, 'FM');
  assert.equal(cell(ws, target, 'mode').disabled, true);
  assert.equal(cell(ws, target, 'bfo').disabled, true);
  assert.throws(() => patchRecordCell(ws, target, 'mode', '1'), /FM/);
  assert.throws(() => patchRecordCell(ws, target, 'bfo', '100'), /FM/);
  assert.deepEqual(patchRecordCell(ws, target, 'bfo', cell(ws, target, 'bfo').value), before);
});

test('Si4732 BFO uses signed 10 Hz increments and changing another field preserves unusual BFO words', () => {
  const ws = workspace(), target = radio('sw'), offset = radioStationOffset('si4732', 'sw', 1);
  new DataView(ws.data.buffer).setInt16(offset + 6, 32767, true);
  const before = ws.data.slice();
  assert.equal(cell(ws, target, 'bfo').value, '32767');
  assert.deepEqual(patchRecordCell(ws, target, 'bfo', '32767'), before);
  const moved = patchRecordCell(ws, target, 'frequency', '14.100010');
  assert.equal(decodeRadioBank(moved, 'si4732', 'sw').stations[1].bfo_raw, 32767);
  unchangedOutside(before, moved, [[offset, 4]]);
  for (const value of ['-16380', '-100', '0', '16380']) {
    const output = patchRecordCell(ws, target, 'bfo', value);
    assert.equal(decodeRadioBank(output, 'si4732', 'sw').stations[1].bfo_hz, Number(value));
    unchangedOutside(before, output, [[offset + 6, 2]]);
  }
  for (const value of ['-16390', '16390', '1', '-101', '1.0', 'NaN'])
    assert.throws(() => patchRecordCell(ws, target, 'bfo', value));
  const lsb = patchRecordCell(ws, target, 'mode', '2');
  assert.equal(decodeRadioBank(lsb, 'si4732', 'sw').stations[1].mode, 'LSB');
  unchangedOutside(before, lsb, [[offset + 4, 1]]);
});

test('radio frequency edits enforce band boundaries, preserve other bytes on clearing, and cannot clear VFO', () => {
  const ws = workspace(), target = radio('sw'), offset = radioStationOffset('si4732', 'sw', 1), before = ws.data.slice();
  for (const value of ['1.799990', '30.000010', '14.100001'])
    assert.throws(() => patchRecordCell(ws, target, 'frequency', value));
  for (const value of ['1.800000', '30.000000']) assert.ok(patchRecordCell(ws, target, 'frequency', value) instanceof Uint8Array);
  const output = patchRecordCell(ws, target, 'frequency', '');
  assert.equal(decodeRadioBank(output, 'si4732', 'sw').stations[1].empty, true);
  unchangedOutside(before, output, [[offset, 4]]);
  for (const value of ['', ' ', '0', '0.000000'])
    assert.throws(() => patchRecordCell(ws, radio('sw', 0), 'frequency', value), /VFO/);
});

test('contact edits keep names and numeric codes separate, preserve leading zeros, and enforce byte limits', () => {
  const ws = workspace(), target = contact(0, 'five_tone');
  const offset = STRUCTURED_TABLES.five_tone_contacts.offset, before = ws.data.slice();
  const output = patchRecordCell(ws, target, 'code', '00123456');
  assert.equal(readContact(output, 'five_tone', 0).code, '00123456');
  unchangedOutside(before, output, [[offset + 16, 8]]);
  const named = patchRecordCell(ws, target, 'name', '武汉五音联系人甲');
  assert.equal(readContact(named, 'five_tone', 0).name, '武汉五音联系人甲');
  unchangedOutside(before, named, [[offset, 16]]);
  for (const value of ['123456789', '12*3', 'A123', '１２３'])
    assert.throws(() => patchRecordCell(ws, target, 'code', value));
  assert.throws(() => patchRecordCell(ws, target, 'name', '武汉五音联系人甲乙'), /bytes|maximum/);
});

test('an unedited malformed contact code is preserved even when the name changes', () => {
  const ws = workspace(), target = contact(), offset = STRUCTURED_TABLES.dtmf_contacts.offset;
  ws.data[offset + 16] = 0x80; ws.data[offset + 17] = 0;
  const before = ws.data.slice(), descriptor = cell(ws, target, 'code');
  assert.match(descriptor.value, /\\x80/);
  assert.deepEqual(patchRecordCell(ws, target, 'code', descriptor.value), before);
  unchangedOutside(before, patchRecordCell(ws, target, 'name', '联系人'), [[offset, 16]]);
});

test('all target locators, data types and required coverage are validated before reading or patching', () => {
  const ws = workspace();
  const invalid = [null, [], {}, { kind: 'message', index: 0 }, channel(-1), channel(999), channel('0'),
    { ...channel(0), address: 0 }, { kind: 'vfo', index: 14 }, radio('lw', 0, 'bk1080'), radio('fm', 33),
    radio('sw', 129), radio('constructor'), radio('fm', 0, 'toString'), contact(16), contact(0, 'dtmf_contacts')];
  for (const target of invalid) {
    assert.throws(() => describeRecordCells(ws, target));
    assert.throws(() => patchRecordCell(ws, target, 'name', 'test'));
  }
  assert.throws(() => describeRecordCells({ data: ws.data, require() {} }, channel(0)), /MemoryWorkspace/);
  const insufficient = [
    [channel(0), [{ address: 0, length: 64 }]],
    [channel(0), [{ address: 0, length: 63 }, { address: 0x11000, length: 1 }]],
    [radio('sw'), [{ address: radioStationOffset('si4732', 'sw', 1), length: 7 }]],
    [contact(), [{ address: STRUCTURED_TABLES.dtmf_contacts.offset, length: 23 }]],
  ];
  for (const [target, coverage] of insufficient) {
    const partial = workspace(coverage);
    assert.throws(() => describeRecordCells(partial, target), /未读取/);
    assert.throws(() => patchRecordCell(partial, target, 'name', 'test'), /未读取/);
  }
  const target = radio('sw'), partial = workspace([{ address: radioStationOffset('si4732', 'sw', 1), length: 8 }]);
  assert.equal(describeRecordCells(partial, target).length, 3);
  assert.ok(patchRecordCell(partial, target, 'frequency', '14.100000') instanceof Uint8Array);
});

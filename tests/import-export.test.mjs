// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoWorkspace } from '../src/demo.mjs';
import { PROFILE } from '../src/core/profile.mjs';
import { MemoryWorkspace } from '../src/core/workspace.mjs';
import { patchChannelInImage, readChannel } from '../src/core/channel-codec.mjs';
import { exportProject, importProject, importNor, exportNor, parseCsv, stringifyCsv,
  exportChannelsCsv, importChannelsCsv, exportRadioCsv, importRadioCsv, exportCpsCsv, exportCpsCsvFile,
  decodeCsvFile, importCpsCsv, overlayConfiguration } from '../src/core/import-export.mjs';

test('project roundtrip preserves baseline, edits and sparse coverage without live authority', async () => {
  const ws = createDemoWorkspace(); ws.apply(patchChannelInImage(ws.data, 0, { name: '修改名', rx_frequency_hz: 145512500 }));
  const text = await exportProject(ws), imported = await importProject(text);
  assert.deepEqual(imported.data, ws.data); assert.deepEqual(imported.baseline, ws.baseline);
  assert.deepEqual(imported.coverage, ws.coverage); assert.equal(imported.mode, 'offline'); assert.equal(imported.sessionId, null);
  assert.equal(imported.dirtyBytes(), ws.dirtyBytes()); assert.throws(() => exportNor(imported), /伪造/);
});
test('project parser rejects changed hashes, wrong product and overlapping intervals', async () => {
  const project = JSON.parse(await exportProject(createDemoWorkspace()));
  const badHash = structuredClone(project); badHash.segments[0].sha256 = '0'.repeat(64);
  await assert.rejects(importProject(JSON.stringify(badHash)), /SHA-256/);
  const badModel = structuredClone(project); badModel.profile = 'K82';
  await assert.rejects(importProject(JSON.stringify(badModel)), /其他机型/);
  const badOverlap = structuredClone(project); badOverlap.segments[1].address = 1;
  await assert.rejects(importProject(JSON.stringify(badOverlap)), /address/);
});
test('raw imports distinguish 4 MiB capacity, partial 2 MiB and MCU firmware', () => {
  assert.equal(importNor(new Uint8Array(0x200000)).complete, false);
  const data = new Uint8Array(PROFILE.capacity), view = new DataView(data.buffer);
  assert.equal(importNor(data).complete, true); assert.equal(exportNor(importNor(data)).length, PROFILE.capacity);
  view.setUint32(0, 0x20004000, true); view.setUint32(4, 0x08002501, true);
  assert.throws(() => importNor(data), /MCU/);
  assert.throws(() => importNor(new Uint8Array(118974)), /固件更新包/);
});
test('CSV reader handles BOM, CRLF, quoted commas and embedded newlines; rejects malformed syntax', () => {
  const rows = [['a', 'b'], ['hello,"x"', 'line1\nline2']];
  assert.deepEqual(parseCsv(stringifyCsv(rows)), rows);
  assert.throws(() => parseCsv('a,b\n"x"oops,y'), /多余字符/);
  assert.throws(() => parseCsv('a,b\n"x,y'), /未闭合/);
  assert.throws(() => parseCsv('a,b\nx,y,z'), /列/);
});
test('lossless channel CSV preserves all 64 bytes and attributes, not merely visible columns', () => {
  const ws = createDemoWorkspace(); ws.data[0x23] = 0xa7;
  const exported = exportChannelsCsv(ws), result = importChannelsCsv(ws, exported);
  assert.equal(result.count, 999); assert.deepEqual(result.data, ws.data);
  const rows = parseCsv(exported); rows[1][4] = 'other';
  assert.throws(() => importChannelsCsv(ws, stringifyCsv(rows)), /不一致/);
  rows[1][0] = 'K82/v1'; assert.throws(() => importChannelsCsv(ws, stringifyCsv(rows)), /机型/);
});
test('radio CSV includes VFO, all four Si4732 banks, and does not mix BK1080 with AM banks', () => {
  const ws = createDemoWorkspace();
  const si = exportRadioCsv(ws, 'si4732'), bk = exportRadioCsv(ws, 'bk1080');
  assert.equal(parseCsv(si).length, 1 + 33 * 3 + 129); assert.equal(parseCsv(bk).length, 34);
  assert.deepEqual(importRadioCsv(ws, si).data, ws.data); assert.deepEqual(importRadioCsv(ws, bk).data, ws.data);
  const rows = parseCsv(si); rows[34][1] = 'bk1080';
  assert.throws(() => importRadioCsv(ws, stringifyCsv(rows)), /组合无效/);
});
test('CPS 22-column semantic roundtrip handles 0-based scan lists and octal DCS', () => {
  const ws = createDemoWorkspace(); ws.apply(patchChannelInImage(ws.data, 0, { rx_tone: { kind: 3, value: 0o555 }, scan_list: 31 }));
  const csv = exportCpsCsv(ws), rows = parseCsv(csv);
  assert.equal(rows[1][7], '555'); assert.equal(rows[1][11], '32'); assert.equal(rows[1][21], 'Current Channel');
  const result = importCpsCsv(ws, csv), channel = readChannel(result.data, 0);
  assert.equal(channel.rx_tone.value, 0o555); assert.equal(channel.scan_list, 31);
  assert.deepEqual(result.data, ws.data);
});
test('CPS refuses legacy 20-column, sparse/reordered rows and the SSB/CW mismatch', () => {
  const ws = createDemoWorkspace(), rows = parseCsv(exportCpsCsv(ws));
  const wrongColumns = structuredClone(rows); [wrongColumns[0][2], wrongColumns[0][3]] = [wrongColumns[0][3], wrongColumns[0][2]];
  assert.throws(() => importCpsCsv(ws, stringifyCsv(wrongColumns)), /不能重排/);
  assert.throws(() => importCpsCsv(ws, stringifyCsv(rows.slice(0, 3))), /999/);
  [rows[1], rows[2]] = [rows[2], rows[1]];
  assert.throws(() => importCpsCsv(ws, stringifyCsv(rows)), /行位置/);
  assert.throws(() => importCpsCsv(ws, stringifyCsv([Array(20).fill('x')])), /20 列/);
  for (const modulation of [2, 3]) {
    ws.apply(patchChannelInImage(ws.data, 0, { modulation }));
    assert.throws(() => exportCpsCsv(ws), /SSB\/CW/);
  }
});
test('CPS Chinese export uses the CPS UI labels in all affected columns, including empty channels', () => {
  const ws = createDemoWorkspace();
  ws.apply(patchChannelInImage(ws.data, 0, { name: '武汉测试', tx_tone: { kind: 1, value: 885 },
    rx_tone: { kind: 2, value: 0o023 }, power: 2, busy_lockout: 1, scan_list: 32,
    reverse: 1, scrambler: 0, signaling_decode: 1, ptt_id: 3, aprs_receive: 1,
    aprs_ptt: 2, aprs_tx_channel: 0 }));
  const csv = exportCpsCsv(ws, { language: 'zh' }), rows = parseCsv(csv);
  assert.equal(rows.length, 1000); assert.equal(rows[0].length, 22);
  assert.deepEqual(rows[0].slice(0, 8), ['序号', '名称', '接收频率[MHZ]', '发射频率[MHZ]', '亚音编码类型', '亚音编码', '亚音解码类型', '亚音解码']);
  for (const [column, expected] of [[1, '武汉测试'], [4, '模拟亚音'], [5, '88.5'], [6, '数字亚音'],
    [7, '023'], [9, '超高功率'], [10, '打开'], [11, '扫描所有信道'], [13, '打开'],
    [15, '关闭'], [16, '打开'], [17, '开始和结束'], [19, '打开'], [20, '结束'], [21, '当前信道']])
    assert.equal(rows[1][column], expected, `Chinese CPS column ${column}`);
  assert.deepEqual(rows[999], ['999', ...Array(21).fill('')]);
  assert.deepEqual(importCpsCsv(ws, csv).data, ws.data);
  assert.equal(exportCpsCsv(ws), exportCpsCsv(ws, { language: 'en' }));
  assert.throws(() => exportCpsCsv(ws, { language: 'K82' }), /语言/);
});
test('CPS file export keeps language separate from explicit UTF-8 BOM or strict GB2312 bytes', () => {
  const ws = createDemoWorkspace();
  ws.apply(patchChannelInImage(ws.data, 0, { name: '武汉测试' }));
  for (const language of ['en', 'zh']) for (const encoding of ['utf-8', 'gb2312']) {
    const before = ws.data.slice(), result = exportCpsCsvFile(ws, { language, encoding });
    assert.ok(result.data instanceof Uint8Array);
    assert.equal(result.language, language); assert.equal(result.encoding, encoding);
    assert.equal(result.mimeType, `text/csv;charset=${encoding}`);
    assert.equal(decodeCsvFile(result.data), exportCpsCsv(ws, { language }).slice(1));
    assert.deepEqual(importCpsCsv(ws, decodeCsvFile(result.data)).data, before);
    assert.deepEqual(ws.data, before, 'File export must not change the workspace');
    if (encoding === 'utf-8') assert.deepEqual([...result.data.slice(0, 3)], [0xef, 0xbb, 0xbf]);
    else {
      assert.equal(result.data.includes(0), false, 'GB2312 must not contain allocation padding');
      assert.deepEqual([...result.data.slice(0, 5)], language === 'zh' ? [0xd0, 0xf2, 0xba, 0xc5, 0x2c] : [0x4e, 0x6f, 0x2e, 0x2c, 0x4e]);
    }
  }
  assert.throws(() => exportCpsCsvFile(ws, { encoding: 'gbk' }), /编码/);
  // A1 A4 means U+30FB in GB2312, but U+00B7 in common Windows/WHATWG
  // Chinese decoders. Never silently rename this already-loaded channel.
  ws.apply(patchChannelInImage(ws.data, 0, { name: '台・一' }));
  assert.throws(() => exportCpsCsvFile(ws, { language: 'zh', encoding: 'gb2312' }), /解释不同/);
  const utf8 = exportCpsCsvFile(ws, { language: 'zh', encoding: 'utf-8' });
  assert.equal(parseCsv(decodeCsvFile(utf8.data))[1][1], '台・一');
});
test('CPS export rejects an unknown offset direction instead of exporting its 25 MHz fallback', () => {
  const ws = createDemoWorkspace(); ws.data[0x0c] = 9;
  const before = ws.data.slice();
  for (const language of ['en', 'zh']) {
    assert.throws(() => exportCpsCsv(ws, { language }), /频差方向原始值 9 未知/);
    assert.throws(() => exportCpsCsvFile(ws, { language, encoding: 'gb2312' }), /频差方向/);
  }
  assert.deepEqual(ws.data, before);
  assert.equal(parseCsv(exportChannelsCsv(ws))[1][3], readChannel(ws.data, 0).raw_hex, 'Lossless export still preserves the original record');
});
test('overlay restores only known writable ranges and keeps live original baseline intact', () => {
  const source = createDemoWorkspace(), target = createDemoWorkspace();
  source.data[0] ^= 1; source.data[0x17000] = 55; source.data[0x19000] = 33; source.data[0x1c008] = 66;
  source.data[0x1c100] = 77; source.data[0x45006] = 88;
  const result = overlayConfiguration(target, source);
  assert.equal(result.data[0], source.data[0]); assert.equal(result.data[0x17000], target.data[0x17000]);
  assert.equal(result.data[0x19000], target.data[0x19000]); assert.equal(result.data[0x1c008], 66);
  assert.equal(result.data[0x1c100], target.data[0x1c100]); assert.equal(result.data[0x45006], target.data[0x45006]);
  assert.notEqual(target.baseline[0], result.data[0]);
});

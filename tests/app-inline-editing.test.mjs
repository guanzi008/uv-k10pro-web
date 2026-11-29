// SPDX-License-Identifier: MIT
// Real controller and UI with synthetic local data. No physical radio is used.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { createDemoWorkspace } from '../src/demo.mjs';
import { importProject } from '../src/core/import-export.mjs';
import { readChannel, readVfo } from '../src/core/channel-codec.mjs';
import { decodeRadioBank } from '../src/core/radio-codec.mjs';
import { readContact } from '../src/core/settings-codec.mjs';

const { JSDOM, VirtualConsole } = createRequire(import.meta.url)('jsdom');
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
let appNumber = 0;
function environment() {
  const errors = [], downloads = [], timers = new Set(), urls = new Map();
  const originalTimeout = globalThis.setTimeout, virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => errors.push(error));
  const dom = new JSDOM(html, { url: 'https://example.test/', pretendToBeVisual: true, virtualConsole });
  const { window } = dom;
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new window.Event('close')); };
  window.HTMLAnchorElement.prototype.click = function () { downloads.push({ name: this.download, blob: urls.get(this.href) }); };
  window.addEventListener('error', event => errors.push(event.error || new Error(event.message)));
  const unhandled = error => errors.push(error); process.on('unhandledRejection', unhandled);
  const originals = new Map(), replacements = { window, document: window.document, navigator: window.navigator,
    Event: window.Event, CustomEvent: window.CustomEvent, AbortController: window.AbortController,
    File: window.File, Node: window.Node, HTMLElement: window.HTMLElement, isSecureContext: true,
    setTimeout(callback, milliseconds, ...args) {
      const timer = originalTimeout(callback, milliseconds, ...args); timers.add(timer); return timer;
    } };
  for (const [key, value] of Object.entries(replacements)) {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  const createUrl = URL.createObjectURL, revokeUrl = URL.revokeObjectURL;
  URL.createObjectURL = blob => { const url = `blob:cell-test-${urls.size}`; urls.set(url, blob); return url; };
  URL.revokeObjectURL = () => {};
  return { window, errors, downloads, cleanup() {
    for (const timer of timers) clearTimeout(timer); process.off('unhandledRejection', unhandled);
    URL.createObjectURL = createUrl; URL.revokeObjectURL = revokeUrl;
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key];
    }
    window.close();
  } };
}
function required(selector, root = document) {
  const node = root.querySelector(selector); assert.ok(node, `Missing ${selector}`); return node;
}
function namedButton(name, root = document) {
  const node = [...root.querySelectorAll('button')].find(button => button.textContent.trim() === name);
  assert.ok(node, `Missing button ${name}`); return node;
}
async function press(button) { assert.equal(button.disabled, false); button.click(); await delay(0); }
async function eventually(predicate, message) {
  const until = Date.now() + 5000;
  while (Date.now() < until) { if (predicate()) return; await delay(5); }
  assert.ok(predicate(), `${message}; ${document.querySelector('#toast-stack')?.textContent}`);
}
function change(control, value) {
  control.value = value;
  control.dispatchEvent(new Event('input', { bubbles: true }));
  control.dispatchEvent(new Event('change', { bubbles: true }));
}
async function nav(view) { await press(required(`.nav-item[data-view="${view}"]`)); }
function cell(target, key) {
  const button = [...document.querySelectorAll('button[data-edit-key][data-record-target]')].find(node => {
    const actual = JSON.parse(node.dataset.recordTarget);
    return node.dataset.editKey === key && Object.keys(actual).length === Object.keys(target).length &&
      Object.entries(target).every(([name, value]) => actual[name] === value);
  });
  assert.ok(button, `Missing cell ${JSON.stringify(target)} / ${key}`); return button;
}
async function edit(target, key, value) {
  await press(cell(target, key)); const control=required('[data-inline-value]');change(control, value);
  if(control.tagName==='SELECT')await eventually(()=>document.querySelector('[data-inline-value]')&&!required('[data-inline-value]').disabled,'Selected value did not finish saving');
  await press(required('[data-inline-save]'));
  await eventually(() => !document.querySelector('[data-inline-editor]'), 'Cell did not save');
}
async function start() {
  await import(`../src/app.mjs?inline-integration-${++appNumber}`);
  await press(namedButton('载入演示工作区'));
}
async function exported(env) {
  await nav('backup'); const count = env.downloads.length;
  await press(namedButton('导出工作区项目'));
  await eventually(() => env.downloads.length === count + 1, 'Project did not export');
  return importProject(await env.downloads.at(-1).blob.text());
}

test('real app inline: a name edit preserves the active slot and all other bytes; frequency validation and undo stay atomic', async () => {
  const env = environment(), original = createDemoWorkspace().data;
  try {
    await start(); const target = { kind: 'channel', index: 0 };
    await edit(target, 'name', 'CELL01');
    let workspace = await exported(env), expected = original.slice();
    expected.set(workspace.data.subarray(0x18, 0x22), 0x18);
    assert.deepEqual(workspace.data, expected, 'Editing one name cannot normalize unrelated bytes or clear its attribute');
    assert.equal(readChannel(workspace.data, 0).deleted, false);
    await nav('channels'); await press(cell(target, 'rxMHz'));
    change(required('[data-inline-value]'), '430.500001'); await press(required('[data-inline-save]'));
    await eventually(() => document.querySelector('[data-inline-error]')?.textContent.length > 0, 'Inexact frequency did not report an error');
    assert.equal(required('[data-inline-value]').value, '430.500001', 'Failed input remains editable');
    change(required('[data-inline-value]'), '430.500010'); await press(required('[data-inline-save]'));
    await eventually(() => !document.querySelector('[data-inline-editor]'), 'Corrected frequency did not save');
    workspace = await exported(env);
    const channel = readChannel(workspace.data, 0);
    assert.equal(channel.rx_frequency_hz, 430500010);
    assert.equal(channel.derived_tx_frequency_hz_before_reverse, 145500000, 'RX cell keeps the stored TX frequency');
    assert.equal(channel.attribute, 5); assert.equal(channel.name, 'CELL01');
    await press(namedButton('撤销')); workspace = await exported(env);
    assert.deepEqual(workspace.data, expected, 'One undo restores only the last frequency transaction');
    await nav('channels'); await press(cell(target, 'name'));
    change(required('[data-inline-value]'), 'DISCARD');
    required('[data-inline-value]').dispatchEvent(new env.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assert.equal(document.querySelector('[data-inline-editor]'), null);
    assert.match(cell(target, 'name').textContent, /CELL01/);
    assert.equal(required('#connection-state').textContent, '未连接');
    assert.deepEqual(env.errors.map(String), []);
  } finally { env.cleanup(); }
});

test('real app inline: DCS octal, reversed frequency labels and VFO A/B identity remain model-specific', async () => {
  const env = environment();
  try {
    await start();
    await press(namedButton('详细列'));
    const target = { kind: 'channel', index: 1 };
    await press(cell(target, 'txTone'));
    change(required('[data-inline-tone-kind]'), '3');
    change(required('[data-inline-tone-value]'), '023'); await press(required('[data-inline-save]'));
    await eventually(() => !document.querySelector('[data-inline-editor]'), 'Tone did not save');
    await edit(target, 'reverse', '1');
    assert.match(required('#view-host thead').textContent, /倒频前/);
    let workspace = await exported(env), channel = readChannel(workspace.data, 1);
    assert.equal(channel.tx_tone.kind, 3); assert.equal(channel.tx_tone.value, 0o23);
    assert.equal(channel.reverse, 1); assert.equal(channel.rx_frequency_hz, 145525000);
    assert.equal(channel.derived_tx_frequency_hz_before_reverse, 144925000);
    await nav('vfo'); await edit({ kind: 'vfo', index: 1 }, 'name', 'VFO-B');
    workspace = await exported(env);
    assert.equal(readVfo(workspace.data, 0, 1).name, 'VFO-B');
    assert.equal(readVfo(workspace.data, 0, 0).name, '');
    assert.equal(readVfo(workspace.data, 0, 0).attribute, 0);
    assert.equal(readVfo(workspace.data, 0, 1).attribute, 0);
    assert.deepEqual(env.errors.map(String), []);
  } finally { env.cleanup(); }
});

test('real app inline: FM changes share bytes across chips; SW BFO and contact type target the correct records', async () => {
  const env = environment();
  try {
    await start(); await nav('si4732');
    await press(required('#view-host tbody tr .cell-actions button'));
    change(required('#editor-dialog [data-field-key="frequencyMHz"]'), '0');
    required('#editor-dialog form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await eventually(() => !required('#editor-dialog .form-error').hidden, 'A zero frequency must not erase the VFO');
    assert.match(required('#editor-dialog .form-error').textContent, /VFO 不可清空/);
    await press(namedButton('取消', required('#editor-dialog')));
    await edit({ kind: 'radio', chip: 'si4732', band: 'fm', index: 1 }, 'frequency', '95.900000');
    await nav('bk1080');
    assert.match(cell({ kind: 'radio', chip: 'bk1080', band: 'fm', index: 1 }, 'frequency').textContent, /95\.900/);
    await nav('si4732');
    const bandSelect = [...document.querySelectorAll('select')].find(select => [...select.options].some(option => option.value.toLowerCase() === 'sw'));
    assert.ok(bandSelect, 'Radio band selector missing');
    change(bandSelect, [...bandSelect.options].find(option => option.value.toLowerCase() === 'sw').value);
    await edit({ kind: 'radio', chip: 'si4732', band: 'sw', index: 1 }, 'mode', '2');
    await edit({ kind: 'radio', chip: 'si4732', band: 'sw', index: 1 }, 'bfo', '-1250');
    await nav('contacts');
    await edit({ kind: 'contact', contactKind: 'dtmf', index: 0 }, 'name', '行内联系人');
    await edit({ kind: 'contact', contactKind: 'dtmf', index: 0 }, 'code', '07654321');
    const workspace = await exported(env);
    assert.equal(decodeRadioBank(workspace.data, 'bk1080', 'fm').stations[1].frequency_hz, 95900000);
    assert.equal(decodeRadioBank(workspace.data, 'si4732', 'fm').stations[0].frequency_hz, 88100000);
    const sw = decodeRadioBank(workspace.data, 'si4732', 'sw').stations[1];
    assert.equal(sw.demodulation, 2); assert.equal(sw.bfo_hz, -1250);
    assert.equal(readContact(workspace.data, 'dtmf', 0).name, '行内联系人');
    assert.equal(readContact(workspace.data, 'dtmf', 0).code, '07654321');
    assert.equal(readContact(workspace.data, 'five_tone', 0).name, '五音示例');
    assert.equal(readContact(workspace.data, 'five_tone', 0).code, '12345');
    assert.deepEqual(env.errors.map(String), []);
  } finally { env.cleanup(); }
});

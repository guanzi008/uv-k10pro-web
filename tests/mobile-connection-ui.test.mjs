// SPDX-License-Identifier: MIT
// DOM behavior only. These tests do not exercise an Android Bluetooth stack.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { DEFAULT_K8_BLE_PROFILE } from '../src/protocol/transports.mjs';

const { JSDOM, VirtualConsole }=createRequire(import.meta.url)('jsdom');
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
function environment(){
  const errors=[],timers=new Set(),originalTimeout=globalThis.setTimeout;
  const virtualConsole=new VirtualConsole();virtualConsole.on('jsdomError',error=>errors.push(error));
  const dom=new JSDOM(html,{url:'https://guanzi008.github.io/uv-k10pro-web/',pretendToBeVisual:true,virtualConsole});
  const {window}=dom;
  window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  window.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new window.Event('close'));};
  window.addEventListener('error',event=>errors.push(event.error||new Error(event.message)));
  const values={window,document:window.document,navigator:window.navigator,Node:window.Node,Event:window.Event,
    HTMLElement:window.HTMLElement,AbortController:window.AbortController,isSecureContext:true,
    setTimeout(callback,milliseconds,...args){const timer=originalTimeout(callback,milliseconds,...args);timers.add(timer);return timer;}};
  const originals=new Map();
  for(const [key,value]of Object.entries(values)){originals.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});}
  return {window,errors,cleanup(){for(const timer of timers)clearTimeout(timer);for(const [key,descriptor]of originals){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}window.close();}};
}
function required(selector,root=document){const result=root.querySelector(selector);assert.ok(result,`Missing ${selector}`);return result;}
function namedButton(text,root=document){const result=[...root.querySelectorAll('button')].find(button=>button.textContent.trim()===text);assert.ok(result,`Missing ${text}`);return result;}
function click(control){assert.equal(control.disabled,false);control.click();}
function change(key,value,root=document){const field=required(`[data-field-key="${key}"]`,root);field.value=value;field.dispatchEvent(new Event('change',{bubbles:true}));return field;}
function submit(form){form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));}
const androidCapabilities={serial:true,usb:true,ble:true,platform:'android',recommendedTransport:'ble',secureContext:true,topLevel:true,
  environmentSummary:'安卓浏览器 · HTTPS 安全连接',defaultBleProfile:DEFAULT_K8_BLE_PROFILE};

test('Android connection starts with the K10 BLE preset and keeps the permission request in the submit gesture',async()=>{
  const env=environment(),calls=[];let ui,inSubmit=false;
  try{
    const {mountWorkbench}=await import('../src/ui/workbench.mjs');
    ui=mountWorkbench({onAction(type,payload){calls.push({type,payload,inSubmit});}});
    ui.render({capabilities:androidCapabilities});click(required('#connect-button'));
    const dialog=required('#connection-dialog');
    assert.equal(required('[data-transport]',dialog).dataset.transport,'ble');
    assert.equal(required('[data-transport="ble"]',dialog).getAttribute('aria-pressed'),'true');
    assert.match(required('[aria-label="浏览器连接环境"]').textContent,/安卓浏览器/);
    assert.equal(required('details.connection-advanced',dialog).open,false,'Default BLE parameters remain available without overwhelming the first step');
    assert.equal(required('[data-field-key="serviceUuid"]',dialog).value,DEFAULT_K8_BLE_PROFILE.serviceUuid);
    assert.equal(namedButton('选择设备并连接',dialog).disabled,true);
    click(required('#connection-model-confirm'));
    assert.equal(namedButton('选择设备并连接',dialog).disabled,false);
    inSubmit=true;submit(required('form',dialog));inSubmit=false;
    const connect=calls.find(call=>call.type==='connect');
    assert.equal(connect.inSubmit,true,'Do not await anything before requesting browser device permission');
    assert.equal(connect.payload.transport,'ble');
    assert.equal(connect.payload.modelConfirmed,true);
    assert.equal(connect.payload.selectedModel,'UV-K10 Pro');
    assert.equal(connect.payload.reuseDiscoveredDevice,false,'A normal connection must show the device chooser');
    assert.equal(connect.payload.writeStrategy,'whole-frame');
    assert.equal(connect.payload.lengthConvention,'android-k8');
    assert.equal(connect.payload.wireMode,'plain');
    assert.equal(calls.some(call=>call.type==='cancel'),false,'Submitting a connection must not cancel it when the modal closes');
    assert.deepEqual(env.errors,[]);
  }finally{ui?.destroy();env.cleanup();}
});

test('unsupported contexts explain why device access is unavailable while keeping offline work accessible',async()=>{
  const env=environment();let ui;
  try{
    const {mountWorkbench}=await import('../src/ui/workbench.mjs');ui=mountWorkbench({onAction(){}});
    ui.render({capabilities:{serial:false,usb:false,ble:false,secureContext:false,platform:'android',
      environmentSummary:'当前页面不是安全上下文',serialReason:'需要 HTTPS 才能访问串口',usbReason:'需要 HTTPS 才能访问 USB',bleReason:'需要 HTTPS 才能访问蓝牙'}});
    click(required('#connect-button'));const dialog=required('#connection-dialog');
    assert.equal(dialog.querySelectorAll('[data-transport]:disabled').length,3);
    assert.match(dialog.textContent,/当前页面不是安全上下文/);
    assert.match(required('[data-transport="ble"]',dialog).textContent,/需要 HTTPS 才能访问蓝牙/);
    assert.match(dialog.textContent,/仍可导入备份/);
    assert.equal(namedButton('选择设备并连接',dialog).disabled,true);
    click(namedButton('取消',dialog));assert.equal(required('#import-button').disabled,false);
    ui.render({capabilities:{...androidCapabilities,serialReason:'USB 写频需要 OTG；旧版安卓串口可能仅支持经典蓝牙。'}});
    click(required('#connect-button'));click(required('[data-transport="serial"]',dialog));
    assert.match(required('.connection-method-details',dialog).textContent,/旧版安卓串口可能仅支持经典蓝牙/,'Supported methods must also explain relevant platform limits');
    assert.deepEqual(env.errors,[]);
  }finally{ui?.destroy();env.cleanup();}
});

test('a pending service inspection blocks connection and cancellation discards a late discovery result',async()=>{
  const env=environment(),calls=[];let ui,finish;
  try{
    const {mountWorkbench}=await import('../src/ui/workbench.mjs');
    ui=mountWorkbench({onAction(type,payload){calls.push({type,payload});if(type==='discover-ble')return new Promise(resolve=>{finish=resolve;});}});
    ui.render({capabilities:androidCapabilities});click(required('#connect-button'));
    const dialog=required('#connection-dialog');click(required('#connection-model-confirm'));
    required('details.connection-advanced',dialog).open=true;click(namedButton('检查 BLE 服务',dialog));
    assert.equal(namedButton('选择设备并连接',dialog).disabled,true);
    assert.equal(required('[data-transport="serial"]',dialog).disabled,true);
    assert.equal(required('[data-field-key="serviceUuid"]',dialog).disabled,true);
    submit(required('form',dialog));assert.equal(calls.some(call=>call.type==='connect'),false);
    click(namedButton('取消',dialog));
    assert.equal(calls.find(call=>call.type==='cancel').payload.source,'ble-discovery-dialog');
    click(required('#connect-button'));
    finish({serviceUuid:'0000eeee-0000-1000-8000-00805f9b34fb',characteristics:[]});await delay(0);
    assert.equal(required('[data-field-key="serviceUuid"]',dialog).value,DEFAULT_K8_BLE_PROFILE.serviceUuid);
    assert.equal(dialog.querySelector('[aria-label="BLE 服务检查结果"]'),null);
    assert.equal(calls.some(call=>call.type==='connect'),false);
    assert.deepEqual(env.errors,[]);
  }finally{ui?.destroy();env.cleanup();}
});

test('discovery choices honor the requested write mode and invalid advanced values become visible',async()=>{
  const env=environment(),calls=[];let ui;
  const onlyWithout='0000ffe2-0000-1000-8000-00805f9b34fb';
  try{
    const {mountWorkbench}=await import('../src/ui/workbench.mjs');
    ui=mountWorkbench({onAction(type,payload){calls.push({type,payload});if(type==='discover-ble')return {serviceUuid:DEFAULT_K8_BLE_PROFILE.serviceUuid,characteristics:[
      {uuid:onlyWithout,properties:{writeWithoutResponse:true}},{uuid:DEFAULT_K8_BLE_PROFILE.notifyUuid,properties:{indicate:true}},
      {uuid:'0000fff1-0000-1000-8000-00805f9b34fb',properties:{read:true}}]};}});
    ui.render({capabilities:androidCapabilities});click(required('#connect-button'));
    const dialog=required('#connection-dialog');required('details.connection-advanced',dialog).open=true;
    click(namedButton('检查 BLE 服务',dialog));await delay(0);
    let tx=required('[data-field-key="writeUuid"]',dialog);
    assert.deepEqual([...tx.options].map(option=>option.value),['']);
    assert.match(required('[aria-label="BLE 服务检查结果"]',dialog).textContent,/可写 1 个 · 通知 \/ 指示 1 个/);
    change('writeMode','withoutResponse',dialog);
    tx=required('[data-field-key="writeUuid"]',dialog);
    assert.deepEqual([...tx.options].map(option=>option.value),['',onlyWithout]);
    click(required('#connection-model-confirm'));
    required('details.connection-advanced',dialog).open=false;
    submit(required('form',dialog));
    assert.equal(calls.some(call=>call.type==='connect'),false);
    assert.equal(required('details.connection-advanced',dialog).open,true,'Validation should reveal the field that needs attention');
    assert.deepEqual(env.errors,[]);
  }finally{ui?.destroy();env.cleanup();}
});

test('only a matching inspection in the current dialog can reuse its selected Bluetooth device',async()=>{
  const env=environment(),calls=[];let ui;
  try{
    const {mountWorkbench}=await import('../src/ui/workbench.mjs');
    ui=mountWorkbench({onAction(type,payload){calls.push({type,payload});if(type==='discover-ble')return {serviceUuid:DEFAULT_K8_BLE_PROFILE.serviceUuid,characteristics:[
      {uuid:DEFAULT_K8_BLE_PROFILE.writeUuid,properties:{write:true,notify:true}},
      ...(DEFAULT_K8_BLE_PROFILE.notifyUuid===DEFAULT_K8_BLE_PROFILE.writeUuid?[]:[{uuid:DEFAULT_K8_BLE_PROFILE.notifyUuid,properties:{notify:true}}])
    ]};}});
    ui.render({capabilities:androidCapabilities});
    const dialog=required('#connection-dialog');
    const connect=()=>{click(required('#connection-model-confirm'));submit(required('form',dialog));return calls.filter(call=>call.type==='connect').at(-1);};
    const inspect=async()=>{required('details.connection-advanced',dialog).open=true;click(namedButton('检查 BLE 服务',dialog));await delay(0);};
    click(required('#connect-button'));await inspect();
    assert.equal(connect().payload.reuseDiscoveredDevice,true);
    click(required('#connect-button'));
    assert.equal(connect().payload.reuseDiscoveredDevice,false,'Reopening a dialog requires an explicit new device choice');
    click(required('#connect-button'));await inspect();
    change('serviceUuid','0000eeee-0000-1000-8000-00805f9b34fb',dialog);
    assert.equal(connect().payload.reuseDiscoveredDevice,false,'Changing the service invalidates the inspected selection');
    click(required('#connect-button'));await inspect();click(namedButton('取消',dialog));
    click(required('#connect-button'));
    assert.equal(connect().payload.reuseDiscoveredDevice,false,'Closing an inspected dialog must not carry its device into a later dialog');
    assert.deepEqual(env.errors,[]);
  }finally{ui?.destroy();env.cleanup();}
});

test('write review loses its permission immediately on disconnect and cannot revive after reconnection',async()=>{
  const env=environment(),calls=[];let ui;
  try{
    const {mountWorkbench}=await import('../src/ui/workbench.mjs');
    ui=mountWorkbench({onAction(type,payload){calls.push({type,payload});}});
    ui.render({workspace:{id:'current-device-read',mode:'device',bytes:64,dirtyBytes:1},
      connection:{state:'connected',writable:true,reason:'本次设备读取已完成'},
      changes:[{address:0,length:1,before:Uint8Array.of(0),after:Uint8Array.of(1)}]});
    ui.openWritePreview({canWrite:true,reason:'只提交已审阅的本次差分。'});
    const dialog=required('#preview-dialog'),review=required('#write-review-confirm'),write=namedButton('确认写入设备',dialog);
    click(review);assert.equal(write.disabled,false);
    ui.setBusy(true,'其他操作进行中');
    assert.equal(review.disabled,true);assert.equal(write.disabled,true);
    ui.setBusy(false);
    assert.equal(review.disabled,false);assert.equal(write.disabled,false,'A temporary busy state alone does not invalidate the device baseline');
    ui.render({connection:{state:'error',writable:false,reason:'蓝牙设备已断开，请重新连接。'}});
    assert.equal(review.disabled,true);assert.equal(review.checked,false);assert.equal(write.disabled,true);
    assert.match(required('[aria-label="本次写入条件"]',dialog).textContent,/蓝牙设备已断开/);
    review.checked=true;review.dispatchEvent(new Event('change',{bubbles:true}));
    assert.equal(write.disabled,true);assert.equal(review.checked,false);
    ui.render({connection:{state:'connected',writable:true,reason:'已建立另一次读取基线'}});
    assert.equal(review.disabled,true);assert.equal(write.disabled,true);
    assert.match(required('[aria-label="本次写入条件"]',dialog).textContent,/本次写入预览已失效/);
    write.click();assert.equal(calls.some(call=>call.type==='write'),false);
    click(namedButton('返回编辑',dialog));
    ui.openWritePreview({canWrite:false,reason:'本计划包含不允许写入的区域。'});
    const denied=required('#write-review-confirm');denied.checked=true;denied.dispatchEvent(new Event('change',{bubbles:true}));
    assert.equal(denied.disabled,true);assert.equal(namedButton('确认写入设备',dialog).disabled,true,'A live connection cannot override the plan restriction');
    assert.match(required('[aria-label="本次写入条件"]',dialog).textContent,/不允许写入的区域/);
    click(namedButton('返回编辑',dialog));
    ui.openWritePreview({canWrite:true,reason:'已重新审阅本次计划。'});
    click(required('#write-review-confirm'));assert.equal(namedButton('确认写入设备',dialog).disabled,false);
    assert.deepEqual(env.errors,[]);
  }finally{ui?.destroy();env.cleanup();}
});

test('CPS CSV export language and encoding are explicit and survive view navigation',async()=>{
  const env=environment(),calls=[];let ui;
  try{
    Object.defineProperty(env.window.navigator,'language',{configurable:true,value:'zh-CN'});
    const {mountWorkbench}=await import('../src/ui/workbench.mjs');ui=mountWorkbench({onAction(type,payload){calls.push({type,payload});}});
    ui.render({workspace:{id:'csv-fixture',mode:'file',name:'CSV fixture',bytes:100,dirtyBytes:0}});ui.navigate('backup');
    assert.equal(required('[aria-label="CPS CSV 语言"]').value,'en');
    assert.equal(required('[aria-label="CPS CSV 编码"]').value,'utf-8');
    click(namedButton('导出 CPS CSV'));
    assert.deepEqual(calls.filter(call=>call.type==='export').at(-1).payload,{format:'cps-csv',language:'en',encoding:'utf-8'});
    const language=required('[aria-label="CPS CSV 语言"]');language.value='zh';language.dispatchEvent(new Event('change',{bubbles:true}));
    const encoding=required('[aria-label="CPS CSV 编码"]');encoding.value='gb2312';encoding.dispatchEvent(new Event('change',{bubbles:true}));
    ui.navigate('channels');ui.navigate('backup');
    assert.equal(required('[aria-label="CPS CSV 语言"]').value,'zh');assert.equal(required('[aria-label="CPS CSV 编码"]').value,'gb2312');
    click(namedButton('导出 CPS CSV'));
    assert.deepEqual(calls.filter(call=>call.type==='export').at(-1).payload,{format:'cps-csv',language:'zh',encoding:'gb2312'});
    assert.deepEqual(env.errors,[]);
  }finally{ui?.destroy();env.cleanup();}
});

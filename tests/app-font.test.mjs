// SPDX-License-Identifier: MIT
// Real app + ProgrammingSession + MockTransport + simulated IndexedDB.
// These synthetic tests do not exercise a physical radio or Android BLE stack.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { IDBFactory } from 'fake-indexeddb';
import { WebBluetoothTransport } from '../src/protocol/transports.mjs';
import { ProgrammingSession } from '../src/protocol/session.mjs';
import { MockTransport } from '../src/protocol/mock-transport.mjs';
import { COMMAND, CHUNK_SIZE, SECTOR_SIZE } from '../src/protocol/frame.mjs';
import { FONT_RESOURCE_RANGE, readFontSnapshot, serializeFontSnapshot, importFontFile } from '../src/core/font-resource.mjs';
import { latestFontRecovery, saveFontRecovery } from '../src/core/recovery.mjs';
import { createDemoWorkspace } from '../src/demo.mjs';

const { JSDOM, VirtualConsole }=createRequire(import.meta.url)('jsdom');
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
let appNumber=0;
function environment(factory=new IDBFactory()){
  const errors=[],downloads=[],urls=new Map(),timers=new Set(),originalTimeout=globalThis.setTimeout;
  const virtualConsole=new VirtualConsole();virtualConsole.on('jsdomError',error=>errors.push(error));
  const dom=new JSDOM(html,{url:'https://example.test/uv-k10pro-web/',pretendToBeVisual:true,virtualConsole}),{window}=dom;
  window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  window.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new window.Event('close'));};
  window.HTMLAnchorElement.prototype.click=function(){downloads.push({name:this.download,blob:urls.get(this.href)});};
  Object.defineProperties(window.navigator,{
    userAgent:{configurable:true,value:'Mozilla/5.0 (Linux; Android 15; Synthetic) AppleWebKit/537.36 Chrome/148.0.0.0 Mobile Safari/537.36'},
    bluetooth:{configurable:true,value:{requestDevice(){throw new Error('Use the explicit synthetic transport override');}}},
  });
  window.addEventListener('error',event=>errors.push(event.error||new Error(event.message)));
  window.addEventListener('unhandledrejection',event=>errors.push(event.reason));
  const unhandled=error=>errors.push(error);process.on('unhandledRejection',unhandled);
  const originals=new Map(),replacements={window,document:window.document,navigator:window.navigator,
    Event:window.Event,CustomEvent:window.CustomEvent,AbortController:window.AbortController,File:window.File,
    Node:window.Node,HTMLElement:window.HTMLElement,isSecureContext:true,indexedDB:factory,
    setTimeout(callback,milliseconds,...args){const timer=originalTimeout(callback,milliseconds,...args);timers.add(timer);return timer;}};
  for(const [key,value]of Object.entries(replacements)){originals.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});}
  const originalCreate=URL.createObjectURL,originalRevoke=URL.revokeObjectURL;
  URL.createObjectURL=blob=>{const url=`blob:font-test-${urls.size}`;urls.set(url,blob);return url;};URL.revokeObjectURL=()=>{};
  return {window,errors,downloads,factory,cleanup(){
    for(const timer of timers)clearTimeout(timer);process.off('unhandledRejection',unhandled);
    URL.createObjectURL=originalCreate;URL.revokeObjectURL=originalRevoke;
    for(const [key,descriptor]of originals){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}window.close();
  }};
}
function required(selector,root=document){const result=root.querySelector(selector);assert.ok(result,`Missing ${selector}`);return result;}
function namedButton(name,root=document){const result=[...root.querySelectorAll('button')].find(button=>button.textContent.trim()===name);assert.ok(result,`Missing button ${name}`);return result;}
async function eventually(predicate,message,timeout=6000){const until=Date.now()+timeout;while(Date.now()<until){if(predicate())return;await delay(5);}assert.ok(predicate(),`${message}; ${document.querySelector('#toast-stack')?.textContent}`);}
async function press(button){assert.equal(button.disabled,false,`Disabled ${button.textContent}`);button.click();await delay(0);}
function change(field,value){if(field.type==='checkbox')field.checked=value;else field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));}
function submit(form){form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));}
const idle=()=>required('#cancel-button').disabled;
async function startApp(){await import(`../src/app.mjs?font-integration-${++appNumber}`);await delay(0);}
async function fonts(){await press(required('.nav-item[data-view="fonts"]'));}
function syntheticFont(length=257){return Uint8Array.from({length},(_,index)=>(index*13+17)%251);}
function memory(){const data=createDemoWorkspace().data;data.fill(0xa5,FONT_RESOURCE_RANGE.address,FONT_RESOURCE_RANGE.address+FONT_RESOURCE_RANGE.length);return data;}
function transportsFor(source,{onRequest}={}){
  const original=WebBluetoothTransport.request,transports=[];
  WebBluetoothTransport.request=async()=>{
    const transport=new MockTransport({memory:transports.at(-1)?.memory??source,fragments:[512],onRequest});transports.push(transport);return transport;
  };
  return {transports,async cleanup(){WebBluetoothTransport.request=original;for(const transport of transports)await transport.close();await delay(0);}};
}
async function connect(){
  await press(required('#connect-button'));const dialog=required('#connection-dialog');
  assert.equal(required('[data-transport="ble"]',dialog).getAttribute('aria-pressed'),'true');
  change(required('#connection-model-confirm',dialog),true);submit(required('form',dialog));
  await eventually(()=>required('#connection-state').textContent==='已连接'&&idle(),'Synthetic connection did not complete');
}
async function selectFont(env,contents,name='synthetic.ZK',{valid=true}={}){
  const data=typeof contents==='string'?new TextEncoder().encode(contents):contents;
  const file=new env.window.File([data],name,{type:'application/octet-stream'});
  // JSDOM lacks Blob.arrayBuffer; the real browser File contract returns the
  // same immutable test bytes without replacing any controller or parser.
  Object.defineProperty(file,'arrayBuffer',{value:async()=>data.slice().buffer});
  const input=required('[aria-label="选择字库文件"]');Object.defineProperty(input,'files',{configurable:true,value:[file]});
  input.dispatchEvent(new Event('change',{bubbles:true}));
  await eventually(()=>idle()&&(valid?required('[aria-labelledby="font-image-title"]').textContent.includes(name):document.querySelector('[aria-label="字库操作结果"][role="alert"]')),'Font import did not finish');
  return file;
}
async function preview(){await press(namedButton('预览字库写入'));await eventually(()=>idle()&&document.querySelector('#font-write-confirm')&&!required('#font-write-confirm').disabled,'Font preview did not become writable');}
async function writeFont(){change(required('#font-write-confirm'),true);await press(namedButton('确认写入字库'));await eventually(()=>idle()&&document.querySelector('[aria-label="字库操作结果"]')?.textContent.includes('已通过完整扇区读回核对'),'Font write did not verify');}
const resourceReads=transport=>transport.requests.filter(request=>request.command===COMMAND.READ&&request.address>=FONT_RESOURCE_RANGE.address);

test('real app: local ZK import, aligned backup, durable recovery, verified write and explicit restoration',async()=>{
  const env=environment(),source=memory(),before=source.slice(FONT_RESOURCE_RANGE.address,FONT_RESOURCE_RANGE.address+SECTOR_SIZE);
  let recoveryPresentAtFirstWrite=false,firstWriteSeen=false;
  const transportState=transportsFor(source,{onRequest:async request=>{
    if(request.command===COMMAND.WRITE&&!firstWriteSeen){firstWriteSeen=true;recoveryPresentAtFirstWrite=Boolean((await latestFontRecovery())?.snapshot);}
  }});
  try{
    await startApp();await fonts();const input=syntheticFont();await selectFont(env,input);
    assert.equal(namedButton('预览字库写入').disabled,true,'Local import must work before a device is connected');
    assert.equal(transportState.transports.length,0);assert.equal(required('#summary-name').textContent,'尚未载入');
    assert.match(required('[aria-labelledby="font-image-title"]').textContent,/没有已核验的型号头/);
    await connect();const transport=transportState.transports[0];
    assert.deepEqual(transport.requests.map(request=>request.command),[COMMAND.HELLO]);
    await preview();
    assert.equal(resourceReads(transport).reduce((sum,request)=>sum+request.count,0),SECTOR_SIZE);
    assert.equal(transport.requests.some(request=>request.command===COMMAND.WRITE),false,'Preview must remain read-only');
    await press(namedButton('导出字库备份'));
    await eventually(()=>env.downloads.length===1,'Backup download missing');
    const exportedBackup=JSON.parse(await env.downloads[0].blob.text());
    assert.ok(env.downloads[0].name.endsWith('.k10font'));
    assert.equal(exportedBackup.kind,'resource-backup');assert.equal(exportedBackup.segments[0].length,SECTOR_SIZE);
    assert.deepEqual(new Uint8Array(Buffer.from(exportedBackup.segments[0].data,'base64')),before);
    await writeFont();
    assert.equal(recoveryPresentAtFirstWrite,true,'The IndexedDB transaction must complete before the first device WRITE');
    const writes=transport.requests.filter(request=>request.command===COMMAND.WRITE);
    assert.equal(writes.length,SECTOR_SIZE/CHUNK_SIZE);
    assert.deepEqual(writes.map(request=>request.address),Array.from({length:SECTOR_SIZE/CHUNK_SIZE},(_,index)=>FONT_RESOURCE_RANGE.address+index*CHUNK_SIZE));
    assert.deepEqual(transport.memory.slice(FONT_RESOURCE_RANGE.address,FONT_RESOURCE_RANGE.address+input.length),input);
    const paddedLength=Math.ceil(input.length/CHUNK_SIZE)*CHUNK_SIZE;
    assert.ok(transport.memory.slice(FONT_RESOURCE_RANGE.address+input.length,FONT_RESOURCE_RANGE.address+paddedLength).every(value=>value===0));
    assert.deepEqual(transport.memory.slice(FONT_RESOURCE_RANGE.address+paddedLength,FONT_RESOURCE_RANGE.address+SECTOR_SIZE),before.slice(paddedLength),'Bytes beyond the CPS final block must survive sector reconstruction');
    assert.equal(transport.requests.some(request=>request.command===COMMAND.REBOOT),false);
    assert.equal(document.querySelector('#font-write-confirm'),null,'The submitted preview is consumed');
    assert.match(required('[aria-labelledby="font-backup-title"]').textContent,/此前读取的备份/);
    await press(namedButton('导出字库恢复包'));await eventually(()=>env.downloads.length===2,'Recovery download missing');
    const recoveryText=await env.downloads[1].blob.text(),recovery=JSON.parse(recoveryText);
    assert.equal(recovery.kind,'font-before-write');assert.equal((await latestFontRecovery()).snapshot,recoveryText);
    assert.deepEqual(new Uint8Array(Buffer.from(recovery.segments[0].data,'base64')),before);
    await selectFont(env,recoveryText,'restore.k10font');await preview();await writeFont();
    assert.deepEqual(transport.memory.slice(FONT_RESOURCE_RANGE.address,FONT_RESOURCE_RANGE.address+SECTOR_SIZE),before,'Restoring a recovery package must use the normal reviewed write path');
    await press(required('.nav-item[data-view="channels"]'));
    assert.equal(required('#summary-name').textContent,'尚未载入','Font operations must not create a configuration workspace');
    assert.deepEqual(env.errors.map(String),[]);
  }finally{await transportState.cleanup();env.cleanup();}
});

test('real app: recovery persistence failure sends zero WRITE and preserves local channel edits and an exportable memory recovery',async()=>{
  const env=environment(),transportState=transportsFor(memory());
  try{
    await startApp();await press(namedButton('载入演示工作区'));
    await press(required('#view-host tbody tr .cell-actions button'));change(required('[data-field-key="name"]',required('#editor-dialog')),'FONTKEEP');
    submit(required('#editor-dialog form'));await eventually(()=>!required('#editor-dialog').open,'Channel edit did not save');
    const dirtyBefore=required('#summary-changes').textContent;
    await fonts();await selectFont(env,syntheticFont());await connect();await preview();
    const transport=transportState.transports[0],before=transport.memory.slice();
    // Startup storage loading has completed. Fail the storage API used by
    // the write callback, after a valid plan has already been reviewed.
    globalThis.indexedDB=undefined;
    change(required('#font-write-confirm'),true);const staleWrite=namedButton('确认写入字库');await press(staleWrite);
    await eventually(()=>idle()&&document.querySelector('[aria-label="字库操作结果"][role="alert"]'),'Storage error was not shown');
    assert.match(required('[aria-label="字库操作结果"]').textContent,/无法保存写前恢复快照/);
    assert.match(required('[aria-label="字库操作结果"]').textContent,/仅在本页面内存/);
    assert.equal(required('#connection-state').textContent,'已连接','A prewrite storage failure must not falsely claim the link closed');
    assert.equal(transport.requests.some(request=>request.command===COMMAND.WRITE),false);assert.deepEqual(transport.memory,before);
    staleWrite.click();await delay(0);assert.equal(transport.requests.some(request=>request.command===COMMAND.WRITE),false);
    await press(namedButton('导出字库恢复包'));await eventually(()=>env.downloads.length===1,'Memory recovery export missing');
    const recoveryText=await env.downloads[0].blob.text();assert.equal(JSON.parse(recoveryText).kind,'font-before-write');
    assert.equal((await importFontFile(new TextEncoder().encode(recoveryText),'memory-recovery.k10font')).valid,true);
    globalThis.indexedDB=env.factory;assert.equal(await latestFontRecovery(),null,'The failed transaction must not be reported as durable');
    const readsBefore=resourceReads(transport).length;await preview();
    assert.ok(resourceReads(transport).length>=readsBefore+SECTOR_SIZE/CHUNK_SIZE,'A failed attempt invalidates its old read baseline');
    await press(required('.nav-item[data-view="channels"]'));
    assert.match(required('#view-host tbody tr').textContent,/FONTKEEP/);assert.equal(required('#summary-changes').textContent,dirtyBefore);
    assert.deepEqual(env.errors.map(String),[]);
  }finally{globalThis.indexedDB=env.factory;await transportState.cleanup();env.cleanup();}
});

for(const outcome of ['cancel','readback'])test(`real app: ${outcome} failure after resource modification preserves recovery and reports partial device changes`,async()=>{
  const env=environment(),source=memory(),before=source.slice(FONT_RESOURCE_RANGE.address,FONT_RESOURCE_RANGE.address+SECTOR_SIZE);
  let writeCount=0,interrupted=false;
  const transportState=transportsFor(source,{onRequest(request,transport){
    if(request.command===COMMAND.WRITE){
      writeCount++;
      if(outcome==='cancel'&&writeCount===2){interrupted=true;required('#cancel-button').click();}
    }
    if(outcome==='readback'&&writeCount===1&&!interrupted&&request.command===COMMAND.READ&&request.address===FONT_RESOURCE_RANGE.address){
      interrupted=true;transport.memory[FONT_RESOURCE_RANGE.address]^=0x80;
    }
  }});
  try{
    await startApp();await fonts();await selectFont(env,syntheticFont());await connect();await preview();
    change(required('#font-write-confirm'),true);await press(namedButton('确认写入字库'));
    await eventually(()=>idle()&&document.querySelector('[aria-label="字库操作结果"]')?.textContent.includes('设备可能已有部分资源改变'),'A partial write must have an explicit recovery result');
    const transport=transportState.transports[0],result=required('[aria-label="字库操作结果"]');
    assert.equal(interrupted,true);assert.ok(writeCount>0);
    assert.notDeepEqual(transport.memory.slice(FONT_RESOURCE_RANGE.address,FONT_RESOURCE_RANGE.address+SECTOR_SIZE),before);
    assert.match(result.textContent,/请导出恢复包，重新连接读取后核对或恢复/);
    assert.match(result.textContent,outcome==='cancel'?/字库操作已取消/:/读回数据不一致/);
    assert.equal(result.getAttribute('role'),outcome==='cancel'?'status':'alert');
    assert.equal(required('#connection-state').textContent==='已连接',false);
    assert.equal(document.querySelector('#font-write-confirm'),null);assert.equal(namedButton('预览字库写入').disabled,true);
    const durable=await latestFontRecovery();assert.ok(durable?.snapshot);
    await press(namedButton('导出字库恢复包'));await eventually(()=>env.downloads.length===1,'Partial-write recovery did not export');
    assert.equal(await env.downloads[0].blob.text(),durable.snapshot);
    assert.equal(transport.requests.some(request=>request.command===COMMAND.REBOOT),false);
    const requestCount=transport.requests.length;await delay(20);assert.equal(transport.requests.length,requestCount,'A failed operation must not retry automatically');
    assert.deepEqual(env.errors.map(String),[]);
  }finally{await transportState.cleanup();env.cleanup();}
});

test('real app: idle disconnect and reconnection revoke font plans while backups remain exportable offline',async()=>{
  const env=environment(),transportState=transportsFor(memory());
  try{
    await startApp();await fonts();await selectFont(env,syntheticFont());await connect();await preview();
    change(required('#font-write-confirm'),true);const staleWrite=namedButton('确认写入字库');
    const first=transportState.transports[0];await first.close();
    await eventually(()=>required('#connection-state').textContent!=='已连接','Idle link loss did not reach font controls');
    assert.equal(namedButton('预览字库写入').disabled,true);assert.equal(document.querySelector('#font-write-confirm'),null);
    assert.equal(namedButton('导出字库备份').disabled,false);staleWrite.click();await delay(0);
    assert.equal(first.requests.some(request=>request.command===COMMAND.WRITE),false);
    await press(namedButton('导出字库备份'));await eventually(()=>env.downloads.length===1,'Offline backup export missing');
    await connect();const second=transportState.transports[1];
    assert.deepEqual(second.requests.map(request=>request.command),[COMMAND.HELLO]);
    staleWrite.click();await delay(0);assert.equal(second.requests.some(request=>request.command===COMMAND.WRITE),false);
    await preview();assert.equal(resourceReads(second).reduce((sum,request)=>sum+request.count,0),SECTOR_SIZE);
    await selectFont(env,syntheticFont(),'wrong-firmware.bin',{valid:false});
    assert.match(required('[aria-label="字库操作结果"]').textContent,/不接受 MCU \.bin/);
    assert.equal(namedButton('预览字库写入').disabled,true);assert.equal(document.querySelector('#font-write-confirm'),null);
    assert.equal(namedButton('导出字库备份').disabled,false,'Rejected input must not discard a previously read backup');
    assert.equal(second.requests.some(request=>request.command===COMMAND.WRITE),false);
    assert.deepEqual(env.errors.map(String),[]);
  }finally{await transportState.cleanup();env.cleanup();}
});

test('real app: full resource backup works without an imported file and stops at the verified resource boundary',async()=>{
  const env=environment(),transportState=transportsFor(memory());
  try{
    await startApp();await fonts();await connect();
    assert.equal(namedButton('备份待写文件范围').disabled,true);
    await press(namedButton('备份完整资源区'));
    await eventually(()=>idle()&&document.querySelector('[aria-label="字库操作结果"]')?.textContent.includes('完整可访问资源区'), 'Full resource backup did not complete',20000);
    const transport=transportState.transports[0],reads=resourceReads(transport);
    assert.equal(reads.reduce((sum,request)=>sum+request.count,0),FONT_RESOURCE_RANGE.length);
    assert.equal(reads[0].address,FONT_RESOURCE_RANGE.address);
    assert.equal(reads.at(-1).address+reads.at(-1).count,FONT_RESOURCE_RANGE.address+FONT_RESOURCE_RANGE.length);
    assert.equal(transport.requests.some(request=>request.command===COMMAND.WRITE),false);
    assert.equal(namedButton('导出字库备份').disabled,false);assert.equal(namedButton('预览字库写入').disabled,true);
    assert.match(required('[aria-labelledby="font-backup-title"]').textContent,/本次连接读取/);
    assert.deepEqual(env.errors.map(String),[]);
  }finally{await transportState.cleanup();env.cleanup();}
});

test('real app: startup offers the previous durable font recovery for offline export without device access',async()=>{
  const env=environment();let session;
  try{
    const transport=new MockTransport({memory:memory(),fragments:[512]});
    session=new ProgrammingSession(transport,{selectedModel:'UV-K10 Pro'});await session.connect();
    const snapshot=await readFontSnapshot(session,{length:SECTOR_SIZE}),serialized=await serializeFontSnapshot(snapshot);
    await saveFontRecovery(serialized);await session.close();session=null;
    await startApp();await fonts();
    await eventually(()=>!namedButton('导出字库恢复包').disabled,'Previous recovery was not loaded on startup');
    assert.equal(required('#connection-state').textContent,'未连接');assert.equal(namedButton('备份完整资源区').disabled,true);
    await press(namedButton('导出字库恢复包'));await eventually(()=>env.downloads.length===1,'Previous recovery did not export');
    assert.equal(await env.downloads[0].blob.text(),serialized);
    await selectFont(env,serialized,'previous-recovery.k10font');assert.equal(namedButton('预览字库写入').disabled,true);
    assert.deepEqual(env.errors.map(String),[]);
  }finally{await session?.close();env.cleanup();}
});

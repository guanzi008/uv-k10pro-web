// SPDX-License-Identifier: MIT
// DOM behavior only. Fixture addresses, bytes and hashes do not describe a
// device image and are never sent to a transport by these tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { mountWorkbench } from '../src/ui/workbench.mjs';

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
function namedButton(label,root=document){const result=[...root.querySelectorAll('button')].find(button=>button.textContent.trim()===label);assert.ok(result,`Missing ${label}`);return result;}
function click(control){assert.equal(control.disabled,false);control.click();}
function chooseFile(window,file){const input=required('[aria-label="选择字库文件"]');Object.defineProperty(input,'files',{configurable:true,value:[file]});input.dispatchEvent(new window.Event('change',{bubbles:true}));return input;}
function readyModel(overrides={}){
  return {connection:{state:'connected',writable:false,passwordRequired:false},font:{canRead:true,canWrite:true,reason:'已核对本次目标设备',fileAccept:'.zk,.ZK,.k10font',ranges:[{label:'测试字库区域',address:0x123000,length:4096}],fullBackupRange:{label:'完整测试资源区',address:0x123000,length:8192},
    backup:null,image:{id:'image-a',name:'测试字库.ZK',bytes:2048,sha256:'test-image-hash',format:'test-format',valid:true,warnings:[]},preview:null,result:null,...overrides}};
}
function plan(id='preview-a',overrides={}){return {id,imageId:'image-a',changedBytes:13,writeBytes:4096,sectorCount:1,canWrite:true,reason:'本次计划已准备',ranges:[{label:'本次测试范围',address:0x123000,length:4096}],...overrides};}
function setup(onAction=()=>{}){const env=environment(),ui=mountWorkbench({onAction});ui.navigate('fonts');return {env,ui,cleanup(){ui.destroy();env.cleanup();}};}

test('font tools are available without a channel workspace and keep local import separate from configuration tools',()=>{
  const {env,ui,cleanup}=setup();
  try{
    assert.equal(required('.nav-item[data-view="fonts"]').getAttribute('aria-current'),'page');
    assert.equal(required('#page-title').textContent,'字库备份与写入');
    for(const id of ['workspace-summary','import-button','read-button','write-button'])assert.equal(required(`#${id}`).hidden,true);
    assert.equal(namedButton('备份完整资源区').disabled,true);
    assert.equal(namedButton('备份待写文件范围').disabled,true);
    assert.equal(namedButton('预览字库写入').disabled,true);
    assert.equal(namedButton('导入字库文件').disabled,false);
    assert.equal(required('[aria-label="选择字库文件"]').accept,'','The controller supplies supported file formats');
    assert.match(required('#view-host').textContent,/无需先载入信道表/);
    assert.match(required('#view-host').textContent,/官方 \.ZK 字库或字库备份包/);
    assert.match(required('#view-host').textContent,/不上传，也不会自动写入/);
    assert.match(required('#view-host').textContent,/预览会先读取文件涉及的完整扇区/);
    assert.match(required('#view-host').textContent,/完整资源区含字库和显示资源，不等同于官方 \.ZK 文件/);
    assert.match(required('#view-host').textContent,/BLE 大范围读取可能耗时较长/);
    assert.match(required('#view-host').textContent,/\.k10font 备份包包含地址范围与 SHA-256/);
    assert.equal(document.querySelector('.font-ranges'),null,'Do not invent an address or length when the controller has none');
    assert.doesNotMatch(required('#view-host').textContent,/\b(?:null|undefined)\b/,'Optional ranges must not render raw placeholder text');
    ui.render({workspace:{mode:'demo',id:'demo',bytes:100}});
    assert.equal(document.querySelector('.demo-banner'),null,'A channel demonstration must not imply a demonstration font image');
    ui.navigate('channels');
    for(const id of ['workspace-summary','import-button','read-button','write-button'])assert.equal(required(`#${id}`).hidden,false);
    assert.ok(document.querySelector('.demo-banner'));
    assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('font file selection passes only a local File and immediately revokes an existing write review',()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}));
  try{
    ui.render(readyModel({preview:plan()}));
    assert.doesNotMatch(required('#view-host').textContent,/\b(?:null|undefined)\b/,'Authorized controls must not render an absent connection hint');
    assert.equal(required('[aria-label="选择字库文件"]').accept,'.zk,.ZK,.k10font');
    click(required('#font-write-confirm'));
    const staleWrite=namedButton('确认写入字库');assert.equal(staleWrite.disabled,false);
    const file=new env.window.File([Uint8Array.of(1,2,3)],'local-fixture.ZK',{type:'application/octet-stream'});
    chooseFile(env.window,file);
    const imports=calls.filter(call=>call.type==='import-font');
    assert.equal(imports.length,1);assert.equal(imports[0].payload.file,file);
    assert.deepEqual(Object.keys(imports[0].payload),['file']);
    assert.equal(required('#font-write-confirm').checked,false);
    assert.equal(required('#font-write-confirm').disabled,true);
    staleWrite.click();
    assert.equal(calls.some(call=>call.type==='write-font'||call.type==='preview-font-write'||call.type==='import'),false);
    ui.render({font:{fileAccept:'.test-font-package'}});
    assert.equal(required('[aria-label="选择字库文件"]').accept,'.test-font-package','The UI must not retain a hardcoded suffix filter');
    assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('font permissions are independent of the ordinary configuration baseline and still require authentication',()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}));
  try{
    ui.render(readyModel({image:null}));
    assert.equal(namedButton('备份完整资源区').disabled,false,'Full resource backup does not require a source font file');
    assert.equal(namedButton('备份待写文件范围').disabled,true);
    ui.render(readyModel());
    assert.equal(namedButton('备份完整资源区').disabled,false,'A normal device workspace is not a prerequisite for font backup');
    assert.equal(namedButton('备份待写文件范围').disabled,false);
    assert.equal(namedButton('预览字库写入').disabled,false,'connection.writable is the ordinary configuration gate');
    click(namedButton('备份完整资源区'));click(namedButton('备份待写文件范围'));click(namedButton('预览字库写入'));
    assert.deepEqual(calls.filter(call=>call.type!=='navigate').map(call=>call.type),['read-font','read-font','preview-font-write']);
    assert.deepEqual(calls.filter(call=>call.type==='read-font').map(call=>call.payload),[{scope:'full'},{scope:'file'}]);
    assert.match(required('#view-host').textContent,/完整测试资源区/);assert.match(required('#view-host').textContent,/8 KiB/);
    ui.render({font:{canRead:true,canWrite:false,reason:'当前设备只允许字库读取'}});
    assert.equal(namedButton('备份完整资源区').disabled,false);assert.equal(namedButton('预览字库写入').disabled,true);
    ui.render({connection:{passwordRequired:true},font:{canRead:true,canWrite:true}});
    assert.equal(namedButton('备份完整资源区').disabled,true);assert.equal(namedButton('备份待写文件范围').disabled,true);assert.equal(namedButton('预览字库写入').disabled,true);
    assert.equal(namedButton('更换字库文件').disabled,false,'Local file validation stays available before device authentication');
    assert.match(required('#view-host').textContent,/随后读取本次设备字库/);
    assert.equal(required('#authenticate-button').hidden,false);
    assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('backup and recovery exports survive disconnection and render model metadata as text',()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}));
  try{
    const unsafe='<img src=x onerror="throw 1">';
    ui.render({font:{fileAccept:'.zk',ranges:[{label:'已确认测试区域',address:0x123456,length:3072}],
      backup:{id:'backup-a',name:unsafe,bytes:3072,time:'test-time',sha256:'<svg onload=throw(1)>',currentSession:false},
      image:{id:'unsafe-file',name:unsafe,bytes:3,sha256:'<script>throw 1</script>',valid:false,format:'<b>test-format</b>',warnings:[unsafe]},
      result:{status:'error',message:'写入未完成；请先重新读取核对',recoveryAvailable:true}}});
    assert.equal(namedButton('备份完整资源区').disabled,true);assert.equal(namedButton('备份待写文件范围').disabled,true);
    click(namedButton('导出字库备份'));click(namedButton('导出字库恢复包'));
    assert.deepEqual(calls.filter(call=>call.type!=='navigate').map(call=>call.type),['export-font-backup','export-font-recovery']);
    const host=required('#view-host');
    assert.match(host.textContent,/此前读取的备份/);assert.match(host.textContent,/此备份仍可导出/);
    assert.match(host.textContent,/0x123456/);assert.match(host.textContent,/3 KiB/);
    assert.ok(host.textContent.includes(unsafe));assert.equal(host.querySelector('img,script,svg[onload],b'),null);
    assert.equal(required('[aria-label="字库操作结果"]').getAttribute('role'),'alert');
    assert.match(host.textContent,/不会自动回滚设备/);
    for(const status of ['success','cancelled','warning']){
      ui.render({font:{result:{status,message:`结果 ${status}`,recoveryAvailable:true}}});
      assert.equal(required('[aria-label="字库操作结果"]').getAttribute('role'),'status');
      assert.equal(namedButton('导出字库恢复包').disabled,false);
    }
    ui.render({font:{backup:null,result:null}});
    assert.equal(namedButton('导出字库备份').disabled,true);assert.equal(namedButton('导出字库恢复包').disabled,true);
    assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('a prepared font plan requires explicit confirmation and submits its exact preview ID once',async()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}));
  try{
    ui.render(readyModel());click(namedButton('预览字库写入'));
    assert.equal(calls.filter(call=>call.type==='preview-font-write').length,1);
    assert.equal(calls.some(call=>call.type==='write-font'),false);
    ui.render({font:{preview:plan()}});
    assert.match(required('[aria-label="字库写入摘要"]').textContent,/13 B/);
    assert.match(required('[aria-label="字库写入摘要"]').textContent,/4 KiB/);
    assert.match(required('label[for="font-write-confirm"]').textContent,/已核对文件来源、当前电台为 UV-K10 Pro/);
    assert.equal(namedButton('确认写入字库').disabled,true);
    click(required('#font-write-confirm'));click(namedButton('确认写入字库'));await delay(0);
    assert.deepEqual(calls.find(call=>call.type==='write-font').payload,{previewId:'preview-a',confirmed:true});
    assert.equal(required('#font-write-confirm').checked,false);assert.equal(required('#font-write-confirm').disabled,true);
    assert.equal(namedButton('确认写入字库').disabled,true,'A submitted plan needs a fresh preview before another attempt');
    assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

for(const [label,update]of [
  ['disconnect',{connection:{state:'error',reason:'设备已断开'}}],
  ['device write permission loss',{font:{canWrite:false}}],
  ['plan write permission loss',{font:{preview:plan('preview-a',{canWrite:false,reason:'本次计划不可写'})}}],
  ['invalid imported image',{font:{image:{...readyModel().font.image,valid:false}}}],
  ['changed imported image',{font:{image:{...readyModel().font.image,id:'image-b'}}}],
  ['replaced preview',{font:{preview:plan('preview-b')}}],
])test(`font confirmation cannot revive after ${label}`,()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}));
  try{
    ui.render(readyModel({preview:plan()}));click(required('#font-write-confirm'));
    const staleConfirm=required('#font-write-confirm'),staleWrite=namedButton('确认写入字库');
    ui.render(update);staleWrite.click();
    ui.render(readyModel({preview:plan()}));
    assert.equal(required('#font-write-confirm').disabled,true);assert.equal(required('#font-write-confirm').checked,false);
    assert.equal(namedButton('确认写入字库').disabled,true);
    assert.match(required('[aria-label="字库写入条件"]').textContent,/本次字库预览已失效/);
    staleConfirm.checked=true;staleConfirm.dispatchEvent(new env.window.Event('change',{bubbles:true}));staleWrite.click();
    assert.equal(staleConfirm.checked,false);assert.equal(calls.some(call=>call.type==='write-font'),false);
    ui.render({font:{preview:plan('preview-fresh')}});
    assert.equal(required('#font-write-confirm').disabled,false);assert.equal(required('#font-write-confirm').checked,false);
    click(required('#font-write-confirm'));assert.equal(namedButton('确认写入字库').disabled,false);
    assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('invalid, mismatched and unchanged font plans remain non-writable even on a valid connection',()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}));
  try{
    for(const preview of [plan('denied',{canWrite:false,reason:'目标区域不允许写入'}),plan('mismatch',{imageId:'another-image'}),plan('same',{changedBytes:0,writeBytes:0,sectorCount:0,reason:'文件与设备一致'})]){
      ui.render(readyModel({preview}));
      const confirm=required('#font-write-confirm');assert.equal(confirm.disabled,true);
      confirm.checked=true;confirm.dispatchEvent(new env.window.Event('change',{bubbles:true}));
      assert.equal(confirm.checked,false);assert.equal(namedButton('确认写入字库').disabled,true);namedButton('确认写入字库').click();
    }
    assert.equal(calls.some(call=>call.type==='write-font'),false);
    assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('a temporary busy state preserves the same review and shares device progress and cancellation',()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}));
  try{
    ui.render(readyModel({preview:plan()}));click(required('#font-write-confirm'));
    ui.setBusy(true,'正在读取设备字库');
    ui.render({connection:{progress:{label:'字库读取',value:7,total:20}}});
    assert.equal(required('#task-progress').hidden,false);assert.equal(required('#task-progress-label').textContent,'字库读取');
    assert.equal(required('#task-progress-bar').value,7);assert.equal(required('#task-progress-bar').max,20);
    for(const label of ['备份完整资源区','备份待写文件范围','更换字库文件','预览字库写入','确认写入字库'])assert.equal(namedButton(label).disabled,true);
    assert.equal(required('#font-write-confirm').checked,true);assert.equal(required('#font-write-confirm').disabled,true);
    click(required('#cancel-button'));assert.equal(calls.filter(call=>call.type==='cancel').length,1);
    ui.render({connection:{progress:null}});ui.setBusy(false);
    assert.equal(required('#task-progress').hidden,true);assert.equal(required('#cancel-button').disabled,true);
    assert.equal(required('#font-write-confirm').checked,true);assert.equal(required('#font-write-confirm').disabled,false);
    assert.equal(namedButton('确认写入字库').disabled,false,'Busy alone does not change the reviewed device/file plan');
    assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('pending font writes block duplicate and detached-button submissions even before the controller sets busy',async()=>{
  const calls=[];let finish;
  const {env,ui,cleanup}=setup((type,payload)=>{calls.push({type,payload});if(type==='write-font')return new Promise(resolve=>{finish=resolve;});});
  try{
    ui.render(readyModel({preview:plan()}));click(required('#font-write-confirm'));
    const staleWrite=namedButton('确认写入字库');click(staleWrite);staleWrite.click();
    assert.equal(calls.filter(call=>call.type==='write-font').length,1);
    assert.equal(namedButton('确认写入字库').disabled,true);assert.equal(namedButton('更换字库文件').disabled,true);
    assert.match(required('[aria-label="字库写入条件"]').textContent,/正在提交本次字库写入/);
    finish(false);await delay(0);
    assert.equal(required('#font-write-confirm').disabled,true);assert.equal(namedButton('确认写入字库').disabled,true);
    staleWrite.click();assert.equal(calls.filter(call=>call.type==='write-font').length,1);
    assert.equal(namedButton('预览字库写入').disabled,false,'A failed attempt can be prepared again as a new plan');
    assert.deepEqual(env.errors,[]);
  }finally{if(finish)finish(false);await delay(0);cleanup();}
});

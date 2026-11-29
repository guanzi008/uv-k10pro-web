// SPDX-License-Identifier: MIT
// DOM interactions with synthetic descriptors. No transport or device writes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { mountWorkbench } from '../src/ui/workbench.mjs';

const { JSDOM, VirtualConsole }=createRequire(import.meta.url)('jsdom');
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
function environment(){
  const errors=[],timers=new Set(),originalTimeout=globalThis.setTimeout,virtualConsole=new VirtualConsole();
  virtualConsole.on('jsdomError',error=>errors.push(error));
  const dom=new JSDOM(html,{url:'https://example.test/',pretendToBeVisual:true,virtualConsole}),{window}=dom;
  window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  window.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new window.Event('close'));};
  window.addEventListener('error',event=>errors.push(event.error||new Error(event.message)));
  const originals=new Map(),values={window,document:window.document,navigator:window.navigator,Node:window.Node,Event:window.Event,
    HTMLElement:window.HTMLElement,AbortController:window.AbortController,isSecureContext:true,
    setTimeout(callback,milliseconds,...args){const timer=originalTimeout(callback,milliseconds,...args);timers.add(timer);return timer;}};
  for(const [key,value]of Object.entries(values)){originals.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});}
  return {window,errors,cleanup(){for(const timer of timers)clearTimeout(timer);for(const [key,descriptor]of originals){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}window.close();}};
}
const field=(key,value,extra={})=>({key,label:key,type:'text',value:String(value),display:String(value),...extra});
function rows(count=3,{onlyName=false}={}){
  return Array.from({length:count},(_,position)=>{
    const index=100+position*3,name=`R${String(position).padStart(2,'0')}`,rxMHz=`400.${String(position).padStart(6,'0')}`;
    return {index,number:position+1,name,rxMHz,txMHz:rxMHz,mode:'FM',power:'高',bandwidth:'宽',active:true,
      editTarget:{kind:'channel',index},editFields:[field('name',name,{label:'名称',maxLength:10}),
        ...(!onlyName?[field('rxMHz',rxMHz,{label:'接收频率',inputMode:'decimal'}),field('txMHz',rxMHz,{label:'发射频率'}),
          field('mode','0',{label:'模式',type:'select',display:'FM',options:[{value:'0',label:'FM'},{value:'1',label:'AM'},{value:'77',label:'保留原值 77'}]}),
          field('rxTone','',{label:'接收亚音',type:'tone',value:{kind:'1',value:'88.5'},display:'CTCSS 88.5'}),
          field('txTone','',{label:'发射亚音',type:'tone',value:{kind:'0',value:'0'},display:'关闭'}),field('squelch','3',{label:'静噪'})]:[])]};
  });
}
function required(selector,root=document){const element=root.querySelector(selector);assert.ok(element,`Missing ${selector}`);return element;}
function namedButton(name,root=document){const element=[...root.querySelectorAll('button')].find(button=>button.textContent.trim()===name);assert.ok(element,`Missing ${name}`);return element;}
function click(element){assert.equal(element.disabled,false);element.click();}
function input(value,element=required('[data-inline-value]')){element.value=value;element.dispatchEvent(new Event('input',{bubbles:true}));return element;}
function change(value,element){element.value=value;element.dispatchEvent(new Event('change',{bubbles:true}));return element;}
function key(window,name,element=document.activeElement,extra={}){const event=new window.KeyboardEvent('keydown',{key:name,bubbles:true,cancelable:true,...extra});element.dispatchEvent(event);return event;}
function cell(index,key,extra={}){
  const result=[...document.querySelectorAll('button[data-edit-key]')].find(button=>{
    const target=JSON.parse(button.dataset.recordTarget);return button.dataset.editKey===key&&target.index===index&&Object.entries(extra).every(([key,value])=>target[key]===value);
  });assert.ok(result,`Missing cell ${index}/${key}`);return result;
}
function setup(onAction=()=>{},data=rows()){
  const env=environment(),ui=mountWorkbench({onAction});
  ui.render({workspace:{id:'inline-fixture',revision:0,mode:'file',bytes:4096},channels:data});
  return {env,ui,cleanup(){ui.destroy();env.cleanup();}};
}

test('inline text editing preserves input and focus through logs, sends the exact local revision, and cancels explicitly',async()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}));
  try{
    click(cell(103,'name'));const editor=input('LOCAL');editor.focus();editor.setSelectionRange(1,3);
    ui.render({logs:[{level:'info',message:'background log'}]});
    assert.equal(required('[data-inline-value]'),editor,'A log update should not recreate the active input');
    assert.equal(editor.value,'LOCAL');assert.equal(document.activeElement,editor);assert.equal(editor.selectionStart,1);
    ui.render({connection:{state:'disconnected',reason:'Offline editing remains available'}});
    assert.equal(required('[data-inline-value]').value,'LOCAL');assert.equal(document.activeElement,required('[data-inline-value]'));
    key(env.window,'Enter',required('[data-inline-value]'),{isComposing:true});assert.equal(calls.length,0,'IME composition must not commit a cell');
    key(env.window,'Enter',required('[data-inline-value]'));await delay(0);
    assert.deepEqual(calls,[{type:'save-cell',payload:{target:{kind:'channel',index:103},key:'name',value:'LOCAL',workspaceId:'inline-fixture',revision:0}}]);
    assert.equal(document.querySelector('[data-inline-editor]'),null);
    click(cell(103,'name'));input('DISCARD');key(env.window,'Escape');
    assert.equal(document.querySelector('[data-inline-editor]'),null);assert.equal(calls.length,1);
    assert.equal(document.activeElement,cell(103,'name'));
    assert.match(required('.inline-edit-hint').textContent,/只保存在本地工作区/);assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('failed cell saves retain the draft and error; Enter on cancel does not invoke the save shortcut',async()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>{calls.push({type,payload});throw new Error('频率必须使用 10 Hz 精度');});
  try{
    click(cell(100,'rxMHz'));input('145.000001');click(required('[data-inline-save]'));await delay(0);
    assert.equal(required('[data-inline-value]').value,'145.000001');assert.match(required('[data-inline-error]').textContent,/10 Hz/);
    assert.equal(document.activeElement,required('[data-inline-value]'));assert.equal(calls.length,1);
    click(cell(103,'name'));assert.equal(required('[data-inline-value]').value,'145.000001');
    assert.match(required('[data-inline-error]').textContent,/先保存或取消/);
    const cancel=required('[data-inline-cancel]');cancel.focus();assert.equal(key(env.window,'Enter',cancel).defaultPrevented,false);
    assert.equal(calls.length,1,'Button activation must keep its native cancel meaning');click(cancel);
    assert.equal(document.querySelector('[data-inline-editor]'),null);assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('Tab continues across a sorted page boundary by physical target after synchronous save renders a new revision',async()=>{
  let ui,revision=0,data=rows(26,{onlyName:true});const calls=[];
  const result=setup((type,payload)=>{
    calls.push({type,payload});if(type!=='save-cell')return;
    data=data.map(row=>row.index===payload.target.index?{...row,name:payload.value,editFields:[field('name',payload.value)]}:row);
    revision++;ui.render({workspace:{revision},channels:data});ui.render({logs:[{level:'info',message:'Saved'}]});
    return {workspaceId:'inline-fixture',revision};
  },data);ui=result.ui;
  try{
    click(required('[title="按接收 / MHz排序"]'));click(required('[title="按接收 / MHz排序"]'));
    click(cell(103,'name'));input('UPDATED');key(result.env.window,'Tab',required('[data-inline-value]'));await delay(0);
    assert.deepEqual(calls.filter(call=>call.type==='save-cell')[0].payload.target,{kind:'channel',index:103});
    assert.equal(JSON.parse(required('[data-inline-editor]').dataset.recordTarget).index,100);
    assert.equal(required('.page-number').textContent,'2 / 2');assert.equal(document.activeElement,required('[data-inline-value]'));
    key(result.env.window,'Tab',required('[data-inline-value]'),{shiftKey:true});await delay(0);
    assert.equal(JSON.parse(required('[data-inline-editor]').dataset.recordTarget).index,103);
    assert.equal(required('.page-number').textContent,'1 / 2');assert.equal(calls.filter(call=>call.type==='save-cell')[1].payload.revision,1);
    assert.deepEqual(result.env.errors,[]);
  }finally{result.cleanup();}
});

test('Tab follows the originally next record when editing the sort key moves the saved row',async()=>{
  let ui,revision=0,data=rows(3,{onlyName:true});
  const result=setup((type,payload)=>{
    if(type!=='save-cell')return;
    data=data.map(row=>row.index===payload.target.index?{...row,name:payload.value,editFields:[field('name',payload.value)]}:row);
    ui.render({workspace:{revision:++revision},channels:data});return {workspaceId:'inline-fixture',revision};
  },data);ui=result.ui;
  try{
    click(required('[title="按信道名称排序"]'));click(cell(103,'name'));input('ZZZ');
    key(result.env.window,'Tab',required('[data-inline-value]'));await delay(0);
    assert.equal(JSON.parse(required('[data-inline-editor]').dataset.recordTarget).index,106,'Move to the reviewed next target, not the old row position');
    assert.deepEqual(result.env.errors,[]);
  }finally{result.cleanup();}
});

test('tone editing preserves type/value semantics and raw select values without confusing DCS with decimal',async()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}));
  try{
    click(namedButton('详细列'));assert.match(required('thead').textContent,/倒频前/);assert.match(required('thead').textContent,/接收亚音/);
    click(cell(100,'rxTone'));const type=required('[data-inline-tone-kind]');
    assert.equal(key(env.window,'Tab',type).defaultPrevented,false,'The tone type can tab to its value before saving');
    change('3',type);const value=required('[data-inline-tone-value]');assert.equal(value.disabled,false);assert.match(required('#inline-cell-help').textContent,/八进制/);
    input('023',value);assert.equal(key(env.window,'Tab',value,{shiftKey:true}).defaultPrevented,false,'Shift+Tab on tone value returns to type without committing');
    key(env.window,'Enter',value);await delay(0);
    assert.deepEqual(calls[0].payload.value,{kind:'3',value:'023'});
    click(cell(100,'rxTone'));change('0',required('[data-inline-tone-kind]'));assert.equal(required('[data-inline-tone-value]').disabled,true);
    key(env.window,'Tab',required('[data-inline-tone-kind]'));await delay(0);assert.equal(calls[1].payload.value.kind,'0');
    key(env.window,'Escape',required('[data-inline-tone-kind]'));
    click(cell(100,'mode'));change('77',required('[data-inline-value]'));click(required('[data-inline-save]'));await delay(0);
    assert.equal(calls[2].payload.value,'77');assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('filtering, paging and changing views keep hidden drafts recoverable without automatic saves',async()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}),rows(30));
  try{
    click(cell(100,'name'));input('KEEP DRAFT');click(required('[aria-label="下一页"]'));
    assert.ok(document.querySelector('[aria-label="保留的单元格草稿"]'));assert.equal(calls.length,0);
    click(namedButton('返回编辑位置'));assert.equal(required('[data-inline-value]').value,'KEEP DRAFT');
    input('R02',required('#channel-search'));assert.ok(document.querySelector('[aria-label="保留的单元格草稿"]'));
    ui.navigate('logs');assert.ok(document.querySelector('[aria-label="保留的单元格草稿"]'));
    click(namedButton('保存草稿'));await delay(0);
    const saved=calls.find(call=>call.type==='save-cell');assert.equal(saved.payload.value,'KEEP DRAFT');assert.equal(saved.payload.target.index,100);
    assert.equal(document.querySelector('[aria-label="保留的单元格草稿"]'),null);assert.equal(required('#page-title').textContent,'连接日志');
    assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

for(const invalidation of ['busy','workspace','revision'])test(`a ${invalidation} change discards a stale draft and a detached save control cannot revive it`,async()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}));
  try{
    click(cell(100,'name'));input('STALE');const oldSave=required('[data-inline-save]');
    if(invalidation==='busy'){ui.setBusy(true,'读取设备');ui.setBusy(false);}
    else ui.render({workspace:invalidation==='workspace'?{id:'replacement',revision:0}:{revision:1}});
    assert.equal(document.querySelector('[data-inline-editor]'),null);oldSave.click();await delay(0);
    assert.equal(calls.some(call=>call.type==='save-cell'),false);assert.match(required('#toast-stack').textContent,/草稿已失效/);
    assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('pending saves reject duplicate clicks and cannot restore a failed draft into a replacement workspace',async()=>{
  let finish;const calls=[],{env,ui,cleanup}=setup((type,payload)=>{calls.push({type,payload});return new Promise(resolve=>{finish=resolve;});});
  try{
    click(cell(100,'name'));input('PENDING');const oldSave=required('[data-inline-save]');click(oldSave);oldSave.click();
    assert.equal(calls.length,1);assert.equal(required('[data-inline-value]').disabled,true);
    ui.render({workspace:{id:'new-workspace',revision:0}});finish(false);await delay(0);
    assert.equal(document.querySelector('[data-inline-editor]'),null);assert.equal(calls.length,1);assert.deepEqual(env.errors,[]);
  }finally{finish?.(false);await delay(0);cleanup();}
});

test('all filtered selection covers other pages and explicitly counts/filter-clears invisible selections',()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}),rows(30));
  try{
    click(required('[aria-label="选择本页所有信道"]'));assert.match(required('[aria-label="所选信道范围"]').textContent,/已选择 25 个/);
    click(namedButton('选择全部筛选结果'));assert.match(required('[aria-label="所选信道范围"]').textContent,/已选择 30 个.*其他页 5.*筛选外 0/);
    input('R00',required('#channel-search'));assert.match(required('[aria-label="所选信道范围"]').textContent,/当前页 1.*其他页 0.*筛选外 29/);
    assert.match(required('.selection-scope-note').textContent,/包括其他页和筛选外/);
    click(namedButton('复制'));assert.equal(calls.at(-1).payload.indexes.length,30);
    click(namedButton('取消不可见选择'));assert.match(required('[aria-label="所选信道范围"]').textContent,/已选择 1 个.*筛选外 0/);
    assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('VFO, both radios and contact types use exact targets while legacy and disabled cells stay display-only',async()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}));
  try{
    const vfo={index:1,band:1,side:'B',name:'VFO B',rxMHz:'145.500000',editTarget:{kind:'vfo',index:1},editFields:[field('rxMHz','145.500000')]};
    const sw={index:0,number:'VFO',band:'SW',name:'SW VFO',frequency:'7.100000 MHz',mode:'USB',bfo:'-1200',editTarget:{kind:'radio',chip:'si4732',band:'sw',index:0},editFields:[field('frequency','7.100000'),field('bfo','-1200')]};
    const fm={...sw,band:'FM',name:'FM VFO',editTarget:{kind:'radio',chip:'bk1080',band:'fm',index:0},editFields:[field('frequency','100.000000'),field('mode','0',{disabled:true,type:'select',display:'FM'})]};
    const contact={index:0,number:1,type:'5TONE',name:'Contact',code:'12345',editTarget:{kind:'contact',contactKind:'five_tone',index:0},editFields:[field('name','Contact'),field('code','12345')]};
    ui.render({vfos:[vfo],radio:{si4732:[sw],bk1080:[fm]},contacts:[contact]});
    for(const [view,row,key,value]of [['vfo',vfo,'rxMHz','145.600000'],['si4732',sw,'bfo','-1210'],['bk1080',fm,'frequency','101.500000'],['contacts',contact,'code','23456']]){
      ui.navigate(view);click(cell(row.index,key));input(value);click(required('[data-inline-save]'));await delay(0);
      assert.deepEqual(calls.filter(call=>call.type==='save-cell').at(-1).payload.target,row.editTarget);
    }
    ui.navigate('bk1080');assert.equal(document.querySelector('button[data-edit-key="mode"]'),null);
    ui.render({radio:{bk1080:[{...fm,editFields:undefined}]}});assert.equal(document.querySelector('button[data-edit-key]'),null);
    click(required('tbody .cell-actions button'));assert.equal(calls.at(-1).type,'edit-radio');assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('ordinary write previews revoke confirmation on local revision changes and ask for a new difference review',()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}));
  try{
    ui.render({connection:{state:'connected',writable:true},changes:[{address:0,length:1,before:[0],after:[1]}]});
    ui.openWritePreview({canWrite:true});click(required('#write-review-confirm'));
    const write=namedButton('确认写入设备',required('#preview-dialog'));assert.equal(write.disabled,false);
    ui.render({workspace:{revision:1}});
    assert.equal(write.disabled,true);assert.equal(required('#write-review-confirm').checked,false);
    const message=required('[aria-label="本次写入条件"]').textContent;assert.match(message,/本地修改已变化/);assert.match(message,/重新打开写入预览/);assert.doesNotMatch(message,/重新连接|读取设备/);
    ui.render({workspace:{revision:0}});assert.equal(write.disabled,true);write.click();assert.equal(calls.length,0);
    assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

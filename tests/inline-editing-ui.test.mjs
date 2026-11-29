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
  const env=environment();let revision=0,workspaceId='inline-fixture',ui;
  function complete(type,payload,result){
    if(type!=='save-cell'||result===false||result&&typeof result==='object')return result;
    data=data.map(row=>row.index===payload.target.index&&payload.target.kind==='channel'?{...row,[payload.key]:payload.value,
      editFields:row.editFields.map(field=>field.key===payload.key?{...field,value:payload.value,display:typeof payload.value==='object'?JSON.stringify(payload.value):payload.value}:field)}:row);
    ui.render({workspace:{revision:revision+1},channels:data});return {workspaceId,revision,changed:true};
  }
  ui=mountWorkbench({onAction(type,payload){const result=onAction(type,payload);return result?.then?result.then(value=>complete(type,payload,value)):complete(type,payload,result);}});
  const render=ui.render;ui.render=update=>{if(update.workspace?.revision!==undefined)revision=update.workspace.revision;if(update.workspace?.id)workspaceId=update.workspace.id;if(update.channels)data=update.channels;render(update);};
  ui.render({workspace:{id:workspaceId,revision:0,mode:'file',bytes:4096},channels:data});
  return {env,ui,cleanup(){ui.destroy();env.cleanup();}};
}
function pointer(window,control){
  const down=new window.MouseEvent('pointerdown',{bubbles:true,cancelable:true,button:0});control.dispatchEvent(down);
  if(!down.defaultPrevented)control.focus();
  control.dispatchEvent(new window.MouseEvent('pointerup',{bubbles:true,cancelable:true,button:0}));control.click();
}
function editedTarget(){return JSON.parse(required('[data-inline-editor]').dataset.recordTarget);}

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
    assert.equal(editedTarget().index,106,'Enter continues down the same field');key(env.window,'Escape');
    click(cell(103,'name'));input('DISCARD');key(env.window,'Escape');
    assert.equal(document.querySelector('[data-inline-editor]'),null);assert.equal(calls.length,1);
    assert.equal(document.activeElement,cell(103,'name'));
    assert.match(required('.inline-edit-hint').textContent,/本地编辑/);assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('failed cell saves retain the draft and error; Enter on cancel does not invoke the save shortcut',async()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>{calls.push({type,payload});throw new Error('频率必须使用 10 Hz 精度');});
  try{
    click(cell(100,'rxMHz'));input('145.000001');click(required('[data-inline-save]'));await delay(0);
    assert.equal(required('[data-inline-value]').value,'145.000001');assert.match(required('[data-inline-error]').textContent,/10 Hz/);
    assert.equal(document.activeElement,required('[data-inline-value]'));assert.equal(calls.length,1);
    click(cell(103,'name'));await delay(0);assert.equal(required('[data-inline-value]').value,'145.000001');
    assert.match(required('[data-inline-error]').textContent,/10 Hz/);assert.equal(editedTarget().index,100);
    const cancel=required('[data-inline-cancel]');cancel.focus();assert.equal(key(env.window,'Enter',cancel).defaultPrevented,false);
    assert.equal(calls.length,2,'Button activation must keep its native cancel meaning');click(cancel);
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
    assert.equal(required('.page-number').textContent,'1 / 2');assert.equal(calls.filter(call=>call.type==='save-cell').length,1,'Unchanged Tab movement does not create a second transaction');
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
    key(env.window,'Escape');click(cell(100,'rxTone'));change('0',required('[data-inline-tone-kind]'));await delay(0);assert.equal(required('[data-inline-tone-value]').disabled,true);
    assert.equal(calls[1].payload.value.kind,'0');key(env.window,'Escape',required('[data-inline-tone-kind]'));
    click(cell(100,'mode'));change('77',required('[data-inline-value]'));await delay(0);
    assert.equal(calls[2].payload.value,'77');assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('filtering, paging and changing views commit the local draft before changing the table',async()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}),rows(30));
  try{
    click(cell(100,'name'));input('PAGE SAVED');click(required('[aria-label="下一页"]'));await delay(0);
    assert.equal(required('.page-number').textContent,'2 / 2');assert.equal(calls[0].payload.value,'PAGE SAVED');
    click(required('[aria-label="上一页"]'));click(cell(103,'name'));input('FILTER SAVED');
    input('R02',required('#channel-search'));await delay(0);assert.equal(required('#channel-search').value,'R02');
    assert.equal(calls.filter(call=>call.type==='save-cell').at(-1).payload.value,'FILTER SAVED');
    click(cell(106,'name'));input('NAV SAVED');await ui.navigate('logs');
    const saved=calls.filter(call=>call.type==='save-cell').at(-1);assert.equal(saved.payload.value,'NAV SAVED');assert.equal(saved.payload.target.index,106);
    assert.equal(document.querySelector('[data-inline-editor]'),null);assert.equal(required('#page-title').textContent,'连接日志');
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
    assert.match(required('[aria-label="所选信道范围"]').title,/包括其他页和筛选外/);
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

test('pointerdown captures the next cell before blur and commits exactly once without growing the cell editor',async()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}));
  try{
    click(cell(100,'name'));const editor=input('ONE CLICK'),form=required('[data-inline-editor]');
    assert.equal(form.querySelector('button,p,[data-inline-error]'),null,'Only the value control belongs in the cell');
    assert.equal(document.querySelectorAll('.grid-edit-status').length,1);
    assert.equal(required('[data-inline-save]').closest('td'),null);
    pointer(env.window,cell(103,'rxMHz'));
    editor.dispatchEvent(new env.window.FocusEvent('focusout',{bubbles:true}));await delay(0);
    assert.equal(calls.filter(call=>call.type==='save-cell').length,1);assert.equal(calls[0].payload.value,'ONE CLICK');
    assert.equal(editedTarget().index,103);assert.equal(required('[data-inline-editor]').dataset.editKey,'rxMHz');
    assert.equal(document.activeElement,required('[data-inline-value]'));
    assert.ok([...required('table').querySelectorAll('th,td')].every(node=>node.dataset.column));
    assert.equal(required('table').dataset.gridKind,'channels');assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('text blur commits locally while invalid input blocks the next cell and a toolbar action until corrected',async()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>{calls.push({type,payload});if(type==='save-cell'&&payload.value==='BAD')throw new Error('频率不合法，请使用 10 Hz 精度');});
  try{
    click(cell(100,'name'));const inputControl=input('BLUR');inputControl.blur();await delay(0);
    assert.equal(calls.length,1);assert.equal(document.querySelector('[data-inline-editor]'),null);
    click(cell(100,'rxMHz'));input('BAD');pointer(env.window,cell(103,'name'));await delay(0);
    assert.equal(editedTarget().index,100);assert.equal(required('[data-inline-value]').value,'BAD');
    assert.match(required('[data-inline-error]').title,/10 Hz/);
    assert.equal(required('#write-button').disabled,false,'A first local draft can open preview after validation');
    pointer(env.window,required('#write-button'));await delay(0);
    assert.equal(calls.filter(call=>call.type==='preview-write').length,0);
    input('145.500000');pointer(env.window,required('#write-button'));await delay(0);
    assert.equal(calls.at(-1).type,'preview-write');assert.equal(calls.at(-2).type,'save-cell');
    assert.equal(document.querySelector('[data-inline-editor]'),null);assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('pending cell transitions keep the last physical target and do not duplicate the frozen save',async()=>{
  let finish;const calls=[],{env,ui,cleanup}=setup((type,payload)=>{calls.push({type,payload});if(type==='save-cell')return new Promise(resolve=>{finish=resolve;});});
  try{
    click(cell(100,'name'));input('PENDING');const original=required('[data-inline-value]');
    pointer(env.window,cell(103,'name'));assert.equal(original,required('[data-inline-value]'),'Starting a save must not rebuild the table');
    assert.equal(original.disabled,true);pointer(env.window,cell(106,'rxMHz'));
    assert.equal(calls.length,1);finish();await delay(0);
    assert.equal(editedTarget().index,106);assert.equal(required('[data-inline-editor]').dataset.editKey,'rxMHz');
    assert.deepEqual(env.errors,[]);
  }finally{finish?.(false);await delay(0);cleanup();}
});

test('ordinary selects save on change, coalesce late blur, and detached controls cannot commit a new draft',async()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}));
  try{
    click(cell(100,'mode'));const oldSelect=required('[data-inline-value]');change('1',oldSelect);
    oldSelect.dispatchEvent(new env.window.FocusEvent('focusout',{bubbles:true}));await delay(0);
    assert.equal(calls.length,1);assert.equal(calls[0].payload.value,'1');assert.equal(required('[data-inline-value]').value,'1');
    pointer(env.window,cell(103,'name'));input('NEW DRAFT');
    change('77',oldSelect);oldSelect.dispatchEvent(new env.window.FocusEvent('focusout',{bubbles:true}));await delay(0);
    assert.equal(calls.length,1);assert.equal(editedTarget().index,103);assert.equal(required('[data-inline-value]').value,'NEW DRAFT');
    key(env.window,'Escape');assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('tone kind and value commit atomically on leaving the composite; off commits immediately',async()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}));
  try{
    click(cell(100,'rxTone'));const type=required('[data-inline-tone-kind]');change('3',type);
    const value=required('[data-inline-tone-value]');input('023',value);type.focus();value.focus();
    assert.equal(calls.length,0,'Internal type-to-value focus must not submit a half tone');
    pointer(env.window,cell(103,'name'));await delay(0);
    assert.deepEqual(calls[0].payload.value,{kind:'3',value:'023'});assert.equal(editedTarget().index,103);
    key(env.window,'Escape');click(cell(100,'rxTone'));change('0',required('[data-inline-tone-kind]'));await delay(0);
    assert.deepEqual(calls[1].payload.value,{kind:'0',value:'0'});assert.equal(required('[data-inline-tone-value]').disabled,true);
    assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('Enter and Shift+Enter follow the same editable column while unchanged movement creates no transaction',async()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}));
  try{
    click(cell(100,'rxMHz'));input('145.600000');key(env.window,'Enter');await delay(0);
    assert.equal(editedTarget().index,103);assert.equal(required('[data-inline-editor]').dataset.editKey,'rxMHz');
    key(env.window,'Enter',required('[data-inline-value]'),{shiftKey:true});await delay(0);
    assert.equal(editedTarget().index,100);assert.equal(calls.length,1);assert.equal(required('[data-inline-value]').value,'145.600000');
    click(required('[data-inline-save]'));await delay(0);assert.equal(document.querySelector('[data-inline-editor]'),null);assert.equal(calls.length,1);
    assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('Enter can continue after the acknowledged save removes the source record from the table',async()=>{
  let ui;const data=rows(3,{onlyName:true});const result=setup((type,payload)=>{
    if(type!=='save-cell')return;
    ui.render({workspace:{revision:1},channels:data.filter(row=>row.index!==payload.target.index)});
    return {workspaceId:'inline-fixture',revision:1,changed:true};
  },data);ui=result.ui;
  try{
    click(cell(100,'name'));input('REMOVED');key(result.env.window,'Enter');await delay(0);
    assert.equal(editedTarget().index,103);assert.deepEqual(result.env.errors,[]);
  }finally{result.cleanup();}
});

test('an unrelated revision during a pending save rejects its late continuation',async()=>{
  let finish;const {env,ui,cleanup}=setup(type=>type==='save-cell'?new Promise(resolve=>{finish=resolve;}):undefined);
  try{
    click(cell(100,'name'));input('OLD');pointer(env.window,cell(103,'name'));
    ui.render({workspace:{revision:9}});finish({workspaceId:'inline-fixture',revision:1});await delay(0);
    assert.equal(document.querySelector('[data-inline-editor]'),null);click(cell(106,'name'));input('NEW');
    assert.equal(editedTarget().index,106);assert.deepEqual(env.errors,[]);
  }finally{finish?.(false);await delay(0);cleanup();}
});

test('composition defers a cell transition until the final composed value has arrived',async()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}));
  try{
    click(cell(100,'name'));const control=required('[data-inline-value]');control.dispatchEvent(new env.window.CompositionEvent('compositionstart',{bubbles:true}));
    input('中',control);pointer(env.window,cell(103,'name'));assert.equal(calls.length,0);
    control.dispatchEvent(new env.window.CompositionEvent('compositionend',{bubbles:true}));input('中文',control);await delay(10);
    assert.equal(calls.length,1);assert.equal(calls[0].payload.value,'中文');assert.equal(editedTarget().index,103);assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('toolbar copy and detail editing survive pointer blur and run after the draft; undo stays available on the first edit',async()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}));
  try{
    click(required('[aria-label="选择信道 1"]'));click(cell(100,'name'));input('COPY FIRST');
    pointer(env.window,namedButton('复制'));await delay(0);
    assert.deepEqual(calls.slice(-2).map(call=>call.type),['save-cell','copy-channels']);assert.equal(calls.at(-1).payload.indexes[0],100);
    click(cell(100,'name'));input('DETAIL FIRST');pointer(env.window,required('tbody tr .cell-actions button'));await delay(0);
    assert.deepEqual(calls.slice(-2).map(call=>call.type),['save-cell','edit-channel']);
    click(cell(100,'name'));input('UNDO FIRST');assert.equal(required('[data-grid-undo]').disabled,false);pointer(env.window,required('[data-grid-undo]'));await delay(0);
    assert.deepEqual(calls.slice(-2).map(call=>call.type),['save-cell','undo']);assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('compact toolbars retain their action slots and complete editor sections inherit group starts',async()=>{
  const {env,ui,cleanup}=setup();
  try{
    assert.equal(namedButton('复制').disabled,true);assert.equal(namedButton('批量参数').disabled,true);
    const actions=required('.grid-action-row'),count=actions.children.length;
    click(required('[aria-label="选择信道 1"]'));assert.equal(required('.grid-action-row').children.length,count);
    assert.equal(required('#page-actions').closest('.grid-toolbar'),required('.grid-toolbar'));
    ui.openEditor('channel',{index:0,name:'X',rx:'145.5',tx:'145.5',toneKind:'1',toneValue:'88.5'},[
      {key:'name',label:'名称',section:'常用'},{key:'rx',label:'接收频率',required:true},{key:'tx',label:'发射频率',required:true},
      {key:'toneKind',label:'亚音类型',section:'亚音与信令'},{key:'toneValue',label:'亚音值'},
      {key:'scan',label:'扫描列表',section:'扫描'}]);
    const groups=[...required('#editor-dialog').querySelectorAll('.editor-section')];assert.equal(groups.length,3);assert.equal(groups[0].open,true);
    assert.ok(groups[0].querySelector('[data-field-key="rx"]'));assert.ok(groups[0].querySelector('[data-field-key="tx"]'));
    assert.ok(groups[1].querySelector('[data-field-key="toneKind"]'));assert.ok(groups[1].querySelector('[data-field-key="toneValue"]'));assert.equal(groups[1].open,false);
    assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('leaving a toolbar search or disclosure flushes its deferred draft, while returning to the cell keeps it editable',async()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}));
  try{
    click(cell(100,'name'));input('SEARCH LEAVE');required('#channel-search').focus();assert.equal(calls.length,0);
    required('#channel-search').blur();await delay(0);assert.equal(calls[0].payload.value,'SEARCH LEAVE');
    required('#channel-search').focus();click(cell(103,'name'));assert.equal(editedTarget().index,103,'Opening a new cell after search must not close it via search blur');
    input('MENU LEAVE');required('.grid-more-actions summary').focus();assert.equal(calls.length,1);
    required('.grid-more-actions summary').blur();await delay(0);assert.equal(calls[1].payload.value,'MENU LEAVE');
    assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

test('the first unsaved draft guards unload and detached toolbar controls cannot flush its successor',async()=>{
  const calls=[],{env,ui,cleanup}=setup((type,payload)=>calls.push({type,payload}));
  try{
    const staleSearch=required('#channel-search'),staleFilter=required('[aria-label="信道使用状态"]');
    click(cell(100,'name'));input('UNSAVED');
    const unload=new env.window.Event('beforeunload',{cancelable:true});env.window.dispatchEvent(unload);assert.equal(unload.defaultPrevented,true);
    input('R02',staleSearch);change('all',staleFilter);await delay(0);
    assert.equal(calls.length,0);assert.equal(required('[data-inline-value]').value,'UNSAVED');
    key(env.window,'Escape');const clean=new env.window.Event('beforeunload',{cancelable:true});env.window.dispatchEvent(clean);assert.equal(clean.defaultPrevented,false);
    assert.deepEqual(env.errors,[]);
  }finally{cleanup();}
});

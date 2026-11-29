/* SPDX-License-Identifier: MIT */
/* Rendering and interaction only. Device identity, binary editing, writes and
 * readback verification belong to the application controller. */

const ICONS = {
  channels:'<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
  radio:'<rect x="4" y="8" width="16" height="12" rx="2"/><path d="m6 8 11-5M8 12h4M8 16h2"/><circle cx="16" cy="15" r="2"/>',
  broadcast:'<path d="M7.3 6a8 8 0 0 0 0 12M16.7 6a8 8 0 0 1 0 12M9.8 9a4 4 0 0 0 0 6M14.2 9a4 4 0 0 1 0 6"/><circle cx="12" cy="12" r=".7"/>',
  sliders:'<path d="M4 6h5m4 0h7M4 12h10m4 0h2M4 18h2m4 0h10"/><circle cx="11" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
  scan:'<path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M4 12h16"/><path d="M8 8h8m-8 8h8"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  terminal:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3m6 0h4"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4m0 3h.01"/>',
  shield:'<path d="M12 3 4 6v5c0 5 4 8 8 10 4-2 8-5 8-10V6l-8-3Z"/><path d="m8 12 3 3 5-6"/>',
  plug:'<path d="M9 3v5m6-5v5M7 8h10v3a5 5 0 0 1-10 0V8Zm5 8v5"/>',
  import:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Zm0 0v6h6M12 12v6m-3-3 3 3 3-3"/>',
  download:'<path d="M12 3v12m-4-4 4 4 4-4M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  upload:'<path d="M12 16V4m-4 4 4-4 4 4M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  edit:'<path d="m15 4 5 5M4 20l5-1L20 8a2.1 2.1 0 0 0-4-4L5 15l-1 5Z"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  chevronLeft:'<path d="m14 6-6 6 6 6"/>',
  chevronRight:'<path d="m10 6 6 6-6 6"/>',
  sort:'<path d="m8 8 4-4 4 4m-8 8 4 4 4-4"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',
  alert:'<path d="M10.3 4.7 2.7 18A2 2 0 0 0 4.4 21h15.2a2 2 0 0 0 1.7-3L13.7 4.7a2 2 0 0 0-3.4 0Z"/><path d="M12 9v5m0 3h.01"/>',
  trash:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
  file:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Zm0 0v6h6M8 13h8m-8 4h5"/>',
  table:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16m6-10v10M3 15h18"/>',
  refresh:'<path d="M20 7v5h-5M4 17v-5h5M6 6a8 8 0 0 1 13 3M5 15a8 8 0 0 0 13 3"/>',
  usb:'<path d="M12 20V4m-3 3 3-3 3 3M12 16l-5-5V8m5 5 5-4V6"/><circle cx="7" cy="7" r="1"/><rect x="16" y="4" width="2" height="2"/><circle cx="12" cy="20" r="1"/>',
  bluetooth:'<path d="m7 7 10 10-5 4V3l5 4L7 17"/>',
  folder:'<path d="M3 7V5a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  contacts:'<rect x="5" y="3" width="15" height="18" rx="2"/><path d="M3 7h4m-4 5h4m-4 5h4"/><circle cx="13" cy="9" r="2"/><path d="M9 17v-1a4 4 0 0 1 8 0v1"/>',
  message:'<path d="M21 14a3 3 0 0 1-3 3H9l-6 4V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v8Z"/><path d="M7 8h10M7 12h7"/>',
  font:'<path d="m4 20 6-16h4l6 16M7 14h10M9 4h6"/>',
};

const VIEW_META = {
  channels:['普通对讲信道','CHANNEL WORKSPACE','整理收发频率与信道参数，修改后先审阅差分，再写入设备。'],
  vfo:['VFO A / B','FREQUENCY WORKSPACE','逐频段编辑 A、B 两个 VFO，保留各自的模式与信道参数。'],
  si4732:['Si4732 广播存台','BROADCAST RECEIVER','管理 FM、长波、中波与短波存台，保持各波段自己的频率和模式。'],
  bk1080:['BK1080 广播存台','FM BROADCAST RECEIVER','单独管理 BK1080 的 FM 存台，保留对应接收芯片的数据布局。'],
  settings:['设备设置','DEVICE CONFIGURATION','按功能分组编辑参数；未确认的单位与字段保持原值。'],
  scans:['扫描列表','SCAN COLLECTIONS','整理扫描成员与优先信道，便于在不同场景中快速切换。'],
  contacts:['信令联系人','SIGNALING CONTACTS','分别整理 DTMF、五音等信令联系人，保留其编码与记录类型。'],
  messages:['消息与文本','MESSAGES & TEXT','编辑对应数据区中的文本记录，按字段编码和长度保存。'],
  live:['APRS 实时收发','LIVE APRS','预览消息后单次发送，查看设备上报，并按需同步位置和时间。'],
  backup:['备份与差分','BACKUP & REVIEW','保存可恢复的工作区，并逐项核对本次修改涉及的字节。'],
  fonts:['字库备份与写入','FONT LIBRARY','备份电台字库，检查本地字库文件，再预览写入并读回核对。'],
  logs:['连接日志','CONNECTION DIAGNOSTICS','查看会话、读写进度与校验结果，定位设备连接问题。'],
};

export function formatByteCount(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1024) return `${n.toLocaleString('zh-CN')} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(n % 1024 ? 1 : 0)} KiB`;
  return `${(n / 1048576).toFixed(n % 1048576 ? 2 : 0)} MiB`;
}

const controlEvents = new WeakMap();
function rememberControlEvent(el,event,listener) {
  let events=controlEvents.get(el);if(!events){events=new Map();controlEvents.set(el,events);}events.set(event,listener);
}
function element(tag, attributes = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key,value] of Object.entries(attributes)) {
    if (value == null) continue;
    if (key === 'on') { for (const [event,listener] of Object.entries(value)) {el.addEventListener(event,listener);rememberControlEvent(el,event,listener);} }
    else if (key === 'class') el.className = value;
    else if (key === 'text') el.textContent = String(value);
    else if (['value','checked','selected','disabled','hidden','readOnly','required','multiple','tabIndex','indeterminate'].includes(key)) el[key] = value;
    else el.setAttribute(key,String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child != null && child !== false) el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

function icon(name) {
  const el = element('span',{'data-icon':name,'aria-hidden':'true'});
  // Only this module's fixed SVG path literals enter innerHTML.
  el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.info}</svg>`;
  return el;
}

function button(label,handler,{tone='outline',iconName,small=false,disabled=false,title}={}) {
  return element('button',{type:'button',class:`button button-${tone}${small?' button-small':''}`,disabled,title,on:{click:handler}},iconName ? icon(iconName) : null,element('span',{},label));
}

function iconButton(name,label,handler,disabled=false) {
  return element('button',{type:'button',class:'icon-button','aria-label':label,title:label,disabled,on:{click:handler}},icon(name));
}

function pill(text,tone='') { return element('span',{class:`pill${tone?` pill-${tone}`:''}`},text); }
function display(value,fallback='—') { return value == null || value === '' ? fallback : String(value); }
function active(row) { return row.active !== false; }
function numberOf(row) { return row.number ?? (Number(row.index) + 1); }
function address(value) { return typeof value === 'number' ? `0x${value.toString(16).toUpperCase().padStart(6,'0')}` : display(value); }

function bytesText(value) {
  if (typeof value === 'string') return value;
  if (ArrayBuffer.isView(value) || Array.isArray(value)) return Array.from(value,x=>Number(x).toString(16).padStart(2,'0').toUpperCase()).join(' ');
  return display(value);
}

function byteCell(value,tone) {
  const text = bytesText(value);
  if (text.length < 70) return element('td',{class:`diff-bytes diff-${tone}`},text);
  return element('td',{class:`diff-bytes diff-${tone}`},element('details',{},
    element('summary',{},`${text.slice(0,47)} …`),element('div',{},text)));
}

export function mountWorkbench({onAction} = {}) {
  const byId = id => {
    const result = document.getElementById(id);
    if (!result) throw new Error(`Missing workbench element: ${id}`);
    return result;
  };
  const abort = new AbortController();
  const timers = new Set();
  const host = byId('view-host');
  const pageActionsNode=byId('page-actions'),pageActionsHome=pageActionsNode.parentElement;
  const dialogs = ['connection-dialog','authentication-dialog','credentials-dialog','editor-dialog','preview-dialog','confirm-dialog','help-dialog'].map(byId);
  const state = {
    view:'channels',query:'',channelFilter:'active',modeFilter:'all',page:0,pageSize:25,
    sort:{key:'number',direction:1},selected:new Set(),radioQueries:{si4732:'',bk1080:''},
    radioBands:{si4732:'all',bk1080:'all'},radioPages:{si4732:0,bk1080:0},
    settingsGroup:'',settingsQuery:'',settingsDrafts:new Map(),busy:false,busyLabel:'',logFilter:'all',
    recordQueries:{vfo:'',contacts:'',messages:''},recordPages:{vfo:0,contacts:0,messages:0},
    aprsDraft:{destination:'',destinationSsid:'0',source:'',sourceSsid:'0',addressee:'',path:'',text:''},
    locationDraft:{latitude:'',longitude:'',altitudeMeters:'0'},locationNote:'',
    cpsCsv:{language:'en',encoding:'utf-8'},
    columnMode:{channels:'common',vfo:'common'},inlineDraft:null,inlinePending:null,
    fontConfirmedPreview:null,fontObservedPreview:null,fontObservedImage:null,fontRevokedPreviews:new Set(),fontWritePending:false,
  };
  let model = {
    workspace:{id:'empty',name:'尚未载入',mode:'empty',bytes:0,dirtyBytes:0,modifiedCount:0,complete:false},
    connection:{state:'disconnected',label:'UV-K10 Pro',transport:'',version:'',writable:false},
    channels:[],vfos:[],contacts:[],messages:[],radio:{si4732:[],bk1080:[]},settingsGroups:[],scans:[],changes:[],logs:[],
    live:{canOperate:false,canLocate:false,preview:null,events:[],defaults:{}},
    font:{canRead:false,canWrite:false,reason:'连接 UV-K10 Pro 并完成正常认证后，可读取字库或准备写入。',ranges:[],fullBackupRange:null,fileAccept:'',backup:null,image:null,preview:null,result:null},
    capabilities:{serial:'serial' in navigator,usb:'usb' in navigator,ble:'bluetooth' in navigator,features:[]},
  };
  let workspaceId = 'empty';
  let confirmResolve = null;
  let connectionDialogGeneration = 0;
  let refreshConnectionControls = () => {};
  let writePreviewGeneration = 0;
  let refreshWritePreview = () => {};
  const inlineTables = new Map();
  let renderDepth=0,inlineEditId=0,consumedPointerControl=null;

  document.querySelectorAll('[data-icon]').forEach(el=>{
    const name=el.getAttribute('data-icon');
    el.replaceChildren(...icon(name).childNodes);
  });

  function listen(el,event,fn) { el.addEventListener(event,fn,{signal:abort.signal});rememberControlEvent(el,event,fn); }

  async function invoke(type,payload={},gridCommitted=false) {
    if(!gridCommitted&&(state.inlineDraft||state.inlinePending)&&!['save-cell','navigate','cancel','clear-log'].includes(type)){
      const result=await requestGridTransition({kind:'action',run:()=>invoke(type,payload,true)});
      return result===false?{ok:false,error:'请先修正当前单元格。'}:result;
    }
    try {
      if (typeof onAction !== 'function') throw new Error('应用控制器尚未就绪，操作未执行。');
      const result = await onAction(type,payload);
      return {ok:result !== false,result};
    } catch (error) {
      // Authentication failures must never echo submitted credentials, even
      // if a controller or transport accidentally embeds them in an error.
      const message = type==='authenticate' ? '认证未完成，请检查设备密码与连接状态后重试。' : type==='change-credentials' ? '密码修改未完成，请检查输入并重新连接核对设备状态。' : error instanceof Error ? error.message : String(error);
      if(type!=='save-cell')toast(message,'error');
      return {ok:false,error:message};
    }
  }

  function toast(message,tone='info') {
    const area=byId('toast-stack');
    const safeTone=['info','success','warning','error'].includes(tone)?tone:'info';
    const item=element('div',{class:`toast toast-${safeTone}`,role:safeTone==='error'?'alert':'status'},
      icon(safeTone==='success'?'check':safeTone==='warning'||safeTone==='error'?'alert':'info'),
      element('span',{},message));
    item.append(iconButton('close','关闭提示',()=>item.remove()));
    area.append(item);
    while (area.children.length>4) area.firstElementChild.remove();
    const timer=setTimeout(()=>{item.remove();timers.delete(timer);},safeTone==='error'?11000:6500);
    timers.add(timer);
  }

  function modalHeader(title,id,description,dialog) {
    return element('header',{class:'modal-header'},element('div',{},element('h2',{id},title),description?element('p',{},description):null),iconButton('close','关闭',()=>dialog.close()));
  }

  function show(dialog) { if (!dialog.open) dialog.showModal(); }
  function closeDialog() { for (const dialog of dialogs) if (dialog.open) dialog.close(); }
  function importFile() { if (!state.busy) byId('import-file').click(); }
  function hasWorkspace() { return model.workspace?.mode !== 'empty' && Number(model.workspace?.bytes)>0; }

  function emptyState({title='从设备或备份开始',message='导入已有备份，或连接 UV-K10 Pro 读取配置。所有编辑先保存在当前工作区。',actions=true,compact=false,iconName='channels'}={}) {
    return element('div',{class:`empty-state${compact?' empty-state-compact':''}`},element('div',{class:'empty-icon'},icon(iconName)),
      element('h2',{},title),element('p',{},message),actions?element('div',{class:'empty-actions'},
        button('导入备份',importFile,{tone:'primary',iconName:'import',disabled:state.busy}),
        button('载入演示工作区',()=>invoke('demo'),{iconName:'channels',disabled:state.busy})):null);
  }

  function navigate(view,gridCommitted=false) {
    if (!(view in VIEW_META)) return;
    if(!gridCommitted&&(state.inlineDraft||state.inlinePending))return requestGridTransition({kind:'action',run:()=>navigate(view,true)});
    state.view=view;
    state.settingsQuery='';
    closeNavigation();
    render();
    void invoke('navigate',{view});
  }

  function closeNavigation() {
    byId('sidebar').classList.remove('is-open');
    byId('mobile-scrim').hidden=true;
    byId('menu-button').setAttribute('aria-expanded','false');
  }

  function setBusy(busy,label='正在处理') {
    state.busy=Boolean(busy);state.busyLabel=label;
    if(state.busy)invalidateInline('操作已开始，未保存的单元格草稿已失效，请在完成后重新编辑。');
    syncFontReview();
    refreshConnectionControls();
    refreshWritePreview();
    renderChrome();
    // Refresh table edit controls as well as toolbar buttons. Dialogs are
    // outside view-host and remain intact; focused search fields are restored.
    renderView();
  }

  function renderChrome() {
    const {workspace:w,connection:c}=model;
    document.body.dataset.view=state.view;document.body.dataset.workspace=w.mode;
    const fontView=state.view==='fonts';
    const meta=VIEW_META[state.view];
    byId('breadcrumb-current').textContent=meta[0];
    byId('page-title').textContent=meta[0];
    byId('page-eyebrow').textContent=meta[1];
    byId('page-description').textContent=meta[2];
    document.querySelectorAll('.nav-item').forEach(el=>{
      const selected=el.dataset.view===state.view;
      el.classList.toggle('is-active',selected);
      el.setAttribute('title',VIEW_META[el.dataset.view]?.[0]||'');
      if (selected) el.setAttribute('aria-current','page'); else el.removeAttribute('aria-current');
    });
    const status={connected:'已连接',connecting:'连接中',error:'连接异常',disconnected:'未连接'}[c.state]||'未连接';
    byId('connection-state').textContent=status;
    byId('connection-dot').className=`state-indicator${c.state!=='disconnected'?` is-${c.state}`:''}`;
    const transport={serial:'串口',usb:'USB CDC',ble:'蓝牙'}[c.transport]||'';
    byId('connection-detail').textContent=c.state==='connected'
      ? [c.label||'设备',transport,c.version?`固件 ${c.version}`:'',c.passwordRequired?'设备要求认证':fontView?model.font.reason||'字库操作使用独立的读取基线':c.writable?'写入基线已就绪':c.reason||'读取并核对后可写入'].filter(Boolean).join(' · ')
      : c.reason||'可先导入备份，在本地编辑配置';
    byId('connection-detail').title=byId('connection-detail').textContent;
    const modeText={empty:'没有工作区',demo:'演示数据',offline:'离线文件',device:'设备数据'}[w.mode]||'离线文件';
    byId('workspace-mode').textContent=fontView?'字库工具':modeText;
    byId('workspace-mode').className=`workspace-mode${!fontView&&w.mode==='demo'?' is-demo':!fontView&&w.mode==='device'?' is-device':''}`;
    byId('workspace-summary').hidden=fontView;
    byId('summary-name').textContent=w.mode==='empty'?'尚未载入':w.name||'未命名工作区';
    byId('summary-name').title=w.name||'';
    const rows=state.view==='si4732'||state.view==='bk1080'?model.radio?.[state.view]||[]:model.channels||[];
    const used=rows.filter(active).length;
    byId('summary-count-label').textContent=state.view==='si4732'||state.view==='bk1080'?'已使用存台':'已使用信道';
    byId('summary-count').replaceChildren(...(hasWorkspace()?[String(used),element('small',{},`/ ${rows.length}`)]:['—']));
    byId('summary-changes').replaceChildren(Number(w.dirtyBytes||0).toLocaleString('zh-CN'),element('small',{},'字节'));
    byId('summary-source').textContent=w.mode==='empty'?'本地工作台':`${modeText} · ${formatByteCount(w.bytes)}`;
    byId('nav-channel-count').textContent=hasWorkspace()?String((model.channels||[]).filter(active).length):'—';
    const changeBadge=byId('nav-change-count');
    changeBadge.hidden=!Number(w.modifiedCount||model.changes.length||0);
    changeBadge.textContent=String(w.modifiedCount||model.changes.length||0);
    const connected=c.state==='connected';
    byId('authenticate-button').hidden=!connected||!c.passwordRequired;
    byId('authenticate-button').disabled=state.busy;
    byId('connect-button').querySelector('span:last-child').textContent=connected?'断开连接':'连接设备';
    byId('connect-button').setAttribute('aria-label',connected?'断开连接':'连接设备');
    byId('connect-button').disabled=state.busy||c.state==='connecting';
    byId('read-button').disabled=!connected||state.busy||Boolean(c.passwordRequired);
    byId('read-button').title=c.passwordRequired?'请先输入设备密码完成认证':'读取本次设备配置';
    byId('write-button').disabled=state.busy||!hasWorkspace()||(!Number(w.dirtyBytes||0)&&!inlineChanged(state.inlineDraft));
    byId('write-button').title=Number(w.dirtyBytes||0)||inlineChanged(state.inlineDraft)?'审阅具体修改后再确认写入':'当前工作区没有待写入修改';
    byId('import-button').disabled=state.busy;
    for(const id of ['import-button','read-button','write-button'])byId(id).hidden=fontView;
    byId('footer-status').textContent=fontView?'字库文件在本浏览器检查；写入前需审阅具体预览':w.mode==='demo'?'演示工作区未连接任何实机':w.dirtyBytes?`${Number(w.dirtyBytes).toLocaleString('zh-CN')} 字节修改尚未写入设备`:'修改先保存在工作区';
    const progress=c.progress;
    byId('task-progress').hidden=!state.busy&&!progress;
    byId('task-progress-label').textContent=progress?.label||state.busyLabel||'正在处理';
    const total=Number(progress?.total||0),value=Number(progress?.value||0);
    byId('task-progress-count').textContent=total>0?`${Math.min(value,total).toLocaleString('zh-CN')} / ${total.toLocaleString('zh-CN')}`:'';
    const bar=byId('task-progress-bar');
    if(total>0){bar.max=total;bar.value=Math.max(0,Math.min(value,total));}else bar.removeAttribute('value');
    byId('cancel-button').disabled=!state.busy;
    const pageActions=byId('page-actions');
    pageActions.replaceChildren();
    if(state.view==='channels') {
      pageActions.append(button('新建信道表',()=>invoke('new-channels'),{iconName:'file',disabled:state.busy}),button('导出 CSV',()=>invoke('export',{format:'csv'}),{iconName:'table',disabled:state.busy||!hasWorkspace()}),
        button('编辑空信道',()=>invoke('add-channel'),{iconName:'plus',disabled:state.busy||!hasWorkspace()}));
    } else if(state.view==='si4732'||state.view==='bk1080') {
      const chip=state.view;
      pageActions.append(button('导出存台',()=>invoke('export',{format:'radio-csv',chip}),{iconName:'table',disabled:state.busy||!hasWorkspace()}),
        button('编辑空存台',()=>invoke('add-radio',{chip,band:state.radioBands[chip]==='all'?undefined:state.radioBands[chip]}),{iconName:'plus',disabled:state.busy||!hasWorkspace()}));
    } else if(state.view==='backup') {
      pageActions.append(button('载入写前快照',()=>invoke('restore-recovery'),{iconName:'clock',disabled:state.busy}),button('导入文件',importFile,{iconName:'import',disabled:state.busy}));
    } else if(state.view==='logs') {
      pageActions.append(button('重启设备',()=>invoke('reboot'),{iconName:'refresh',disabled:state.busy||!connected||!c.writable,title:'需要连接并核对目标设备；操作前另行确认'}),button('导出日志',()=>invoke('export',{format:'log'}),{iconName:'download',disabled:!model.logs.length}));
    }
  }

  function gridControlChange(control,run) {
    if(!control.isConnected)return false;
    if((state.inlineDraft||state.inlinePending)&&control.closest('.grid-panel')){
      const id=control.id,label=control.getAttribute('aria-label'),start=control.selectionStart,end=control.selectionEnd;
      return requestGridTransition({kind:'action',run:()=>{
        const result=run();
        const replacement=id?document.getElementById(id):[...host.querySelectorAll('select')].find(item=>item.getAttribute('aria-label')===label);
        replacement?.focus({preventScroll:true});if(replacement?.setSelectionRange&&start!=null)replacement.setSelectionRange(start,end);
        return result;
      }});
    }
    return run();
  }
  function searchField(id,placeholder,value,onInput) {
    const input=element('input',{id,type:'search',placeholder,value,autocomplete:'off','data-preserve-focus':'true'});
    input.addEventListener('input',()=>{const next=input.value;void gridControlChange(input,()=>onInput(next));});
    return element('label',{class:'search-field'},icon('search'),element('span',{class:'sr-only'},placeholder),input);
  }

  function selectControl(label,options,value,onChange,extra={}) {
    const inline=Boolean(extra['data-inline-value']||extra['data-inline-tone-kind']);
    const select=element('select',{class:'select-control','aria-label':label,value,...extra});
    for(const option of options)select.append(element('option',{value:option.value,selected:String(option.value)===String(value)},option.label));
    select.addEventListener('change',()=>{const next=select.value;if(inline)onChange(next);else void gridControlChange(select,()=>onChange(next));});
    return select;
  }

  function tableFooter({total,page,pageSize,onPage,onSize,totalSlots}) {
    const pages=Math.max(1,Math.ceil(total/pageSize));
    const start=total?page*pageSize+1:0,end=Math.min((page+1)*pageSize,total);
    return element('footer',{class:'table-footer'},element('span',{},`显示 ${start}–${end}，共 ${total} 条${totalSlots!=null&&totalSlots!==total?` · ${totalSlots} 个槽位`:''}`),
      element('div',{class:'pagination'},iconButton('chevronLeft','上一页',()=>onPage(Math.max(0,page-1)),page<=0),
        element('span',{class:'page-number'},`${page+1} / ${pages}`),iconButton('chevronRight','下一页',()=>onPage(Math.min(pages-1,page+1)),page>=pages-1),
        selectControl('每页记录数',[25,50,100].map(n=>({value:n,label:`${n} 条/页`})),pageSize,onSize,{class:'select-control page-size'})));
  }

  const commonChannelColumns=[['name','名称'],['rxMHz','接收 / MHz'],['txMHz','发射 / MHz（倒频前）'],['rxTone','接收亚音'],['txTone','发射亚音'],['mode','模式'],['power','功率'],['bandwidth','带宽'],['step','步进']];
  const detailedChannelColumns=[['scanList','扫描列表'],['reverse','倒频'],['busyLockout','繁忙禁发'],['squelch','静噪']];
  const targetKey=target=>target&&typeof target==='object'?JSON.stringify(Object.keys(target).sort().map(key=>[key,target[key]])):'';
  const cellKey=(target,key)=>`${targetKey(target)}:${key}`;
  const copyCellValue=value=>value&&typeof value==='object'?{...value}:String(value??'');
  function inlineRow(target) {
    const identity=targetKey(target);
    return [...model.channels,...model.vfos,...model.contacts,...Object.values(model.radio).flat()].find(row=>row.editTarget&&targetKey(row.editTarget)===identity);
  }
  function inlineField(row,key) { return Array.isArray(row?.editFields)?row.editFields.find(field=>field.key===key):null; }
  function inlineContext(draft) {
    return Boolean(draft&&!state.busy&&hasWorkspace()&&draft.workspaceId===model.workspace.id&&draft.revision===model.workspace.revision);
  }
  function inlineAllowed(row,field) {
    return Boolean(row?.editTarget&&field&&!field.disabled&&['text','select','tone'].includes(field.type)
      &&hasWorkspace()&&model.workspace.id&&Number.isSafeInteger(model.workspace.revision)&&!state.busy);
  }
  function inlineChanged(draft) { return Boolean(draft&&JSON.stringify(draft.value)!==JSON.stringify(draft.originalValue)); }
  function currentInline(draft) { return Boolean(draft&&state.inlineDraft===draft&&!draft.saving&&inlineContext(draft)); }
  function invalidateInline(message) {
    const hadDraft=Boolean(state.inlineDraft||state.inlinePending);
    if(state.inlinePending)state.inlinePending.invalidated=true;
    state.inlinePending=null;state.inlineDraft=null;
    if(hadDraft&&message)toast(message,'warning');
  }
  function syncInlineContext() {
    const draft=state.inlineDraft;if(!draft)return;
    const row=inlineRow(draft.target),field=inlineField(row,draft.key);
    if(inlineContext(draft)&&inlineAllowed(row,field))return;
    // The controller may synchronously publish the saved revision before its
    // Promise resolves. Keep the frozen editor until the acknowledgement is
    // checked; saving a value may itself remove the source from the table.
    if(state.inlinePending?.draft===draft&&!state.busy&&hasWorkspace()&&model.workspace.id===draft.workspaceId)return;
    invalidateInline('工作区或编辑条件已变化，未保存的单元格草稿已失效，请重新编辑。');
  }
  function registerInlineTable(view,rows,columns,pageSize) {
    const cells=[];
    rows.forEach((row,rowIndex)=>columns.forEach(([key])=>{
      const field=inlineField(row,key);
      if(inlineAllowed(row,field))cells.push({target:row.editTarget,key,rowIndex,identity:cellKey(row.editTarget,key)});
    }));
    inlineTables.set(view,{cells,pageSize});
  }
  function setInlinePage(view,page) {
    if(view==='channels')state.page=page;
    else if(view==='si4732'||view==='bk1080')state.radioPages[view]=page;
    else state.recordPages[view]=page;
  }
  function focusInline(part='value') {
    const input=part==='kind'?host.querySelector('[data-inline-tone-kind]'):host.querySelector('[data-inline-value]')
      ||host.querySelector('[data-inline-tone-value]:not(:disabled)')||host.querySelector('[data-inline-tone-kind]');
    input?.focus({preventScroll:true});input?.scrollIntoView?.({block:'nearest',inline:'nearest'});
  }
  function focusInlineCell(draft) {
    if(draft)[...host.querySelectorAll('button[data-edit-key]')].find(control=>control.dataset.cellIdentity===cellKey(draft.target,draft.key))?.focus({preventScroll:true});
  }
  function openInline(target,key,view=state.view) {
    const row=inlineRow(target),field=inlineField(row,key);
    if(!inlineAllowed(row,field)||state.inlinePending||state.view!==view)return false;
    const table=inlineTables.get(view),entry=table?.cells.find(cell=>cell.identity===cellKey(target,key));
    if(entry)setInlinePage(view,Math.floor(entry.rowIndex/table.pageSize));
    state.inlineDraft={id:++inlineEditId,target:{...target},key,view,label:field.label||key,value:copyCellValue(field.value),
      originalValue:copyCellValue(field.value),workspaceId:model.workspace.id,revision:model.workspace.revision,error:'',saving:false,composing:false};
    renderView();focusInline(field.type==='tone'?'kind':'value');return true;
  }
  function beginInline(target,key,view=state.view) {
    if(state.inlineDraft&&!state.inlinePending&&cellKey(state.inlineDraft.target,state.inlineDraft.key)===cellKey(target,key)){focusInline();return;}
    return requestGridTransition({kind:'cell',target:{...target},key,view});
  }
  function cancelInline(source=state.inlineDraft) {
    if(!source||source!==state.inlineDraft||state.inlinePending)return;
    state.inlineDraft=null;renderChrome();renderView();focusInlineCell(source);
  }
  function moveIntent(draft,direction,axis='cell') {
    const sequence=inlineTables.get(draft.view)?.cells||[],index=sequence.findIndex(cell=>cell.identity===cellKey(draft.target,draft.key));
    const candidates=direction>0?sequence.slice(index+1):sequence.slice(0,index).reverse();
    return {kind:'move',view:draft.view,candidates:axis==='row'?candidates.filter(cell=>cell.key===draft.key):candidates};
  }
  function performGridIntent(intent,source) {
    if(!intent||intent.kind==='close'){if(intent?.focus!==false)focusInlineCell(source);return true;}
    if(intent.kind==='action')return intent.run();
    if(intent.kind==='cell'||intent.kind==='stay')return openInline(intent.target,intent.key,intent.view);
    if(intent.kind==='move'){
      const table=inlineTables.get(intent.view),next=intent.candidates.map(candidate=>table?.cells.find(cell=>cell.identity===candidate.identity)).find(Boolean);
      if(next)return openInline(next.target,next.key,intent.view);
      focusInlineCell(source);return true;
    }
    return true;
  }
  function intentPriority(intent){return !intent||intent.kind==='close'?0:intent.kind==='stay'?1:2;}
  function requestGridTransition(intent={kind:'close'},source) {
    const pending=state.inlinePending,draft=state.inlineDraft;
    // Events from detached editors cannot submit a different, newer draft.
    if(source&&source!==draft&&source!==pending?.draft)return Promise.resolve(false);
    if(pending){
      if(intentPriority(intent)>=intentPriority(pending.nextIntent))pending.nextIntent=intent;
      return pending.promise;
    }
    if(!draft)return Promise.resolve(performGridIntent(intent));
    if(!inlineContext(draft))return Promise.resolve(false);
    if(draft.composing){draft.afterComposition=intent;return Promise.resolve(false);}
    if(!inlineChanged(draft)){
      state.inlineDraft=null;renderChrome();renderView();return Promise.resolve(performGridIntent(intent,draft));
    }
    const row=inlineRow(draft.target),field=inlineField(row,draft.key);
    if(!inlineAllowed(row,field)){syncInlineContext();renderView();return Promise.resolve(false);}
    const token={draft,invalidated:false,nextIntent:intent,view:state.view,promise:null};
    state.inlinePending=token;draft.saving=true;draft.error='';
    host.querySelectorAll('[data-inline-editor] input,[data-inline-editor] select').forEach(control=>{control.disabled=true;});
    updateGridStatus();
    token.promise=(async()=>{
      const response=await invoke('save-cell',{target:{...draft.target},key:draft.key,value:copyCellValue(draft.value),workspaceId:draft.workspaceId,revision:draft.revision},true);
      if(state.inlinePending!==token)return false;
      state.inlinePending=null;
      const result=response.result,ack=result&&typeof result==='object'&&result.workspaceId===model.workspace.id&&result.revision===model.workspace.revision;
      if(!response.ok){
        if(!token.invalidated&&inlineContext(draft)){
          draft.saving=false;draft.error=response.error||'保存未完成，请检查输入后重试。';state.inlineDraft=draft;
          renderChrome();renderView();focusInline();
        }else{state.inlineDraft=null;renderChrome();renderView();}
        return false;
      }
      state.inlineDraft=null;renderChrome();renderView();
      if(token.invalidated||state.busy||model.workspace.id!==draft.workspaceId||!ack||state.view!==token.view)return false;
      return performGridIntent(token.nextIntent,draft);
    })();
    return token.promise;
  }
  function saveInline({direction=0,axis='cell',stay=false}={},source=state.inlineDraft) {
    if(!source||source!==state.inlineDraft)return Promise.resolve(false);
    const intent=direction?moveIntent(source,direction,axis):stay?{kind:'stay',target:source.target,key:source.key,view:source.view}:{kind:'close'};
    return requestGridTransition(intent,source);
  }
  function changedInline(draft) {
    if(!currentInline(draft))return;
    draft.error='';host.querySelectorAll('[data-inline-editor] [aria-invalid]').forEach(control=>{control.removeAttribute('aria-invalid');control.setAttribute('aria-describedby','inline-cell-help');});updateGridStatus();
    // Keep the first edit's preview and undo entries usable before it has
    // become a workspace transaction. Both routes still flush and validate.
    byId('write-button').disabled=state.busy||!hasWorkspace()||(!Number(model.workspace.dirtyBytes||0)&&!inlineChanged(draft));
    const undo=host.querySelector('[data-grid-undo]');if(undo)undo.disabled=state.busy||(!model.workspace.canUndo&&!inlineChanged(draft));
  }
  function inlineEditor(draft,field) {
    const editor=element('form',{class:'inline-cell-editor','data-inline-editor':'true','data-edit-key':draft.key,
      'data-record-target':JSON.stringify(draft.target),'aria-label':`${field.label||field.key}行内编辑`});
    const common={class:'inline-input','data-preserve-focus':'true',disabled:draft.saving,autocomplete:'off',
      'aria-describedby':`inline-cell-help${draft.error?' inline-cell-error':''}`,'aria-invalid':draft.error?'true':null};
    if(field.type==='tone'){
      const tone=draft.value,kind=String(tone.kind??'0');
      const options=field.options?.length?field.options:[{value:'0',label:'关闭'},{value:'1',label:'CTCSS'},{value:'2',label:'DCS 正码'},{value:'3',label:'DCS 反码'},{value:'4',label:'U23'},{value:'5',label:'U24'}];
      const type=selectControl(`${field.label}类型`,options,kind,()=>{}, {...common,id:'inline-tone-kind','data-inline-tone-kind':'true'});
      const input=element('input',{...common,id:'inline-tone-value','data-inline-tone-value':'true',type:'text',value:String(tone.value??''),
        'aria-label':`${field.label}数值`,inputmode:kind==='1'?'decimal':'numeric',disabled:draft.saving||kind==='0'});
      type.addEventListener('change',()=>{
        if(!currentInline(draft)||!editor.isConnected)return;
        tone.kind=type.value;input.disabled=type.value==='0';input.inputMode=type.value==='1'?'decimal':'numeric';
        if(type.value==='0')tone.value='0';changedInline(draft);
        if(type.value==='0')void saveInline({stay:true},draft);else input.focus();
      });
      input.addEventListener('input',()=>{if(currentInline(draft)&&editor.isConnected){tone.value=input.value;changedInline(draft);}});
      editor.append(element('div',{class:'inline-tone-controls'},type,input));
    }else{
      let input;
      if(field.type==='select'){
        const options=[...(field.options||[])];
        if(!options.some(option=>String(option.value)===String(draft.value)))options.unshift({value:draft.value,label:`保留原值 ${draft.value}`});
        input=selectControl(field.label||field.key,options,draft.value,value=>{
          if(!currentInline(draft)||!editor.isConnected)return;draft.value=value;changedInline(draft);void saveInline({stay:true},draft);
        },{...common,id:'inline-cell-value','data-inline-value':'true'});
      }else input=element('input',{...common,id:'inline-cell-value','data-inline-value':'true',type:'text',value:draft.value,
        'aria-label':field.label||field.key,inputmode:field.inputMode,maxlength:field.maxLength,on:{input:event=>{
          if(currentInline(draft)&&editor.isConnected){draft.value=event.target.value;changedInline(draft);}
        }}});
      editor.append(input);
    }
    editor.addEventListener('compositionstart',()=>{if(currentInline(draft))draft.composing=true;});
    editor.addEventListener('compositionend',()=>{
      if(!currentInline(draft)||!editor.isConnected)return;draft.composing=false;
      const next=draft.afterComposition;delete draft.afterComposition;
      if(next){const timer=setTimeout(()=>{timers.delete(timer);if(currentInline(draft))void requestGridTransition(next,draft);},0);timers.add(timer);}
    });
    editor.addEventListener('focusout',event=>{
      if(renderDepth||!editor.isConnected||!currentInline(draft)||editor.contains(event.relatedTarget)
        ||event.relatedTarget?.closest?.('.grid-edit-actions')||event.relatedTarget?.closest?.('.grid-toolbar, .table-footer')?.contains(event.relatedTarget))return;
      // Pointer targets with data consequences are captured before blur. This
      // fallback handles leaving the grid with the keyboard or a blank click.
      void requestGridTransition({kind:'close',focus:false},draft);
    });
    editor.addEventListener('submit',event=>{event.preventDefault();void saveInline({},draft);});
    editor.addEventListener('keydown',event=>{
      if(event.isComposing||event.keyCode===229||!currentInline(draft))return;
      if(event.key==='Escape'){event.preventDefault();cancelInline(draft);}
      else if(event.key==='Enter'&&event.target.matches('[data-inline-value], [data-inline-tone-kind], [data-inline-tone-value]')){
        event.preventDefault();void saveInline({direction:event.shiftKey?-1:1,axis:'row'},draft);
      }else if(event.key==='Tab'&&(event.target.matches('[data-inline-value]')||event.target.matches('[data-inline-tone-value]')&&!event.shiftKey
        ||event.target.matches('[data-inline-tone-kind]')&&(event.shiftKey||String(draft.value.kind)==='0'))){
        event.preventDefault();void saveInline({direction:event.shiftKey?-1:1},draft);
      }
    });
    return editor;
  }
  function inlineCell(row,key,fallback,{className=''}={}) {
    const field=inlineField(row,key),cell=element('td',{class:className,'data-column':key});
    if(!row.editTarget||!field||!['text','select','tone'].includes(field.type)||field.disabled){cell.append(fallback);if(field?.help)cell.title=field.help;return cell;}
    const identity=cellKey(row.editTarget,key),draft=state.inlineDraft;
    cell.classList.add('inline-cell');
    if(draft&&identity===cellKey(draft.target,draft.key)&&state.view===draft.view){cell.classList.add('is-editing');cell.append(inlineEditor(draft,field));}
    else cell.append(element('button',{type:'button',class:'inline-cell-open','data-edit-key':key,'data-record-target':JSON.stringify(row.editTarget),
      'data-cell-identity':identity,disabled:!inlineAllowed(row,field),
      'aria-label':`编辑${field.label||key} · ${row.name||numberOf(row)}`,title:field.help||'点击编辑；修改只保存在本地工作区',
      on:{click:()=>beginInline(row.editTarget,key)}},field.display!==undefined?display(field.display,'—'):fallback));
    return cell;
  }
  function inlineHint() {
    const draft=state.inlineDraft||state.inlinePending?.draft,status=element('div',{class:'grid-edit-status inline-edit-hint','aria-label':'表格编辑状态'});
    if(!draft)return element('div',{class:'grid-edit-status inline-edit-hint'},element('span',{class:'grid-edit-message'},'本地编辑 · 点击输入 · Enter 下一行 · Tab 下一格 · Esc 取消'));
    const field=inlineField(inlineRow(draft.target),draft.key),kind=String(draft.value?.kind??'0');
    const help=field?.type==='tone'?kind==='0'?'关闭亚音':kind==='1'?'CTCSS：Hz，如 88.5':['2','3'].includes(kind)?'DCS：八进制，如 023':'U23 / U24：十进制原始值':field?.help||'输入后失焦保存；Enter 下一行，Tab 下一格';
    status.append(element('div',{class:'grid-edit-message'},element('strong',{},`${draft.label} · `),element('span',{id:'inline-cell-help',title:help},help),
      draft.error?element('span',{id:'inline-cell-error',class:'inline-cell-error','data-inline-error':'true',role:'alert',title:draft.error},draft.error):null));
    const saving=Boolean(state.inlinePending||draft.saving);
    const save=button(saving?'保存中':'保存',()=>saveInline({},draft),{small:true,tone:'primary',disabled:saving});save.dataset.inlineSave='true';
    const cancel=button('取消',()=>cancelInline(draft),{small:true,tone:'quiet',disabled:saving});cancel.dataset.inlineCancel='true';
    status.append(element('div',{class:'grid-edit-actions'},save,cancel));return status;
  }
  function updateGridStatus(){host.querySelector('.grid-edit-status')?.replaceWith(inlineHint());}
  function columnSwitch(view) {
    return element('div',{class:'column-switch',role:'group','aria-label':'表格列显示'},...['common','detailed'].map(mode=>element('button',{
      type:'button','data-column-mode':mode,'aria-pressed':String(state.columnMode[view]===mode),class:state.columnMode[view]===mode?'is-active':'',
      on:{click:()=>{state.columnMode[view]=mode;renderView();}}},mode==='common'?'常用列':'详细列')));
  }
  function revealInline() {
    const draft=state.inlineDraft;if(!draft||state.inlinePending)return;
    state.view=draft.view;
    if(draft.view==='channels'){state.query='';state.channelFilter='all';state.modeFilter='all';}
    else if(draft.view==='si4732'||draft.view==='bk1080'){state.radioQueries[draft.view]='';state.radioBands[draft.view]='all';}
    else state.recordQueries[draft.view]='';
    if(Object.hasOwn(state.columnMode,draft.view)&&detailedChannelColumns.some(([key])=>key===draft.key))state.columnMode[draft.view]='detailed';
    render();
    const table=inlineTables.get(draft.view),entry=table?.cells.find(cell=>cell.identity===cellKey(draft.target,draft.key));
    if(entry){setInlinePage(draft.view,Math.floor(entry.rowIndex/table.pageSize));renderView();focusInline();}
    void invoke('navigate',{view:draft.view});
  }
  function hiddenInlineDraft() {
    const draft=state.inlineDraft;if(!draft||host.querySelector('[data-inline-editor]'))return;
    let status=host.querySelector('.grid-edit-status');
    if(!status){status=inlineHint();host.prepend(status);}
    status.setAttribute('aria-label','保留的单元格草稿');
    status.querySelector('.grid-edit-actions')?.prepend(button('返回编辑位置',revealInline,{small:true,disabled:draft.saving}));
  }

  function renderChannels() {
    if(!hasWorkspace())return element('section',{class:'panel grid-panel'},element('div',{class:'grid-toolbar'},element('div',{class:'grid-action-row'},pageActionsNode)),emptyState());
    const all=model.channels||[];
    let rows=all.filter(row=>state.channelFilter==='all'||(state.channelFilter==='active'?active(row):!active(row)));
    if(state.modeFilter!=='all')rows=rows.filter(row=>String(row.mode)===state.modeFilter);
    const query=state.query.trim().toLowerCase();
    if(query)rows=rows.filter(row=>[row.name,row.rxMHz,row.txMHz,row.mode,numberOf(row)].some(v=>String(v??'').toLowerCase().includes(query)));
    const {key,direction}=state.sort;
    rows=[...rows].sort((a,b)=>{
      const av=key==='number'?numberOf(a):a[key],bv=key==='number'?numberOf(b):b[key];
      if(key==='number'||key==='rxMHz'||key==='txMHz')return ((Number(av)||0)-(Number(bv)||0))*direction;
      return String(av??'').localeCompare(String(bv??''),'zh-CN')*direction;
    });
    state.page=Math.min(state.page,Math.max(0,Math.ceil(rows.length/state.pageSize)-1));
    const visible=rows.slice(state.page*state.pageSize,(state.page+1)*state.pageSize);
    const columns=[['number','编号'],...commonChannelColumns.map(([key,label])=>[key,key==='name'?'信道名称':label]),...(state.columnMode.channels==='detailed'?detailedChannelColumns:[])];
    registerInlineTable('channels',rows,columns,state.pageSize);
    const panel=element('section',{class:'panel grid-panel'}),toolbar=element('div',{class:'grid-toolbar'});
    const modes=[...new Set(all.filter(active).map(row=>row.mode).filter(Boolean))];
    toolbar.append(element('div',{class:'grid-search-row'},
      element('div',{class:'toolbar-left'},searchField('channel-search','搜索名称、频率或编号',state.query,value=>{state.query=value;state.page=0;renderView();})),
      element('div',{class:'toolbar-right'},
        selectControl('信道使用状态',[{value:'active',label:'已使用信道'},{value:'all',label:'所有信道'},{value:'empty',label:'空信道'}],state.channelFilter,value=>{state.channelFilter=value;state.page=0;renderView();}),
        selectControl('调制模式',[{value:'all',label:'全部模式'},...modes.map(mode=>({value:mode,label:mode}))],state.modeFilter,value=>{state.modeFilter=value;state.page=0;renderView();}),columnSwitch('channels'))));
    const selectedVisible=visible.filter(row=>state.selected.has(row.index)).length,selectedFiltered=rows.filter(row=>state.selected.has(row.index)).length;
    const hiddenSelection=state.selected.size-selectedVisible;
    const noSelection=state.busy||!state.selected.size;
    const more=element('details',{class:'grid-more-actions'},element('summary',{},'更多'),element('div',{class:'grid-more-menu'},
      button('移动',()=>invoke('channel-tool',{operation:'move',indexes:[...state.selected]}),{small:true,disabled:noSelection}),
      button('排序存储',()=>invoke('channel-tool',{operation:'sort',indexes:[...state.selected]}),{small:true,disabled:noSelection}),
      button('按步进生成',()=>invoke('channel-tool',{operation:'generate',indexes:[...state.selected]}),{small:true,disabled:state.busy}),
      button('选择全部筛选结果',()=>{for(const row of rows)state.selected.add(row.index);renderView();},{small:true,disabled:state.busy||!rows.length||rows.every(row=>state.selected.has(row.index))}),
      button('取消选择',()=>{state.selected.clear();renderView();},{small:true,disabled:noSelection}),
      button('取消不可见选择',()=>{const shown=new Set(visible.map(row=>row.index));for(const index of state.selected)if(!shown.has(index))state.selected.delete(index);renderView();},{small:true,disabled:state.busy||!hiddenSelection})));
    const undo=button('撤销',()=>invoke('undo'),{small:true,disabled:state.busy||(!model.workspace.canUndo&&!inlineChanged(state.inlineDraft))});undo.dataset.gridUndo='true';
    toolbar.append(element('div',{class:'grid-action-row'},pageActionsNode,
      button('复制',()=>invoke('copy-channels',{indexes:[...state.selected]}),{small:true,disabled:noSelection}),
      button('剪切',()=>invoke('copy-channels',{indexes:[...state.selected],cut:true}),{small:true,disabled:noSelection}),
      button(`粘贴${model.workspace.clipboardCount?` ${model.workspace.clipboardCount} 个信道`:''}`,()=>invoke('channel-tool',{operation:'paste',indexes:[...state.selected]}),{small:true,disabled:state.busy||!model.workspace.clipboardCount}),
      button('批量参数',()=>invoke('channel-tool',{operation:'batch',indexes:[...state.selected]}),{small:true,disabled:noSelection}),
      button('清空所选',()=>invoke('delete-channels',{indexes:[...state.selected]}),{tone:'danger-outline',small:true,iconName:'trash',disabled:noSelection}),
      undo,
      button('重做',()=>invoke('redo'),{small:true,disabled:state.busy||!model.workspace.canRedo}),more,
      element('span',{class:'grid-selection-summary',role:'status','aria-label':'所选信道范围',title:hiddenSelection?'批量操作包括其他页和筛选外的记录。':'批量操作作用于全部已选信道。'},
        `已选择 ${state.selected.size} 个信道 · 当前页 ${selectedVisible} · 其他页 ${selectedFiltered-selectedVisible} · 筛选外 ${state.selected.size-selectedFiltered}`)));
    panel.append(toolbar);
    const pageChecked=visible.length>0&&visible.every(row=>state.selected.has(row.index));
    const selectAll=element('input',{type:'checkbox',checked:pageChecked,disabled:state.busy,indeterminate:!pageChecked&&visible.some(row=>state.selected.has(row.index)),'aria-label':'选择本页所有信道',on:{change:event=>{
      visible.forEach(row=>event.target.checked?state.selected.add(row.index):state.selected.delete(row.index));renderView();
    }}});
    const head=element('tr',{},element('th',{class:'cell-check',scope:'col','data-column':'selection'},selectAll));
    for(const [field,label]of columns)head.append(element('th',{scope:'col','data-column':field,class:field==='number'?'cell-number':''},element('button',{type:'button',class:`table-sort${state.sort.key===field?' is-sorted':''}`,title:`按${label}排序`,on:{click:()=>{
      state.sort={key:field,direction:state.sort.key===field?-state.sort.direction:1};renderView();
    }}},label,icon('sort'))));
    head.append(element('th',{scope:'col',class:'cell-actions','data-column':'actions'},element('span',{class:'sr-only'},'操作')));
    const body=element('tbody');
    for(const row of visible){
      const tr=element('tr',{class:[state.selected.has(row.index)?'is-selected':'',!active(row)?'is-empty':'',row.modified?'is-modified':''].filter(Boolean).join(' ')});
      tr.append(element('td',{class:'cell-check','data-column':'selection'},element('input',{type:'checkbox',checked:state.selected.has(row.index),disabled:state.busy,'aria-label':`选择信道 ${numberOf(row)}`,on:{change:event=>{event.target.checked?state.selected.add(row.index):state.selected.delete(row.index);renderView();}}})));
      for(const [key]of columns){
        const className=key==='number'?'cell-number mono':key==='name'?'cell-name':['rxMHz','txMHz'].includes(key)?'cell-frequency':'';
        const fallback=key==='number'?numberOf(row):key==='name'?active(row)?display(row.name,'未命名'):element('span',{class:'empty-value'},'空信道')
          :active(row)?key==='mode'?pill(display(row.mode),'blue'):display(row[key]):'—';
        tr.append(inlineCell(row,key,fallback,{className}));
      }
      tr.append(element('td',{class:'cell-actions','data-column':'actions'},iconButton('edit',`编辑信道 ${numberOf(row)}`,()=>invoke('edit-channel',{record:row,index:row.index}),state.busy)));
      body.append(tr);
    }
    panel.append(element('div',{class:'table-wrap inline-table-wrap','data-inline-table':'channels'},element('table',{class:`data-table inline-data-table channel-data-table${state.columnMode.channels==='detailed'?' is-detailed':''}`,'data-grid-kind':'channels'},element('thead',{},head),body)));
    if(!visible.length)panel.append(element('div',{class:'no-matches'},query?'没有匹配的信道，请调整搜索条件。':'当前筛选没有记录，可切换为所有信道。'));
    panel.append(inlineHint(),tableFooter({total:rows.length,page:state.page,pageSize:state.pageSize,totalSlots:all.length,onPage:value=>{state.page=value;renderView();},onSize:value=>{state.pageSize=Number(value);state.page=0;renderView();}}));
    return panel;
  }

  function renderRadio(chip) {
    if(!hasWorkspace())return element('section',{class:'panel grid-panel'},element('div',{class:'grid-toolbar'},element('div',{class:'grid-action-row'},pageActionsNode)),emptyState({iconName:'radio',title:'载入广播存台数据',message:'导入备份或读取设备后编辑存台。'}));
    const all=model.radio?.[chip]||[];
    const bands=[...new Set(all.map(row=>row.band).filter(Boolean))];
    let rows=all;
    if(state.radioBands[chip]!=='all')rows=rows.filter(row=>String(row.band)===state.radioBands[chip]);
    const query=state.radioQueries[chip].trim().toLowerCase();
    if(query)rows=rows.filter(row=>[row.name,row.frequency,row.band,row.mode,numberOf(row)].some(value=>String(value??'').toLowerCase().includes(query)));
    const pageSize=state.pageSize;
    state.radioPages[chip]=Math.min(state.radioPages[chip],Math.max(0,Math.ceil(rows.length/pageSize)-1));
    const page=state.radioPages[chip],visible=rows.slice(page*pageSize,(page+1)*pageSize);
    registerInlineTable(chip,rows,[['frequency'],['mode'],...(chip==='si4732'?[['bfo']]:[])],pageSize);
    const panel=element('section',{class:'panel radio-panel grid-panel'});
    panel.append(element('div',{class:'grid-toolbar'},element('div',{class:'grid-search-row'},
      element('div',{class:'chip-tabs'},...['si4732','bk1080'].map(name=>element('button',{type:'button',class:`chip-tab${chip===name?' is-active':''}`,on:{click:()=>navigate(name)}},name==='si4732'?'Si4732':'BK1080'))),
      searchField(`radio-search-${chip}`,'搜索存台、频率或波段',state.radioQueries[chip],value=>{state.radioQueries[chip]=value;state.radioPages[chip]=0;renderView();}),
      selectControl('广播波段',[{value:'all',label:'全部波段'},...bands.map(band=>({value:band,label:String(band).toUpperCase()}))],state.radioBands[chip],value=>{state.radioBands[chip]=value;state.radioPages[chip]=0;renderView();})),
      element('div',{class:'grid-action-row'},pageActionsNode,element('span',{class:'toolbar-count'},`${all.filter(active).length} 个有效记录`))));
    const headings=[['number','编号'],['band','波段'],['name','名称'],['frequency','频率'],['mode','模式'],...(chip==='si4732'?[['bfo','BFO / Hz']]:[]),['status','状态'],['actions','操作']];
    const head=element('tr',{},...headings.map(([key,label],index)=>element('th',{scope:'col','data-column':key,class:index===0?'cell-number':''},label)));
    const body=element('tbody');
    for(const row of visible){
      const isVfo=row.is_vfo===true||String(row.number).toLowerCase()==='vfo';
      const tr=element('tr',{class:[!active(row)?'is-empty':'',row.modified?'is-modified':''].filter(Boolean).join(' ')});
      tr.append(element('td',{class:'cell-number mono','data-column':'number'},isVfo?'VFO':numberOf(row)),element('td',{'data-column':'band'},pill(display(row.band).toUpperCase(),'blue')),
        element('td',{class:'cell-name','data-column':'name'},display(row.name,isVfo?'当前频率':'—')),inlineCell(row,'frequency',active(row)?display(row.frequency):'—',{className:'cell-frequency'}),inlineCell(row,'mode',active(row)?display(row.mode):'—'));
      if(chip==='si4732')tr.append(inlineCell(row,'bfo',active(row)?display(row.bfo):'—',{className:'mono'}));
      tr.append(element('td',{'data-column':'status'},pill(active(row)?(isVfo?'VFO':'已保存'):'空槽',active(row)?'green':'outline')),
        element('td',{class:'cell-actions','data-column':'actions'},iconButton('edit',`编辑 ${String(row.band||'')} ${isVfo?'VFO':`存台 ${numberOf(row)}`}`,()=>invoke('edit-radio',{chip,record:row,index:row.index}),state.busy)));
      body.append(tr);
    }
    panel.append(element('div',{class:'table-wrap inline-table-wrap','data-inline-table':chip},element('table',{class:'data-table inline-data-table','data-grid-kind':chip},element('thead',{},head),body)));
    if(!visible.length)panel.append(element('div',{class:'no-matches'},all.length?'没有匹配的存台。':'当前工作区尚未载入这一接收芯片的存台区域。'));
    panel.append(inlineHint(),tableFooter({total:rows.length,page,pageSize,onPage:value=>{state.radioPages[chip]=value;renderView();},onSize:value=>{state.pageSize=Number(value);state.radioPages[chip]=0;renderView();}}));
    return panel;
  }

  function buildFields(fields,record={},prefix='field',draft={}) {
    const grid=element('div',{class:'form-grid'});
    let section='';
    fields.forEach((field,index)=>{
      if(field.section&&field.section!==section){section=field.section;grid.append(element('div',{class:'field-section'},section));}
      const id=`${prefix}-${index}`;
      const value=Object.hasOwn(draft,field.key)?draft[field.key]:(field.value!==undefined?field.value:record[field.key]);
      const box=element('div',{class:'form-field'});
      if(field.type==='textarea')box.style.gridColumn='1 / -1';
      const label=element('label',{class:'form-label',for:id},field.label||field.key,field.required?element('span',{class:'required','aria-hidden':'true'},'*'):null);
      const common={id,name:field.key,'data-field-key':field.key,'data-field-type':field.type||'text',disabled:Boolean(field.disabled),readOnly:Boolean(field.readonly),required:Boolean(field.required),'aria-describedby':field.help?`${id}-help`:null};
      let input;
      if(field.type==='action') {
        input=button(String(field.value||field.label||'打开'),()=>invoke(field.action),{tone:'outline',iconName:'edit',disabled:state.busy||Boolean(field.disabled||field.readonly)||!field.action});
        input.dataset.skipSubmit='true';input.dataset.action=field.action||'';
        box.append(label,input);
      } else if(field.type==='checkbox') {
        input=element('input',{...common,type:'checkbox',checked:Boolean(value),disabled:Boolean(field.disabled||field.readonly)});
        box.append(element('div',{class:'checkbox-field'},input,element('label',{for:id},field.label||field.key)));
      } else {
        box.append(label);
        if(field.type==='select') {
          input=element('select',{...common,class:'field-control select-control',disabled:Boolean(field.disabled||field.readonly)});
          const options=field.options||[];
          if(value!==undefined&&!options.some(option=>String(option.value)===String(value)))input.append(element('option',{value,selected:true},`保留原值 ${value}`));
          for(const option of options)input.append(element('option',{value:option.value,selected:String(option.value)===String(value),disabled:Boolean(option.disabled)},option.label??String(option.value)));
        } else if(field.type==='textarea')input=element('textarea',{...common,class:'field-control',rows:field.rows||4,placeholder:field.placeholder||'',value:display(value,''),maxlength:field.maxLength});
        else input=element('input',{...common,class:'field-control',type:field.type==='number'?'number':'text',value:display(value,''),placeholder:field.placeholder||'',min:field.min,max:field.max,step:field.step,pattern:field.pattern,maxlength:field.maxLength,autocomplete:'off',inputmode:field.type==='number'?'decimal':field.inputMode||field.inputmode});
        if(field.unit)box.append(element('div',{class:'field-unit'},input,element('span',{},field.unit)));else box.append(input);
      }
      if(field.readonly||field.disabled)input.dataset.skipSubmit='true';
      if(prefix.startsWith('live-'))input.dataset.preserveFocus='true';
      if(field.help)box.append(element('p',{class:'field-help',id:`${id}-help`},field.help));
      grid.append(box);
    });
    return grid;
  }

  function collectFields(form,{includeReadOnly=false}={}) {
    const values={};
    form.querySelectorAll('[data-field-key]').forEach(input=>{
      if(!includeReadOnly&&input.dataset.skipSubmit==='true')return;
      values[input.dataset.fieldKey]=input.dataset.fieldType==='checkbox'?input.checked:input.value;
    });
    return values;
  }

  function renderSettings() {
    const groups=model.settingsGroups||[];
    if(!hasWorkspace()||!groups.length)return element('section',{class:'panel'},emptyState({iconName:'sliders',title:hasWorkspace()?'尚未载入设置区域':'载入设备设置',message:'读取设备或导入备份后，显示对应 K10 Pro 布局的设置。未确认的字段不会被自动改写。',actions:!hasWorkspace()}));
    if(!groups.some(group=>group.id===state.settingsGroup))state.settingsGroup=groups[0].id;
    const current=groups.find(group=>group.id===state.settingsGroup);
    const layout=element('div',{class:'settings-layout'});
    const navigation=element('nav',{class:'settings-navigation','aria-label':'设置分组'});
    for(const group of groups)navigation.append(element('button',{type:'button',class:`settings-nav-button${group.id===current.id?' is-active':''}`,'aria-current':group.id===current.id?'page':null,on:{click:()=>{state.settingsGroup=group.id;state.settingsQuery='';renderView();}}},element('span',{},group.title||group.id),element('small',{},(group.fields||[]).length)));
    layout.append(navigation);
    const panel=element('section',{class:'panel'});
    panel.append(element('header',{class:'settings-header'},element('h2',{},current.title||current.id),current.description?element('p',{},current.description):null));
    const form=element('form',{class:'settings-form'});
    const query=state.settingsQuery.trim().toLowerCase();
    const fields=(current.fields||[]).filter(field=>!query||[field.key,field.label,field.help].some(value=>String(value||'').toLowerCase().includes(query)));
    form.append(searchField('settings-search','在本组查找设置',state.settingsQuery,value=>{state.settingsQuery=value;renderView();}));
    form.firstElementChild.classList.add('settings-search');
    if(current.warning)form.append(element('div',{class:'setting-warning'},current.warning));
    form.append(buildFields(fields,{},`settings-${current.id}`,state.settingsDrafts.get(current.id)||{}));
    if(!fields.length)form.append(element('div',{class:'no-matches'},'本组没有匹配的设置。'));
    const error=element('div',{class:'form-error',hidden:true,role:'alert'});
    const save=element('button',{type:'submit',class:'button button-primary','data-mutation':'true',disabled:state.busy||!fields.some(field=>field.type!=='action'&&!field.readonly&&!field.disabled),hidden:fields.length>0&&fields.every(field=>field.type==='action')},icon('check'),element('span',{},'应用到工作区'));
    form.append(error,element('div',{class:'form-actions'},element('span',{class:'field-help'},'应用后仍需在写入预览中确认设备写入'),save));
    form.addEventListener('input',()=>state.settingsDrafts.set(current.id,{...(state.settingsDrafts.get(current.id)||{}),...collectFields(form)}));
    form.addEventListener('change',()=>state.settingsDrafts.set(current.id,{...(state.settingsDrafts.get(current.id)||{}),...collectFields(form)}));
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(state.busy||!form.reportValidity())return;
      save.disabled=true;error.hidden=true;
      const values={...(state.settingsDrafts.get(current.id)||{}),...collectFields(form)};
      const result=await invoke('save-settings',{groupId:current.id,values});
      if(result.ok){state.settingsDrafts.delete(current.id);renderView();}
      else{error.textContent=result.error||'设置未应用，请检查输入。';error.hidden=false;save.disabled=false;}
    });
    panel.append(form);layout.append(panel);return layout;
  }

  function renderScans() {
    if(!hasWorkspace()||!model.scans.length)return element('section',{class:'panel'},emptyState({iconName:'scan',title:'载入扫描列表',message:'在普通信道的基础上组织扫描成员和优先信道。',actions:!hasWorkspace()}));
    const grid=element('section',{class:'scan-grid','aria-label':'扫描列表'});
    for(const row of model.scans){
      const members=Array.isArray(row.channels)?row.channels:[];
      grid.append(element('article',{class:'scan-card'},
        element('div',{class:'scan-heading'},element('div',{},element('span',{class:'scan-icon'},icon('scan')),element('h3',{},row.name||`扫描列表 ${numberOf(row)}`)),iconButton('edit',`编辑扫描列表 ${numberOf(row)}`,()=>invoke('edit-scan',{record:row,index:row.index}),state.busy)),
        element('div',{class:'scan-meta'},element('span',{},`${members.length} 个成员`),row.modified?pill('已修改','amber'):element('span',{},`列表 ${numberOf(row)}`)),
        element('div',{class:'scan-members'},members.length?[...members.slice(0,12).map(member=>element('span',{class:'scan-member'},`CH ${member}`)),members.length>12?element('span',{class:'scan-member'},`+${members.length-12}`):null]:element('span',{class:'field-help'},'尚未分配信道')),
        element('div',{class:'scan-priority'},element('span',{},`优先 1：${display(row.priority1,'无')}`),element('span',{},`优先 2：${display(row.priority2,'无')}`))));
    }
    return grid;
  }

  function renderRecords(view) {
    const configs={
      vfo:{key:'vfos',kind:'vfo',icon:'sliders',columns:[['band','频段'],['side','VFO'],...commonChannelColumns,...(state.columnMode.vfo==='detailed'?detailedChannelColumns:[])]},
      contacts:{key:'contacts',kind:'contact',icon:'contacts',columns:[['number','编号'],['type','信令类型'],['name','名称'],['code','信令编码']]},
      messages:{key:'messages',kind:'message',icon:'message',columns:[['number','编号'],['name','名称 / 用途'],['text','文本内容']]},
    };
    const config=configs[view],all=model[config.key]||[];
    if(!hasWorkspace()||!all.length)return element('section',{class:'panel grid-panel'},element('div',{class:'grid-toolbar'},element('div',{class:'grid-action-row'},pageActionsNode)),emptyState({iconName:config.icon,title:hasWorkspace()?'当前区域尚未载入':`载入${VIEW_META[view][0]}`,message:'读取设备或导入备份后编辑。',actions:!hasWorkspace()}));
    const query=state.recordQueries[view].trim().toLowerCase();
    const rows=query?all.filter(row=>config.columns.some(([key])=>String(key==='number'?numberOf(row):row[key]??'').toLowerCase().includes(query))):all;
    const size=state.pageSize;
    state.recordPages[view]=Math.min(state.recordPages[view],Math.max(0,Math.ceil(rows.length/size)-1));
    const page=state.recordPages[view],visible=rows.slice(page*size,(page+1)*size);
    registerInlineTable(view,rows,config.columns,size);
    const panel=element('section',{class:'panel grid-panel'});
    panel.append(element('div',{class:'grid-toolbar'},element('div',{class:'grid-search-row'},searchField(`records-search-${view}`,'搜索名称、编号或内容',state.recordQueries[view],value=>{state.recordQueries[view]=value;state.recordPages[view]=0;renderView();}),
      element('span',{class:'toolbar-count'},`${all.length} 个记录槽位`),view==='vfo'?columnSwitch('vfo'):null),
      pageActionsNode.childElementCount?element('div',{class:'grid-action-row'},pageActionsNode):null));
    const table=element('table',{class:`data-table${view!=='messages'?' inline-data-table':''}${view==='vfo'&&state.columnMode.vfo==='detailed'?' is-detailed':''}`,'data-grid-kind':view}),body=element('tbody');
    table.append(element('thead',{},element('tr',{},...config.columns.map(([key,label],index)=>element('th',{scope:'col','data-column':key,class:index===0?'cell-number':''},label)),element('th',{scope:'col','data-column':'actions'},'操作'))));
    for(const row of visible){
      const tr=element('tr',{class:[!active(row)?'is-empty':'',row.modified?'is-modified':''].filter(Boolean).join(' ')});
      for(const[key]of config.columns){
        const value=key==='number'?numberOf(row):row[key];
        const cell=inlineCell(row,key,display(value),{className:key==='rxMHz'||key==='txMHz'?'cell-frequency':key==='number'||key==='band'?'cell-number mono':key==='code'?'mono':key==='name'?'cell-name':''});
        if(key==='text'){cell.style.whiteSpace='normal';cell.style.minWidth='230px';cell.style.maxWidth='560px';cell.style.overflowWrap='anywhere';}
        tr.append(cell);
      }
      tr.append(element('td',{class:'cell-actions','data-column':'actions'},iconButton('edit',`编辑记录 ${numberOf(row)}`,()=>invoke('edit-record',{kind:config.kind,record:row,index:row.index}),state.busy)));
      body.append(tr);
    }
    table.append(body);
    panel.append(element('div',{class:`table-wrap${view!=='messages'?' inline-table-wrap':''}`,'data-inline-table':view},table));
    if(!visible.length)panel.append(element('div',{class:'no-matches'},'没有匹配的记录。'));
    if(view!=='messages')panel.append(inlineHint());
    panel.append(tableFooter({total:rows.length,page,pageSize:size,onPage:value=>{state.recordPages[view]=value;renderView();},onSize:value=>{state.pageSize=Number(value);state.recordPages[view]=0;renderView();}}));
    return panel;
  }

  function diffTable(changes,{limit=200}={}) {
    const table=element('table',{class:'data-table'},element('thead',{},element('tr',{},...['地址','区域 / 记录','长度','修改前','修改后'].map(title=>element('th',{scope:'col'},title)))));
    const body=element('tbody');
    for(const change of changes.slice(0,limit))body.append(element('tr',{},element('td',{class:'mono'},address(change.address)),
      element('td',{},element('div',{class:'cell-name'},display(change.label,change.region||'数据区')),change.label&&change.region?element('div',{class:'field-help'},change.region):null),
      element('td',{class:'mono'},`${display(change.length)} B`),byteCell(change.before,'before'),byteCell(change.after,'after')));
    table.append(body);
    return element('div',{class:'table-wrap'},table,changes.length>limit?element('div',{class:'notice-line'},icon('info'),`当前显示前 ${limit} 项，共 ${changes.length} 项；导出项目可保留完整修改。`):null);
  }

  function renderLive() {
    const fragment=document.createDocumentFragment(),live=model.live||{},preview=live.preview;
    fragment.append(element('div',{class:'info-banner'},icon('broadcast'),element('span',{},live.reason||'可离线预览消息；连接并认证后才能向设备提交实时指令。')));
    const grid=element('div',{class:'live-grid'}),messageForm=element('form',{class:'panel live-panel','aria-label':'APRS 消息'});
    messageForm.append(element('div',{class:'subsection-heading'},element('div',{},element('h2',{},'发送消息'),element('p',{},'确认呼号与最终正文后，使用设备当前 APRS 发射配置发送一次。')),
      button('从工作区填入',()=>{Object.assign(state.aprsDraft,live.defaults||{});renderView();},{small:true,disabled:state.busy||!Object.keys(live.defaults||{}).length})),
      buildFields([
        {key:'source',label:'本机呼号',required:true,maxLength:6},{key:'sourceSsid',label:'本机 SSID',type:'number',min:0,max:15,step:1,required:true},
        {key:'destination',label:'AX.25 目标呼号',required:true,maxLength:6},{key:'destinationSsid',label:'目标 SSID',type:'number',min:0,max:15,step:1,required:true},
        {key:'addressee',label:'消息收件人',required:true,maxLength:9,help:'最多 9 个字母、数字或连字符，可包含 SSID。'},
        {key:'path',label:'转发路径',maxLength:30,help:'最多 30 个 ASCII 字符；以逗号或空格分隔。'},
        {key:'text',label:'消息正文',type:'textarea',required:true,help:'K8 App 使用可打印 ASCII，移除 |、~、{，再保留前 67 字符。最终内容会在预览中列出。'},
      ],state.aprsDraft,'live-message'));
    const reviewBox=element('div',{class:'live-preview','aria-live':'polite'}),send=button('发送一次',async()=>{
      if(state.busy||!confirmed.checked||!isCurrentPreview())return;
      const result=await invoke('send-aprs',{previewId:preview.id,values:collectFields(messageForm)});
      if(!result.ok)confirmed.checked=false;
    },{tone:'primary',iconName:'upload',disabled:true});
    const confirmed=element('input',{type:'checkbox',id:'live-send-confirm'});
    const isCurrentPreview=()=>Boolean(preview&&Object.entries(preview.input||{}).every(([key,value])=>
      ['sourceSsid','destinationSsid'].includes(key)?String(state.aprsDraft[key]).trim()!==''&&Number(state.aprsDraft[key])===Number(value):String(state.aprsDraft[key])===String(value)));
    function refreshPreview(){
      const current=isCurrentPreview();reviewBox.replaceChildren();
      if(current){
        reviewBox.append(element('h3',{},'本次发送预览'),element('p',{},`${preview.source}-${preview.sourceSsid} → ${preview.destination}-${preview.destinationSsid} · ${preview.length} B`),
          element('p',{class:'field-help'},`最终路径：${preview.digipeaters?.length?preview.digipeaters.map(item=>`${item.callsign}-${item.ssid}`).join(' → '):'直达（无转发路径）'}`),
          element('pre',{class:'live-message-preview'},preview.information),
          ...(preview.warnings||[]).map(warning=>element('p',{class:'field-help'},warning)),
          element('details',{},element('summary',{},'查看含 FCS 的 AX.25 帧'),element('code',{class:'live-hex'},preview.packetHex)),
          element('p',{class:'field-help'},'设备接受请求不代表接收方收到。不会自动重发。'));
      }else reviewBox.append(element('p',{class:'field-help'},'先生成预览。修改正文、呼号或路径后，需重新生成。'));
      send.disabled=state.busy||!current||!preview?.normalizedText?.trim()||!confirmed.checked||!live.canOperate||!live.previewForCurrentSession;
    }
    confirmed.addEventListener('change',refreshPreview);
    messageForm.addEventListener('input',event=>{if(event.target.dataset.fieldKey){Object.assign(state.aprsDraft,collectFields(messageForm));confirmed.checked=false;refreshPreview();}});
    messageForm.addEventListener('change',event=>{if(event.target.dataset.fieldKey){Object.assign(state.aprsDraft,collectFields(messageForm));confirmed.checked=false;refreshPreview();}});
    const previewButton=element('button',{type:'submit',class:'button button-outline',disabled:state.busy},'生成发送预览');
    messageForm.addEventListener('submit',event=>{event.preventDefault();if(state.busy||!messageForm.reportValidity())return;Object.assign(state.aprsDraft,collectFields(messageForm));void invoke('preview-aprs',{values:{...state.aprsDraft}});});
    messageForm.append(reviewBox,element('label',{class:'preview-confirm',for:confirmed.id},confirmed,element('span',{},'确认向当前设备提交这条消息的发送请求。')),
      element('div',{class:'toolbar live-actions'},previewButton,send));refreshPreview();

    const locationForm=element('form',{class:'panel live-panel','aria-label':'一次性位置同步'});
    locationForm.append(element('h2',{},'一次性位置同步'),element('p',{class:'field-help'},'将坐标与当前 UTC 时间交给设备。此操作更新认证挑战值；继续写入配置前需重新认证（若有密码）并读取配置。'),
      buildFields([{key:'latitude',label:'纬度 / 十进制度',type:'number',min:-90,max:90,step:'any',required:true},
        {key:'longitude',label:'经度 / 十进制度',type:'number',min:-180,max:180,step:'any',required:true},
        {key:'altitudeMeters',label:'海拔 / m',type:'number',min:-2147483648,max:2147483647,step:'any',required:true}],state.locationDraft,'live-location'));
    locationForm.addEventListener('input',()=>Object.assign(state.locationDraft,collectFields(locationForm)));
    const locationConfirmed=element('input',{type:'checkbox',id:'live-location-confirm',required:true});
    const sync=element('button',{type:'submit',class:'button button-primary',disabled:state.busy||!live.canOperate},'同步一次位置与时间');
    locationForm.append(button('读取浏览器当前位置',async()=>{
      const result=await invoke('locate-browser');
      if(result.ok){const p=result.result;Object.assign(state.locationDraft,{latitude:String(p.latitude),longitude:String(p.longitude),altitudeMeters:String(p.altitudeMeters)});
        state.locationNote=`浏览器报告水平精度约 ${Math.round(p.accuracyMeters)} m。${p.altitudeUnavailable?'未提供海拔，当前填 0 m；可手工修改。':''} 尚未发送给设备。`;renderView();}
    },{small:true,disabled:state.busy||!live.canLocate}),
      element('p',{class:'field-help'},state.locationNote||'可手工输入坐标，或点击上方按钮申请一次浏览器定位；不会持续跟踪。'),
      element('label',{class:'preview-confirm',for:locationConfirmed.id},locationConfirmed,element('span',{},'确认同步以上位置和当前时间，并重新建立写入基线。')),
      element('div',{class:'toolbar live-actions'},sync),live.lastLocationSync?element('p',{class:'field-help'},`上次同步：${live.lastLocationSync}`):null);
    locationForm.addEventListener('submit',event=>{event.preventDefault();if(state.busy||!live.canOperate||!locationConfirmed.checked||!locationForm.reportValidity())return;Object.assign(state.locationDraft,collectFields(locationForm));void invoke('sync-location',{values:{...state.locationDraft}});});
    grid.append(messageForm,locationForm);fragment.append(grid);
    const events=live.events||[],history=element('section',{class:'panel live-history'});
    const historyTitle=element('div',{},element('h2',{},'本页收发记录'),element('p',{class:'field-help'},'保留最近 200 项，刷新后清空。接收依赖设备蓝牙功能已开启、模块已连接及实际收到无线帧。'));
    const historyActions=element('div',{class:'toolbar-right'},button('导出收发记录',()=>invoke('export-live-events'),{small:true,disabled:!events.length}),
      button('清空收发记录',()=>invoke('clear-live-events'),{small:true,disabled:state.busy||!events.length}));
    history.append(element('div',{class:'panel-header'},historyTitle,historyActions));
    if(!events.length)history.append(emptyState({title:'尚无收发记录',message:'收到设备上报后自动显示；发送消息必须在上方逐次确认。',actions:false,compact:true,iconName:'broadcast'}));
    else{
      const body=element('tbody');
      for(const event of events)body.append(element('tr',{},element('td',{},event.direction==='receive'?'接收':event.accepted?'发送请求已接受':`发送被拒绝 (${event.result})`),
        element('td',{},event.time),element('td',{},`${event.source||'未知'} → ${event.destination||'未知'}`),
        element('td',{class:'live-information'},event.information||'未解析帧',event.possiblyTruncated?element('p',{class:'field-help'},'128 B 上限：内容可能被设备截断'):null,
          element('details',{},element('summary',{},`${event.length} B 原始数据`),element('code',{class:'live-hex'},event.packetHex)))));
      const table=element('table',{class:'data-table'},element('thead',{},element('tr',{},...['方向 / 结果','时间','地址','内容'].map(label=>element('th',{scope:'col'},label)))),body);
      history.append(element('div',{class:'table-wrap'},table));
    }
    fragment.append(history);return fragment;
  }

  function fontSessionReady() {
    return model.connection.state==='connected'&&!model.connection.passwordRequired&&model.font.canWrite===true;
  }

  function syncFontReview() {
    const font=model.font,previewId=font.preview?.id??null,imageId=font.image?.id??null;
    // A lost connection or a changed file permanently revokes the old review,
    // even if the controller later supplies the same stale preview again.
    if(state.fontObservedPreview&&(!fontSessionReady()||previewId!==state.fontObservedPreview||imageId!==state.fontObservedImage||font.image?.valid!==true||font.preview?.canWrite!==true))
      state.fontRevokedPreviews.add(state.fontObservedPreview);
    if(previewId&&font.preview.imageId!==imageId)state.fontRevokedPreviews.add(previewId);
    state.fontObservedPreview=previewId;state.fontObservedImage=imageId;
    if(state.fontConfirmedPreview!==previewId||!fontPreviewEligible(previewId))state.fontConfirmedPreview=null;
  }

  function fontPreviewEligible(previewId) {
    const font=model.font,preview=font.preview;
    return Boolean(previewId&&preview?.id===previewId&&preview.canWrite===true&&fontSessionReady()
      &&font.image?.valid===true&&font.image.id&&preview.imageId===font.image.id
      &&Number(preview.changedBytes)>0&&!state.fontRevokedPreviews.has(previewId));
  }

  function revokeFontReview() {
    if(model.font.preview?.id)state.fontRevokedPreviews.add(model.font.preview.id);
    state.fontConfirmedPreview=null;
  }

  function fontMetadata(items) {
    const list=element('dl',{class:'font-metadata'});
    for(const [label,value,code=false]of items)if(value!==undefined&&value!==null&&value!=='')list.append(
      element('div',{},element('dt',{},label),element('dd',{},code?element('code',{},String(value)):String(value))));
    return list;
  }

  function fontRanges(ranges,title='已确认的字库范围') {
    if(!Array.isArray(ranges)||!ranges.length)return document.createDocumentFragment();
    return element('details',{class:'font-ranges'},element('summary',{},title),element('ul',{},...ranges.map(range=>element('li',{},
      element('strong',{},range.label||'字库区域'),element('code',{},address(range.address)),element('span',{},formatByteCount(range.length))))));
  }

  function renderFonts() {
    const font=model.font,backup=font.backup,image=font.image,preview=font.preview,result=font.result;
    const fragment=document.createDocumentFragment(),blocked=state.busy||state.fontWritePending;
    const canRead=model.connection.state==='connected'&&!model.connection.passwordRequired&&font.canRead===true;
    const canPrepare=fontSessionReady()&&image?.valid===true;
    const read=scope=>{
      if(state.busy||state.fontWritePending||model.connection.state!=='connected'||model.connection.passwordRequired||model.font.canRead!==true||(scope==='file'&&model.font.image?.valid!==true))return;
      revokeFontReview();renderView();return invoke('read-font',{scope});
    };
    const step=(number,title,description)=>element('div',{class:'font-step-heading'},element('span',{class:'font-step-number','aria-hidden':'true'},number),
      element('div',{},element('h2',{},title),element('p',{},description)));
    fragment.append(element('div',{class:'info-banner font-intro'},icon('font'),element('div',{},
      element('strong',{},'UV-K10 Pro 字库工具'),element('p',{},'读取设备字库或导入本地文件即可开始，无需先载入信道表。导入只检查文件，写入需单独预览和确认。'))));
    if(result?.message){
      const tone=result.status==='error'?'error':['cancelled','warning'].includes(result.status)?'warning':'success';
      fragment.append(element('section',{class:`info-banner font-result ${tone}`,role:tone==='error'?'alert':'status','aria-label':'字库操作结果'},
        icon(tone==='success'?'check':tone==='error'?'alert':'info'),element('div',{},element('p',{},result.message),
          result.recoveryAvailable?element('p',{class:'field-help'},'写前恢复包已保留。可先下载保管，重新连接后读取并核对字库状态。'):null)));
    }

    const readPanel=element('section',{class:'panel font-panel','aria-labelledby':'font-backup-title'});
    const readHeading=step('01','读取并备份','备份当前文件涉及的范围，或读取完整可访问资源区。');
    readHeading.querySelector('h2').id='font-backup-title';readPanel.append(readHeading);
    if(backup){
      readPanel.append(element('div',{class:'font-file-heading'},element('strong',{},backup.name||'设备资源备份'),pill(backup.currentSession?'本次连接读取':'此前读取的备份',backup.currentSession?'green':'outline')),
        fontMetadata([['大小',formatByteCount(backup.bytes)],['读取时间',backup.time],['SHA-256',backup.sha256,true]]));
      if(!backup.currentSession)readPanel.append(element('p',{class:'field-help'},'此备份仍可导出；准备向当前设备写入时，将重新读取并核对当前连接。'));
    }else readPanel.append(element('div',{class:'font-empty'},icon('download'),element('p',{},'尚未读取资源备份。无需先有字库文件，即可备份完整可访问资源区；已有待写文件时，可仅备份文件涉及的范围。')));
    readPanel.append(fontRanges(font.fullBackupRange?[font.fullBackupRange]:[],'完整可访问资源区范围'),fontRanges(font.ranges,'当前文件 / 备份范围'),
      element('p',{class:'field-help'},'完整资源区含字库和显示资源，不等同于官方 .ZK 文件。BLE 大范围读取可能耗时较长，建议优先使用 USB；蓝牙连接仍可备份。'),
      element('div',{class:'font-actions'},
      button('备份完整资源区',()=>read('full'),{tone:'primary',iconName:'download',disabled:blocked||!canRead}),
      button('备份待写文件范围',()=>read('file'),{iconName:'download',disabled:blocked||!canRead||image?.valid!==true}),
      button('导出字库备份',()=>{if(!state.busy&&!state.fontWritePending&&model.font.backup)return invoke('export-font-backup');},{iconName:'file',disabled:blocked||!backup})),
      element('p',{class:'field-help'},'待写文件范围按完整扇区备份，通常更快。导出 .k10font 备份包包含地址范围与 SHA-256，可在第 2 步重新导入。'));
    if(!canRead)readPanel.append(element('p',{class:'field-help'},font.reason||'连接并完成正常认证后可读取设备字库。'));

    const imagePanel=element('section',{class:'panel font-panel','aria-labelledby':'font-image-title'});
    const imageHeading=step('02','导入待写字库','选择官方 .ZK 字库或字库备份包，先检查格式、长度和内容。');
    imageHeading.querySelector('h2').id='font-image-title';imagePanel.append(imageHeading);
    const fileInput=element('input',{type:'file',accept:font.fileAccept||'',hidden:true,'aria-label':'选择字库文件',disabled:blocked});
    fileInput.addEventListener('change',event=>{
      const file=event.target.files?.[0];event.target.value='';if(!file||state.busy||state.fontWritePending)return;
      revokeFontReview();renderView();void invoke('import-font',{file});
    });
    if(image){
      imagePanel.append(element('div',{class:'font-file-heading'},element('strong',{},image.name||'待写字库文件'),pill(image.valid===true?'结构检查通过':'文件未通过检查',image.valid===true?'green':'outline')),
        fontMetadata([['格式',image.format],['大小',formatByteCount(image.bytes)],['SHA-256',image.sha256,true]]));
      if(Array.isArray(image.warnings)&&image.warnings.length)imagePanel.append(element('ul',{class:'font-warnings'},...image.warnings.map(message=>element('li',{},message))));
    }else imagePanel.append(element('div',{class:'font-empty'},icon('file'),element('p',{},'尚未选择待写文件。导入只在本浏览器检查，不上传，也不会自动写入电台。')));
    imagePanel.append(fileInput,element('div',{class:'font-actions'},button(image?'更换字库文件':'导入字库文件',()=>{if(!state.busy&&!state.fontWritePending)fileInput.click();},{iconName:'import',disabled:blocked})),
      element('p',{class:'field-help'},font.fileAccept?`文件选择范围：${font.fileAccept}。内容仍需通过字库格式检查。`:'以文件内容校验结果为准；不能将 MCU 固件或信道备份当作字库写入。'));
    fragment.append(element('div',{class:'font-source-grid'},readPanel,imagePanel));

    const writePanel=element('section',{class:'panel font-panel font-write-panel','aria-labelledby':'font-write-title'});
    const writeHeading=step('03','预览并写入','核对当前文件与目标区域，再确认提交这一次写入。');
    writeHeading.querySelector('h2').id='font-write-title';writePanel.append(writeHeading,
      element('div',{class:'font-prepare'},element('p',{class:'field-help'},'没有覆盖待写范围的本次连接备份时，预览会先读取文件涉及的完整扇区。提交写入前保存恢复包，并在写入后读回核对。'),
        button('预览字库写入',()=>{if(!state.busy&&!state.fontWritePending&&fontSessionReady()&&model.font.image?.valid===true){revokeFontReview();renderView();return invoke('preview-font-write');}},{tone:'primary',iconName:'layers',disabled:blocked||!canPrepare})));
    if(preview){
      const previewId=preview.id,eligible=fontPreviewEligible(previewId);
      writePanel.append(element('div',{class:'font-review-summary','aria-label':'字库写入摘要'},
        element('div',{},element('span',{},'修改字节'),element('strong',{},formatByteCount(preview.changedBytes))),
        element('div',{},element('span',{},'实际写入量'),element('strong',{},formatByteCount(preview.writeBytes))),
        element('div',{},element('span',{},'涉及扇区'),element('strong',{},display(preview.sectorCount)))),
        fontMetadata([['待写文件',image?.name],['文件 SHA-256',image?.sha256,true]]),fontRanges(preview.ranges,'本次写入目标范围'));
      const revoked=state.fontRevokedPreviews.has(previewId),message=state.fontWritePending?'正在提交本次字库写入，请查看上方进度。':revoked?'本次字库预览已失效，请重新预览后再确认。':preview.reason||(!eligible?font.reason:'已准备本次设备与文件的写入预览。');
      if(message)writePanel.append(element('div',{class:`info-banner${eligible?'':' warning'}`,'aria-label':'字库写入条件'},icon(eligible?'check':'info'),element('span',{},message)));
      const checkbox=element('input',{id:'font-write-confirm',type:'checkbox',checked:eligible&&state.fontConfirmedPreview===previewId,disabled:blocked||!eligible});
      const write=button('确认写入字库',async()=>{
        syncFontReview();
        if(state.busy||state.fontWritePending||!fontPreviewEligible(previewId)||state.fontConfirmedPreview!==previewId)return;
        revokeFontReview();state.fontWritePending=true;renderView();
        try{await invoke('write-font',{previewId,confirmed:true});}
        finally{state.fontWritePending=false;renderView();}
      },{tone:'primary',iconName:'upload',disabled:blocked||!eligible||state.fontConfirmedPreview!==previewId});
      checkbox.addEventListener('change',()=>{
        syncFontReview();
        if(state.busy||state.fontWritePending||!fontPreviewEligible(previewId)){checkbox.checked=false;write.disabled=true;return;}
        state.fontConfirmedPreview=checkbox.checked?previewId:null;write.disabled=!checkbox.checked;
      });
      writePanel.append(element('label',{class:'preview-confirm font-confirm',for:'font-write-confirm'},checkbox,
        element('span',{},'已核对文件来源、当前电台为 UV-K10 Pro，且文件适用于此型号；已检查上述范围，确认本次写入并执行读回核对。')),
        element('div',{class:'font-actions'},write),element('p',{class:'field-help'},'读写期间保持页面前台。取消或掉线后请重新读取核对；已保留的备份和恢复包仍可下载。'));
    }else writePanel.append(element('p',{class:'font-preview-empty'},!image?'导入字库文件后，可准备本次写入预览。':!canPrepare?font.reason||'连接并完成正常认证后，可准备字库写入预览。':'文件已检查。点击“预览字库写入”读取当前状态并比较差异。'));
    fragment.append(writePanel,element('section',{class:'font-recovery','aria-label':'字库写前恢复包'},element('div',{},element('strong',{},'写前恢复包'),
      element('p',{},'单独保存字库操作前的数据。可在第 2 步导入恢复包并重新预览写入；下载只保存文件，不会自动回滚设备。')),
      button('导出字库恢复包',()=>{if(!state.busy&&!state.fontWritePending&&model.font.result?.recoveryAvailable)return invoke('export-font-recovery');},{iconName:'download',disabled:blocked||!result?.recoveryAvailable})));
    return fragment;
  }

  function renderBackup() {
    const fragment=document.createDocumentFragment();
    if(!hasWorkspace()){fragment.append(element('section',{class:'panel'},emptyState({iconName:'folder',title:'保留一份可恢复的工作区',message:'先读取设备或导入二进制备份、工作区项目。CSV 会合并到已有工作区，在导入前保留原始数据。'})));return fragment;}
    const w=model.workspace;
    fragment.append(element('section',{class:'panel backup-info'},element('div',{class:'backup-info-icon'},icon('folder')),
      element('div',{class:'backup-info-copy'},element('h2',{},w.name||'未命名工作区'),element('p',{},`${formatByteCount(w.bytes)} · ${w.mode==='demo'?'合成演示输入':w.mode==='device'?'设备读取数据':'本地导入文件'}`),pill(w.complete?'完整存储覆盖':'局部区域覆盖',w.complete?'green':'blue')),
      element('div',{class:'backup-info-action'},button('导出工作区项目',()=>invoke('export',{format:'project'}),{tone:'primary',iconName:'download',disabled:state.busy}))));
    const cards=[
      ['file','二进制工作副本','保留当前已载入的数据与未修改字节，覆盖范围以工作区为准。','导出二进制','nor'],
      ['table','无损信道表','包含本项目的原始记录与属性字段，方便继续编辑并保留未知数据。','导出无损 CSV','csv'],
      ['table','官方 CPS 22 列','按 CPS 0.56 表格导出，只覆盖该表能表示的字段；不作为无损备份。','导出 CPS CSV','cps-csv'],
      ['file','官方 CPS 项目','导入和导出 UV-K10 Pro CPS 0.56 的 DAT 文件；保留原文件未知内容，缺失配置时拒绝导出。','导出官方 DAT','cps-dat'],
      ['layers','本次修改','审阅更改涉及的记录、地址和字节，再决定是否写入。','审阅写入差分','preview'],
    ];
    fragment.append(element('section',{class:'card-grid'},...cards.map(([glyph,title,message,label,format])=>{
      const card=element('article',{class:'tool-card'},element('div',{class:'tool-card-icon'},icon(glyph)),element('h3',{},title),element('p',{},message));
      if(format==='cps-csv')card.append(element('div',{class:'cps-csv-options'},
        element('label',{},element('span',{},'官方 CPS 语言'),selectControl('CPS CSV 语言',[{value:'en',label:'英文 CPS'},{value:'zh',label:'中文 CPS'}],state.cpsCsv.language,value=>{state.cpsCsv.language=value;},{disabled:state.busy})),
        element('label',{},element('span',{},'文件编码'),selectControl('CPS CSV 编码',[{value:'utf-8',label:'UTF-8'},{value:'gb2312',label:'GB2312 · 中文兼容'}],state.cpsCsv.encoding,value=>{state.cpsCsv.encoding=value;},{disabled:state.busy}))),
        element('p',{class:'field-help'},'按目标 CPS 的界面语言选择；旧版中文软件可选 GB2312。无法表示的文字会提示，不替换成问号。'));
      card.append(button(label,()=>invoke(format==='preview'?'preview-write':'export',format==='preview'?{}:format==='cps-csv'?{format,...state.cpsCsv}:{format}),{small:true,disabled:state.busy||(format==='preview'&&!Number(w.dirtyBytes))}));
      return card;
    })));
    fragment.append(element('div',{class:'subsection-heading backup-heading'},element('div',{},element('h2',{},'字节差分',element('span',{class:'record-count-subtle'},`${model.changes.length} 项`)),element('p',{},'以导入或读取时的基线为参照。未知字段保持原样。')),
      button('撤销',()=>invoke('undo'),{small:true,disabled:state.busy||!w.canUndo}),button('重做',()=>invoke('redo'),{small:true,disabled:state.busy||!w.canRedo}),
      button('撤销全部修改',()=>invoke('discard-changes'),{tone:'danger-outline',small:true,iconName:'refresh',disabled:state.busy||!Number(w.dirtyBytes)})));
    fragment.append(element('section',{class:'panel'},model.changes.length?diffTable(model.changes):emptyState({title:'当前没有修改',message:'编辑信道、存台或设置后，这里会显示具体的字节变化。',iconName:'check',actions:false,compact:true})));
    return fragment;
  }

  function renderLogs() {
    const fragment=document.createDocumentFragment();
    const all=model.logs||[],filtered=all.filter(row=>state.logFilter==='all'||row.level===state.logFilter),rows=filtered.slice(-500);
    const panel=element('section',{class:'panel log-panel'});
    panel.append(element('div',{class:'panel-header log-toolbar'},element('div',{class:'panel-title-group'},icon('terminal'),element('h2',{},'会话记录')),
      element('div',{class:'toolbar-right'},selectControl('日志级别',[{value:'all',label:'全部级别'},{value:'info',label:'信息'},{value:'success',label:'成功'},{value:'warning',label:'提示'},{value:'error',label:'错误'}],state.logFilter,value=>{state.logFilter=value;renderView();}),button('清空',()=>invoke('clear-log'),{small:true,disabled:!all.length}))));
    const output=element('div',{class:'log-output',role:'log','aria-label':'设备连接日志','aria-live':'polite'});
    for(const row of rows){const level=['info','success','warning','error'].includes(row.level)?row.level:'info';output.append(element('div',{class:`log-line log-${level}`},element('span',{class:'log-time'},display(row.time,'')),element('span',{class:'log-level'},level.toUpperCase()),element('span',{class:'log-message'},display(row.message,''))));}
    if(!rows.length)output.append(element('div',{class:'log-empty'},all.length?'当前筛选没有日志。':'尚未开始设备会话。连接或读写时的记录会出现在这里。'));
    panel.append(output);fragment.append(panel);
    const features=model.capabilities?.features?.length?model.capabilities.features:[
      {name:'Web Serial',supported:model.capabilities?.serial,detail:'通过浏览器选择串口与写频线。'},
      {name:'WebUSB',supported:model.capabilities?.usb,detail:'需要浏览器允许访问设备的 USB 接口。'},
      {name:'Web Bluetooth',supported:model.capabilities?.ble,detail:model.capabilities?.bleReason||'需要明确的服务与特征 UUID。'},
    ];
    fragment.append(element('div',{class:'subsection-heading'},element('div',{},element('h2',{},'浏览器连接能力'),element('p',{},'浏览器接口可用不代表目标设备已连接或验证。'))));
    fragment.append(element('section',{class:'capability-grid'},...features.map(feature=>element('article',{class:'capability-card'},element('div',{class:'capability-title'},element('span',{},feature.name),pill(feature.supported?'可用':'不可用',feature.supported?'green':'outline')),element('p',{},feature.detail||'')))));
    return fragment;
  }

  function renderView() {
    renderDepth++;
    try {
    const focused=host.contains(document.activeElement)&&document.activeElement?.dataset.preserveFocus ? document.activeElement : null;
    const focusId=focused?.id,start=focused?.selectionStart,end=focused?.selectionEnd;
    const scroll=host.querySelector('.inline-table-wrap'),scrollView=scroll?.dataset.inlineTable,scrollLeft=scroll?.scrollLeft,scrollTop=scroll?.scrollTop;
    if(host.contains(pageActionsNode))pageActionsHome.append(pageActionsNode);
    host.replaceChildren();
    if(model.connection.state==='connected'&&model.connection.passwordRequired)host.append(element('div',{class:'info-banner warning'},icon('shield'),element('span',{},`设备要求密码认证。请使用上方“输入设备密码”完成正常认证，随后读取本次设备${state.view==='fonts'?'字库':'配置'}。密码不写入工作区或连接日志。`)));
    if(model.workspace?.mode==='demo'&&state.view!=='fonts')host.append(element('div',{class:'demo-banner'},element('span',{},element('strong',{},'演示工作区'), ' · 当前记录由合成数据生成，可体验编辑与差分，不代表任何实机读数。'),button('导入自己的备份',importFile,{tone:'quiet',small:true,disabled:state.busy})));
    const views={channels:renderChannels,vfo:()=>renderRecords('vfo'),contacts:()=>renderRecords('contacts'),messages:()=>renderRecords('messages'),live:renderLive,si4732:()=>renderRadio('si4732'),bk1080:()=>renderRadio('bk1080'),settings:renderSettings,scans:renderScans,backup:renderBackup,fonts:renderFonts,logs:renderLogs};
    host.append(views[state.view]());
    hiddenInlineDraft();
    const replacementScroll=host.querySelector('.inline-table-wrap');
    if(scroll&&replacementScroll&&replacementScroll.dataset.inlineTable===scrollView){replacementScroll.scrollLeft=scrollLeft;replacementScroll.scrollTop=scrollTop;}
    if(focusId){const replacement=document.getElementById(focusId);replacement?.focus({preventScroll:true});if(replacement?.setSelectionRange&&start!=null)replacement.setSelectionRange(start,end);}
    } finally {renderDepth--;}
  }

  function render(update={}) {
    const onlyLogs=Object.keys(update).length===1&&Object.hasOwn(update,'logs');
    model={...model,...update,workspace:{...model.workspace,...update.workspace},connection:{...model.connection,...update.connection},radio:{...model.radio,...update.radio},capabilities:{...model.capabilities,...update.capabilities},font:{...model.font,...update.font}};
    // A partial workspace/connection update must not erase state such as the
    // target identity or writable gate. Callers normally provide full objects.
    model.workspace={mode:'empty',bytes:0,dirtyBytes:0,modifiedCount:0,...model.workspace};
    model.connection={state:'disconnected',writable:false,...model.connection};
    syncFontReview();
    refreshWritePreview();
    if((model.connection.state!=='connected'||!model.connection.passwordRequired)&&byId('authentication-dialog').open)byId('authentication-dialog').close();
    for(const name of ['channels','vfos','contacts','messages','settingsGroups','scans','changes','logs'])if(!Array.isArray(model[name]))model[name]=[];
    const nextId=model.workspace.id||`${model.workspace.mode}:${model.workspace.name}:${model.workspace.bytes}`;
    if(workspaceId!==nextId){workspaceId=nextId;state.selected.clear();state.settingsDrafts.clear();state.page=0;state.radioPages={si4732:0,bk1080:0};inlineTables.clear();}
    syncInlineContext();
    const ids=new Set(model.channels.map(row=>row.index));
    for(const id of state.selected)if(!ids.has(id))state.selected.delete(id);
    renderChrome();if((!onlyLogs||state.view==='logs')&&!state.inlinePending)renderView();
  }

  function openEditor(kind,record,fields=[]) {
    const dialog=byId('editor-dialog');
    const labels={channel:'编辑对讲信道','channel-tool':record.title||'整理信道',vfo:'编辑 VFO',si4732:'编辑 Si4732 存台',bk1080:'编辑 BK1080 存台',scan:'编辑扫描列表',contact:'编辑信令联系人',message:'编辑消息文本'};
    const label=labels[kind]||'编辑记录';
    const id=numberOf(record);
    dialog.replaceChildren();
    const isVfo=record.is_vfo||String(record.number).toLowerCase()==='vfo'||kind==='vfo';
    const titleBlock=element('div',{},element('h2',{id:'editor-title'},label),element('div',{class:'editor-record-tag'},pill(record.title||`${isVfo?'VFO':`记录 ${id}`}${record.band?` · ${String(record.band).toUpperCase()}`:''}`,'blue')));
    dialog.append(element('header',{class:'modal-header'},titleBlock,iconButton('close','关闭编辑器',()=>dialog.close())));
    const form=element('form',{class:'editor-form'}),body=element('div',{class:'editor-body'});
    const error=element('div',{class:'form-error',hidden:true,role:'alert'});
    const sections=new Map();let section='常用';
    for(const field of fields){if(field.section)section=field.section;if(!sections.has(section))sections.set(section,[]);sections.get(section).push(field);}
    if(sections.size>1){
      const groups=element('div',{class:'editor-sections'});let index=0;
      for(const [title,items]of sections){groups.append(element('details',{class:'editor-section',open:index===0?'':null},element('summary',{},title),
        buildFields(items.map(field=>({...field,section:undefined})),record,`editor-section-${index++}`)));}
      body.append(groups);
    }else body.append(buildFields(fields,record,'editor'));
    body.append(error);
    const save=element('button',{type:'submit',class:'button button-primary',disabled:state.busy||!fields.some(field=>field.type!=='action'&&!field.readonly&&!field.disabled)},icon('check'),element('span',{},'保存到工作区'));
    form.append(body,element('footer',{class:'modal-footer'},element('span',{class:'modal-footer-note'},'仅修改本地工作区'),button('取消',()=>dialog.close(),{tone:'quiet'}),save));
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(state.busy||!form.reportValidity())return;
      error.hidden=true;save.disabled=true;
      const result=await invoke('save-editor',{kind,record,values:collectFields(form)});
      if(result.ok)dialog.close();else{error.textContent=result.error||'记录未保存，请检查输入。';error.hidden=false;save.disabled=false;}
    });
    dialog.append(form);show(dialog);
    const first=dialog.querySelector('input:not([disabled]):not([readonly]),select:not([disabled]),textarea:not([disabled]):not([readonly])');
    first?.focus();
  }

  function openConnection() {
    const dialog=byId('connection-dialog');
    const generation=++connectionDialogGeneration;
    const isCurrent=()=>generation===connectionDialogGeneration&&dialog.open;
    dialog.replaceChildren(modalHeader('连接 UV-K10 Pro','connection-dialog-title','选择当前浏览器可用的连接方式。',dialog));
    const form=element('form'),body=element('div',{class:'modal-body'}),options=element('div',{class:'connection-options',role:'group','aria-label':'连接方式'});
    const available=model.capabilities||{};
    const preferred=available.recommendedTransport||(available.platform==='android'?'ble':'serial');
    const order=available.platform==='android'?['ble','serial','usb']:['serial','usb','ble'];
    let transport=available[preferred]?preferred:order.find(key=>available[key]);
    const methods=[['serial','plug','串口写频','USB 写频线'],['usb','usb','原生 USB','USB CDC 接口'],['ble','bluetooth','蓝牙','K10 Pro / K8 预设']];
    const details=element('div',{class:'connection-method-details'});
    const modelConfirmed=element('input',{type:'checkbox',id:'connection-model-confirm',required:true});
    const submit=element('button',{type:'submit',class:'button button-primary'},icon('plug'),element('span',{},'选择设备并连接'));
    const fields={baudRate:'38400',serviceUuid:'',writeUuid:'',notifyUuid:'',writeMode:'withResponse',mtuPayload:'20',wireMode:'',responseChecksum:'',
      writeStrategy:'chunked',interWriteDelayMs:0,lengthConvention:'cps-0.56',...(available.defaultBleProfile||{})};
    let discovered=null,inspecting=false,submitting=false,advancedOpen=!available.defaultBleProfile;
    const originalDisabled=new WeakMap();
    function updateSubmit(){
      if(generation!==connectionDialogGeneration)return;
      const busy=state.busy||inspecting||submitting;
      submit.disabled=!available[transport]||busy||!modelConfirmed.checked;
      modelConfirmed.disabled=busy;
      options.querySelectorAll('button').forEach(control=>{control.disabled=busy||!available[control.dataset.transport];});
      for(const control of details.querySelectorAll('input,select,button')){
        if(!originalDisabled.has(control))originalDisabled.set(control,control.disabled);
        control.disabled=busy||originalDisabled.get(control);
      }
    }
    refreshConnectionControls=updateSubmit;
    modelConfirmed.addEventListener('change',updateSubmit);
    dialog.addEventListener('close',()=>{
      if(generation!==connectionDialogGeneration)return;
      connectionDialogGeneration++;refreshConnectionControls=()=>{};
      if(inspecting)void invoke('cancel',{source:'ble-discovery-dialog'});
    },{once:true});
    form.addEventListener('invalid',event=>{
      const advanced=event.target.closest('details.connection-advanced');
      if(advanced){advanced.open=true;advancedOpen=true;}
    },true);
    function choose(method,{collect=true}={}){
      if(inspecting||submitting)return;
      const previousAdvanced=details.querySelector('details.connection-advanced');
      if(previousAdvanced)advancedOpen=previousAdvanced.open;
      if(collect)Object.assign(fields,collectFields(details));transport=method;
      options.querySelectorAll('button').forEach(el=>{el.classList.toggle('is-active',el.dataset.transport===transport);el.setAttribute('aria-pressed',String(el.dataset.transport===transport));});
      details.replaceChildren();
      if(!transport)details.append(element('div',{class:'info-banner warning'},icon('info'),element('span',{},'当前环境暂不能连接设备，仍可导入备份、整理信道和导出文件。请在支持设备访问的浏览器中直接打开本站。')));
      if(transport==='serial'){
        if(available.serialReason)details.append(element('div',{class:'info-banner'},icon('plug'),element('span',{},available.serialReason)));
        details.append(buildFields([{key:'baudRate',label:'串口波特率',type:'select',value:fields.baudRate,options:[{value:38400,label:'38400 · 目标 CPS 默认'},{value:115200,label:'115200 · 高级配置'}],help:'选择与设备当前写频接口一致的速率。'}],{},'connect'));
      }
      if(transport==='usb')details.append(element('div',{class:'info-banner'},icon('usb'),element('span',{},available.usbReason||'连接支持的 USB CDC 接口，安卓设备需支持 USB 主机 / OTG。浏览器将弹窗请求访问权限。')));
      if(transport==='ble'){
        const matchesPreset=available.defaultBleProfile&&Object.entries(available.defaultBleProfile).every(([key,value])=>String(fields[key])===String(value));
        details.append(element('section',{class:'ble-connect-guide','aria-label':'蓝牙连接步骤'},
          element('div',{class:'ble-guide-heading'},icon('bluetooth'),element('strong',{},matchesPreset?'使用 K10 Pro 蓝牙预设':'使用自定义蓝牙配置')),
          element('ol',{},element('li',{},'开启电台和手机 / 电脑的蓝牙。'),element('li',{},'让官方 App 或其他页面断开这台电台，再在浏览器弹窗中选择它。'),element('li',{},'保持网页在前台；连接后先读取配置，再编辑和写入。'))));
        const current=discovered?.serviceUuid===fields.serviceUuid?discovered:null;
        const characteristicField=(key,label,predicate)=>current?{key,label,type:'select',value:fields[key],required:true,
          options:[{value:'',label:'请选择特征'},...current.characteristics.filter(predicate).map(item=>({value:item.uuid,label:item.uuid}))]}:{key,label,type:'text',value:fields[key],required:true};
        const advanced=element('details',{class:'connection-advanced'});advanced.open=advancedOpen;
        advanced.append(element('summary',{},'蓝牙高级设置与服务检查'),element('p',{class:'field-help'},'通常可直接使用 K10 预设。连接遇到问题时，再检查服务或导入已核对的连接配置。'));
        advanced.append(buildFields([
          {key:'serviceUuid',label:'服务 UUID',type:'text',value:fields.serviceUuid,required:true,placeholder:'同型号确认的服务 UUID'},
          characteristicField('writeUuid','写入特征 UUID',item=>fields.writeMode==='withoutResponse'?item.properties?.writeWithoutResponse:item.properties?.write),
          characteristicField('notifyUuid','通知特征 UUID',item=>item.properties?.notify||item.properties?.indicate),
          {key:'writeMode',label:'GATT 写入方式',type:'select',value:fields.writeMode,options:[{value:'withResponse',label:'带响应'},{value:'withoutResponse',label:'无响应'}]},
          {key:'writeStrategy',label:'GATT 写入策略',type:'select',value:fields.writeStrategy,options:[{value:'whole-frame',label:'完整帧 · K8 App 方式'},{value:'chunked',label:'手工分片 · 自定义配置'}]},
          {key:'interWriteDelayMs',label:'帧间隔 / ms',type:'number',value:fields.interWriteDelayMs,min:0,max:1000,step:1,help:'K8 App 在每次完整帧写入后等待 120 ms。'},
          {key:'mtuPayload',label:'手工分片长度 / B',type:'number',value:fields.mtuPayload,min:1,max:244,step:1,help:'仅在手工分片策略中使用。完整帧策略由浏览器处理 GATT 写入，不声称已经协商 MTU。'},
          {key:'wireMode',label:'帧体编码',type:'select',value:fields.wireMode,required:true,options:[{value:'',label:'请选择已核实的编码'},{value:'plain',label:'明文帧体'},{value:'xor',label:'XOR16 帧体'}],help:'必须来自同型号蓝牙链路证据，不沿用串口假设。'},
          {key:'responseChecksum',label:'响应校验方式',type:'select',value:fields.responseChecksum,required:true,options:[{value:'',label:'请选择已核实的校验'},{value:'crc16-x25-or-placeholder',label:'CRC16/X25 或 FFFF · K8 App'},{value:'placeholder',label:'FFFF 占位'},{value:'crc16-x25',label:'CRC16/X25'}]},
          {key:'lengthConvention',label:'指令长度约定',type:'select',value:fields.lengthConvention,options:[{value:'android-k8',label:'Android K8'},{value:'cps-0.56',label:'PC CPS 0.56'}]},
        ],{},'connect'));
        const profileInput=element('input',{type:'file',accept:'.json',hidden:true,'aria-label':'导入蓝牙连接配置'});
        profileInput.addEventListener('change',async event=>{
          const file=event.target.files?.[0];event.target.value='';if(!file)return;
          const result=await invoke('import-ble-profile',{file});
          if(result.ok&&isCurrent()&&!submitting){Object.assign(fields,result.result);discovered=null;choose('ble',{collect:false});}
        });
        const inspect=button('检查 BLE 服务',async()=>{
          if(!isCurrent()||inspecting||submitting||state.busy||!available.ble)return;
          Object.assign(fields,collectFields(details));inspecting=true;updateSubmit();
          const pending=element('p',{class:'ble-discovery-pending',role:'status'},'正在检查所选设备的蓝牙服务，完成后可继续连接。');
          advanced.append(pending);
          try {
            const result=await invoke('discover-ble',{serviceUuid:fields.serviceUuid});
            if(result.ok&&isCurrent()){discovered=result.result;fields.serviceUuid=discovered.serviceUuid;
              const writable=item=>fields.writeMode==='withoutResponse'?item.properties?.writeWithoutResponse:item.properties?.write;
              if(!discovered.characteristics.some(item=>item.uuid===fields.writeUuid&&writable(item)))fields.writeUuid='';
              if(!discovered.characteristics.some(item=>item.uuid===fields.notifyUuid&&(item.properties?.notify||item.properties?.indicate)))fields.notifyUuid='';
              inspecting=false;
              choose('ble',{collect:false});}
          }finally{inspecting=false;pending.remove();if(isCurrent())updateSubmit();}
        },{small:true,disabled:!available.ble});
        advanced.append(element('div',{class:'ble-profile-actions'},inspect,
          available.defaultBleProfile?button('恢复 K10 预设',()=>{Object.assign(fields,available.defaultBleProfile);discovered=null;choose('ble',{collect:false});},{small:true}):null,
          button('导入连接配置',()=>profileInput.click(),{small:true}),
          button('导出连接配置',()=>{Object.assign(fields,collectFields(details));return invoke('export-ble-profile',fields);},{small:true})),profileInput);
        if(current){
          const writable=current.characteristics.filter(item=>item.properties?.write||item.properties?.writeWithoutResponse).length;
          const notifications=current.characteristics.filter(item=>item.properties?.notify||item.properties?.indicate).length;
          const report=element('section',{class:'ble-discovery-report','aria-label':'BLE 服务检查结果'},
            element('h3',{},'服务检查结果'),element('p',{},`发现 ${current.characteristics.length} 个特征 · 可写 ${writable} 个 · 通知 / 指示 ${notifications} 个`),
            element('p',{class:'field-help'},'已查看所选设备的服务，尚未开始编程。下拉框只提供与当前写入方式匹配的实际特征。'));
          const labels={read:'可读',write:'带响应写入',writeWithoutResponse:'无响应写入',notify:'通知',indicate:'指示'};
          report.append(element('ul',{class:'ble-characteristics'},...current.characteristics.map(item=>element('li',{},
            element('code',{},item.uuid),element('div',{class:'ble-property-list'},...Object.entries(labels).filter(([key])=>item.properties?.[key]).map(([,label])=>pill(label,'outline')))))));
          advanced.append(report);
        }
        details.append(advanced);
        const serviceInput=details.querySelector('[data-field-key="serviceUuid"]');
        serviceInput?.addEventListener('change',()=>{Object.assign(fields,collectFields(details));if(discovered&&fields.serviceUuid!==discovered.serviceUuid){discovered=null;choose('ble',{collect:false});}});
        const writeModeInput=details.querySelector('[data-field-key="writeMode"]');
        writeModeInput?.addEventListener('change',()=>{
          Object.assign(fields,collectFields(details));
          if(current){const property=fields.writeMode==='withoutResponse'?'writeWithoutResponse':'write';if(!current.characteristics.some(item=>item.uuid===fields.writeUuid&&item.properties?.[property]))fields.writeUuid='';choose('ble',{collect:false});}
        });
      }
      updateSubmit();
    }
    const orderedMethods=[...methods].sort((left,right)=>order.indexOf(left[0])-order.indexOf(right[0]));
    orderedMethods.forEach(([key,glyph,label,note])=>options.append(element('button',{type:'button',class:'connection-option','data-transport':key,disabled:!available[key],'aria-pressed':String(transport===key),on:{click:()=>choose(key)}},
      icon(glyph),element('strong',{},label,available[key]&&key===preferred?element('span',{class:'connection-recommended'},'推荐'):null),
      element('span',{},available[key]?note:available[`${key}Reason`]||'当前浏览器没有开放此接口'))));
    const supported=methods.filter(([key])=>available[key]).length;
    body.append(element('section',{class:'connection-environment','aria-label':'浏览器连接环境'},
      element('div',{},element('strong',{},'当前浏览器'),pill(supported?`${supported} 种方式可用`:'暂不能连接',supported?'green':'outline')),
      element('p',{},available.environmentSummary||'连接方式根据当前页面可访问的浏览器接口显示。'),
      available.secureContext===false?element('p',{class:'connection-environment-warning'},'请使用 HTTPS 地址；手机访问电脑的普通 HTTP 局域网地址不能获得设备权限。'):null),
      options,details,element('div',{class:'connection-details'},element('strong',{},'连接后'),element('p',{},'电台时间会随连接握手同步。先核对设备回复并读取配置，再审阅修改和写入。')),
      element('ul',{class:'connection-help-list'},element('li',{},'本页面只用于 UV-K10 Pro。设备名称和 USB 标识不能代替机身型号确认。'),element('li',{},'浏览器会单独请求设备访问权限；取消选择不会开始读写。')),
      element('label',{class:'preview-confirm model-confirm',for:'connection-model-confirm'},modelConfirmed,element('span',{},'我已核对设备本体型号，确认将连接的是 UV-K10 Pro。')));
    form.append(body,element('footer',{class:'modal-footer'},button('取消',()=>dialog.close(),{tone:'quiet'}),submit));
    form.addEventListener('submit',event=>{
      event.preventDefault();if(!isCurrent()||inspecting||submitting||state.busy||!available[transport]||!form.reportValidity()||!modelConfirmed.checked)return;
      Object.assign(fields,collectFields(details));
      submitting=true;updateSubmit();
      // Invoke synchronously inside the user's submit gesture so browser
      // device permission pickers retain transient user activation.
      const request=invoke('connect',{transport,selectedModel:'UV-K10 Pro',modelConfirmed:true,reuseDiscoveredDevice:Boolean(discovered&&discovered.serviceUuid===fields.serviceUuid),baudRate:Number(fields.baudRate),serviceUuid:fields.serviceUuid,writeUuid:fields.writeUuid,notifyUuid:fields.notifyUuid,writeMode:fields.writeMode,mtuPayload:Number(fields.mtuPayload),wireMode:fields.wireMode,responseChecksum:fields.responseChecksum,
        writeStrategy:fields.writeStrategy,interWriteDelayMs:Number(fields.interWriteDelayMs),lengthConvention:fields.lengthConvention});
      dialog.close();void request;
    });
    dialog.append(form);choose(transport);show(dialog);
  }

  function openAuthentication() {
    if(state.busy||model.connection.state!=='connected'||!model.connection.passwordRequired)return;
    const dialog=byId('authentication-dialog');
    dialog.replaceChildren(modalHeader('输入设备密码','authentication-title','使用设备当前设置的密码完成本次连接认证。',dialog));
    const form=element('form'),body=element('div',{class:'modal-body'});
    const password=element('input',{type:'password',id:'device-password',name:'device-password',class:'field-control',autocomplete:'current-password',autocapitalize:'none',spellcheck:false,required:true,'aria-describedby':'device-password-help'});
    const error=element('div',{class:'form-error',hidden:true,role:'alert'});
    const submit=element('button',{type:'submit',class:'button button-primary'},icon('shield'),element('span',{},'认证设备'));
    body.append(element('div',{class:'form-field'},element('label',{class:'form-label',for:'device-password'},'设备密码'),password,
      element('p',{class:'field-help',id:'device-password-help'},'密码仅用于当前认证；提交或关闭后清空，不写入工作区、浏览器本地存储或日志。')),error);
    form.append(body,element('footer',{class:'modal-footer'},button('取消',()=>dialog.close(),{tone:'quiet'}),submit));
    let submitting=false;
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(submitting||state.busy||model.connection.state!=='connected'||!model.connection.passwordRequired||!form.reportValidity())return;
      const credentials={password:password.value};
      password.value='';password.disabled=true;submit.disabled=true;error.hidden=true;submitting=true;
      try {
        const result=await invoke('authenticate',credentials);
        if(result.ok)dialog.close();
        else if(dialog.open){error.textContent=result.error||'认证未完成，请检查设备密码后重试。';error.hidden=false;}
      } finally {
        credentials.password='';password.value='';password.disabled=false;submit.disabled=false;submitting=false;
        if(dialog.open)password.focus();
      }
    });
    dialog.append(form);show(dialog);password.focus();
  }

  function openCredentials({kind,passwordRequired=false}={}) {
    if(state.busy||model.connection.state!=='connected'||!['startup','programming'].includes(kind))return;
    const startup=kind==='startup',dialog=byId('credentials-dialog');
    dialog.replaceChildren(modalHeader(startup?'修改开机数字密码':'修改编程密码','credentials-title',
      '此操作直接提交到当前设备，完成后关闭连接。普通配置的本地修改仍会保留。',dialog));
    const form=element('form'),body=element('div',{class:'modal-body'}),fields=element('div',{class:'form-grid'});
    const passwordInput=(name,label,requiredValue,autocomplete)=>{
      const input=element('input',{type:'password',id:`credential-${name}`,name,class:'field-control',required:requiredValue,autocomplete,
        autocapitalize:'none',spellcheck:false,inputmode:startup?'numeric':'text',...(startup?{pattern:'[0-9]{1,6}',maxlength:6}:{})});
      fields.append(element('div',{class:'form-field'},element('label',{class:'form-label',for:input.id},label),input));return input;
    };
    const current=!startup&&passwordRequired?passwordInput('current','当前编程密码',true,'current-password'):null;
    const next=passwordInput('new',startup?'新的开机密码（1–6 位数字）':'新的编程密码',true,'new-password');
    const repeated=passwordInput('confirm','再次输入新密码',true,'new-password');
    const disable=element('input',{type:'checkbox',id:'credential-disable'});
    disable.addEventListener('change',()=>{for(const input of [next,repeated]){input.disabled=disable.checked;input.required=!disable.checked;input.value='';}});
    const review=element('input',{type:'checkbox',id:'credential-review-confirm',required:true});
    const error=element('div',{class:'form-error',hidden:true,role:'alert'});
    body.append(fields,element('label',{class:'preview-confirm',for:disable.id},disable,element('span',{},startup?'清除开机密码':'清除编程密码')),
      element('p',{class:'field-help'},startup?'此处只处理开机数字密码。设备声明该区域锁定时不会尝试修改。':'当前密码只用于正常认证，新密码最多 32 个 UTF-8 字节。输入不会加入工作区或连接日志。'),
      element('label',{class:'preview-confirm',for:review.id},review,element('span',{},'确认将以上密码变更提交到当前连接的 UV-K10 Pro。')),error);
    const submit=element('button',{type:'submit',class:'button button-primary'},'提交密码修改');
    form.append(body,element('footer',{class:'modal-footer'},button('取消',()=>dialog.close(),{tone:'quiet'}),submit));
    let submitting=false;
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(submitting||state.busy||!form.reportValidity()||!review.checked)return;
      if(!disable.checked&&next.value!==repeated.value){error.textContent='两次新密码不一致。';error.hidden=false;return;}
      const values={kind,currentPassword:current?.value??'',newPassword:disable.checked?'':next.value,confirmPassword:disable.checked?'':repeated.value,disable:disable.checked};
      for(const input of [current,next,repeated].filter(Boolean)){input.value='';input.disabled=true;}
      submitting=true;submit.disabled=true;disable.disabled=true;review.disabled=true;error.hidden=true;
      try {const result=await invoke('change-credentials',values);if(result.ok)dialog.close();else{error.textContent=result.error;error.hidden=false;}}
      finally {
        values.currentPassword='';values.newPassword='';values.confirmPassword='';
        for(const input of [current,next,repeated].filter(Boolean)){input.value='';input.disabled=input!==current&&disable.checked;}
        submitting=false;submit.disabled=false;disable.disabled=false;review.disabled=false;
      }
    });
    dialog.append(form);show(dialog);(current||next).focus();
  }

  function openWritePreview({changes=model.changes,summary,canWrite=false,reason=''}={}) {
    const dialog=byId('preview-dialog');
    const generation=++writePreviewGeneration,previewWorkspaceId=model.workspace.id,previewRevision=model.workspace.revision;
    const isCurrent=()=>generation===writePreviewGeneration&&dialog.open;
    let invalidated=false,invalidationMessage='',submitting=false,eligible=false;
    dialog.replaceChildren(modalHeader('审阅写入差分','preview-title','核对本次具体修改，再确认写入当前连接的设备。',dialog));
    const body=element('div',{class:'modal-body'});
    const details=typeof summary==='object'&&summary?summary:{};
    const totalBytes=details.bytes??changes.reduce((sum,change)=>sum+Number(change.length||0),0);
    body.append(element('div',{class:'preview-summary'},
      element('div',{},element('span',{},'目标设备'),element('strong',{},model.connection.label||'UV-K10 Pro')),
      element('div',{},element('span',{},'差分区段'),element('strong',{},`${changes.length} 项`)),
      element('div',{},element('span',{},'修改字节'),element('strong',{},`${Number(totalBytes).toLocaleString('zh-CN')} B`))));
    if(typeof summary==='string')body.append(element('div',{class:'info-banner'},icon('info'),element('span',{},summary)));
    if(details.message)body.append(element('div',{class:'info-banner'},icon('info'),element('span',{},details.message)));
    const statusText=element('span'),status=element('div',{class:'info-banner',role:'status','aria-label':'本次写入条件'},icon('info'),statusText);
    body.append(status);
    body.append(changes.length?element('div',{class:'preview-diff-wrap'},diffTable(changes,{limit:500})):emptyState({title:'没有待写入修改',message:'工作区与读取基线一致。',iconName:'check',actions:false,compact:true}));
    const checkbox=element('input',{type:'checkbox',id:'write-review-confirm',disabled:!canWrite||!changes.length});
    body.append(element('label',{class:'preview-confirm',for:'write-review-confirm'},checkbox,element('span',{},'已核对目标设备和上述修改，确认将本次差分写入设备，并执行读回核对。')));
    const write=button('确认写入设备',async()=>{
      refresh();
      if(!isCurrent()||!eligible||!checkbox.checked||state.busy||submitting)return;
      submitting=true;refresh();
      try {
        const result=await invoke('write');
        if(result.ok&&isCurrent())dialog.close();
      }finally{submitting=false;if(isCurrent())refresh();}
    },{tone:'primary',iconName:'upload',disabled:true});
    function refresh(){
      if(!isCurrent())return;
      const connectionReady=model.connection.state==='connected'&&model.connection.writable;
      if(canWrite&&(!connectionReady||previewWorkspaceId!==model.workspace.id||previewRevision!==model.workspace.revision)){
        invalidated=true;
        invalidationMessage=!connectionReady?'本次写入预览已失效。请在连接并读取设备后重新打开预览。'
          :previewWorkspaceId!==model.workspace.id?'工作区已替换，本次写入预览已失效。请重新审阅当前工作区并检查写入条件。'
          :'本地修改已变化，本次写入预览已失效。请重新打开写入预览，核对当前差分。';
      }
      eligible=Boolean(canWrite&&!invalidated&&connectionReady&&changes.length);
      if(!eligible)checkbox.checked=false;
      checkbox.disabled=!eligible||state.busy||submitting;
      write.disabled=!eligible||!checkbox.checked||state.busy||submitting;
      const latestReason=model.connection.reason||reason;
      const message=invalidated
        ?`${!connectionReady&&latestReason?`${latestReason} `:''}${invalidationMessage}`
        :!canWrite||!changes.length
          ?reason||latestReason||'当前仅能审阅离线差分。连接并核对目标设备、读取完整基线后才能写入。'
          :reason||latestReason;
      status.classList.toggle('warning',!eligible);status.hidden=!message;statusText.textContent=message;
    }
    refreshWritePreview=refresh;
    checkbox.addEventListener('change',refresh);
    dialog.addEventListener('close',()=>{
      if(generation!==writePreviewGeneration)return;
      writePreviewGeneration++;refreshWritePreview=()=>{};
    },{once:true});
    dialog.append(body,element('footer',{class:'modal-footer'},element('span',{class:'modal-footer-note'},'收到 ACK 后仍需读回验证'),button('返回编辑',()=>dialog.close(),{tone:'quiet'}),write));
    show(dialog);refresh();
  }

  function confirm({title='确认操作',message='',confirmLabel='确认',danger=false}={}) {
    const dialog=byId('confirm-dialog');
    if(confirmResolve){confirmResolve(false);confirmResolve=null;}
    dialog.replaceChildren(modalHeader(title,'confirm-title','',dialog),element('div',{class:'modal-body'},element('p',{class:'confirm-message'},message)));
    const promise=new Promise(resolve=>{confirmResolve=resolve;});
    dialog.append(element('footer',{class:'modal-footer'},button('取消',()=>dialog.close(),{tone:'quiet'}),button(confirmLabel,()=>{const resolve=confirmResolve;confirmResolve=null;dialog.close();resolve?.(true);},{tone:danger?'danger':'primary'})));
    show(dialog);return promise;
  }

  function openHelp() {
    const dialog=byId('help-dialog');
    dialog.replaceChildren(modalHeader('使用说明与兼容性','help-title','面向 UV-K10 Pro 的浏览器本地写频工作区。',dialog));
    const content=element('div',{class:'modal-body help-content'});
    content.append(element('section',{},element('h3',{},'建议的操作顺序'),element('ol',{},element('li',{},'导入已有备份，或连接设备并读取配置。'),element('li',{},'导出一份工作区项目，保留修改前的来源和数据。'),element('li',{},'编辑信道、接收芯片存台、扫描列表和设置，并应用到工作区。'),element('li',{},'打开写入预览，核对具体差分；满足设备条件后再确认写入。'))),
      element('section',{},element('h3',{},'设备和软件范围'),element('p',{},'界面只采用 UV-K10 Pro / K8 的数据布局。Android 包中的 K82、UV5 配置不会用于此工作区。当前固定固件参考为 ENG 8.02.16；识别失败或版本不符时，设备写入应由控制器保持关闭。')),
      element('section',{},element('h3',{},'广播存台'),element('p',{},'Si4732 提供 FM、LW、MW、SW 编辑视图；BK1080 提供 FM 编辑视图，两者共用 FM 存台。切换视图不会修改设备的接收芯片配置。')),
      element('section',{},element('h3',{},'浏览器连接'),element('p',{},'Web Serial、WebUSB、Web Bluetooth 的可用性取决于浏览器、操作系统及设备授权。请使用 HTTPS 或 localhost；蓝牙连接需要同型号确认的 GATT UUID。'),element('p',{},'连接的 HELLO 流程会同步设备 RTC。USB 标识或参数版本值不能单独确认机型。')),
      element('section',{},element('h3',{},'数据来源'),element('p',{},'演示工作区由合成输入生成，并不来自实机。未知字段保留原始字节；只读或未确认字段不在通用表单中自动修正。写入结果需以读回核对为准。')));
    dialog.append(content,element('footer',{class:'modal-footer'},button('知道了',()=>dialog.close(),{tone:'primary'})));show(dialog);
  }

  function capturedGridControl(event) {
    if(!(state.inlineDraft||state.inlinePending)||event.target?.closest?.('dialog,[data-inline-editor],.grid-edit-actions'))return null;
    const control=event.target?.closest?.('button,input[type="checkbox"]');
    if(!control||control.disabled)return null;
    if(control.matches('button[data-record-target][data-edit-key]'))return {control,intent:{kind:'cell',target:JSON.parse(control.dataset.recordTarget),key:control.dataset.editKey,view:state.view}};
    const change=control.matches('input[type="checkbox"]')&&host.contains(control),handler=controlEvents.get(control)?.get(change?'change':'click');
    if(!handler)return null;
    const checked=change?(event.type==='pointerdown'?!control.checked:control.checked):undefined;
    return {control,intent:{kind:'action',run:()=>handler.call(control,{target:change?{checked}:control,currentTarget:control,preventDefault(){},stopPropagation(){}})}};
  }
  document.addEventListener('pointerdown',event=>{
    host.querySelectorAll('.grid-more-actions[open]').forEach(menu=>{if(!menu.contains(event.target))menu.open=false;});
    consumedPointerControl=null;
    if((state.inlineDraft||state.inlinePending)&&event.target?.closest?.('.grid-edit-actions')){event.preventDefault();return;}
    const captured=capturedGridControl(event);if(!captured)return;
    // Capture the stable operation before blur can remove its DOM node. The
    // matching click is consumed, never replayed on a detached old element.
    event.preventDefault();event.stopPropagation();consumedPointerControl=captured.control;
    void requestGridTransition(captured.intent);
  },{capture:true,signal:abort.signal});
  document.addEventListener('pointerup',()=>{
    const control=consumedPointerControl,timer=setTimeout(()=>{timers.delete(timer);if(consumedPointerControl===control)consumedPointerControl=null;},0);timers.add(timer);
  },{capture:true,signal:abort.signal});
  document.addEventListener('click',event=>{
    const control=event.target?.closest?.('button,input[type="checkbox"]');
    if(control&&control===consumedPointerControl){consumedPointerControl=null;event.preventDefault();event.stopImmediatePropagation();return;}
    const captured=capturedGridControl(event);if(!captured)return;
    event.preventDefault();event.stopImmediatePropagation();void requestGridTransition(captured.intent);
  },{capture:true,signal:abort.signal});

  listen(host,'focusout',event=>{
    if(renderDepth||!event.target?.isConnected||!state.inlineDraft||!event.target.closest?.('.grid-toolbar,.table-footer')
      ||event.relatedTarget?.closest?.('.grid-toolbar,.table-footer,[data-inline-editor],.grid-edit-actions'))return;
    void requestGridTransition({kind:'close',focus:false});
  });
  document.addEventListener('keydown',event=>{if(event.key==='Escape')host.querySelectorAll('.grid-more-actions[open]').forEach(menu=>{menu.open=false;});},{signal:abort.signal});

  listen(window,'beforeunload',event=>{if(inlineChanged(state.inlineDraft)||state.inlinePending){event.preventDefault();event.returnValue='';}});

  listen(byId('connect-button'),'click',()=>model.connection.state==='connected'?invoke('disconnect'):openConnection());
  listen(byId('authenticate-button'),'click',openAuthentication);
  listen(byId('read-button'),'click',()=>invoke('read',{scope:'all'}));
  listen(byId('write-button'),'click',()=>invoke('preview-write'));
  listen(byId('import-button'),'click',importFile);
  listen(byId('import-file'),'change',event=>{const file=event.target.files?.[0];event.target.value='';if(file)void invoke('import',{file});});
  listen(byId('cancel-button'),'click',()=>invoke('cancel'));
  listen(byId('help-button'),'click',openHelp);
  listen(byId('menu-button'),'click',()=>{const open=byId('sidebar').classList.toggle('is-open');byId('mobile-scrim').hidden=!open;byId('menu-button').setAttribute('aria-expanded',String(open));});
  listen(byId('mobile-scrim'),'click',closeNavigation);
  document.querySelectorAll('.nav-item').forEach(el=>listen(el,'click',()=>navigate(el.dataset.view)));
  listen(byId('confirm-dialog'),'close',()=>{if(confirmResolve){confirmResolve(false);confirmResolve=null;}});
  listen(byId('authentication-dialog'),'close',()=>{const password=byId('authentication-dialog').querySelector('input[type="password"]');if(password)password.value='';});
  listen(byId('credentials-dialog'),'close',()=>{byId('credentials-dialog').querySelectorAll('input[type="password"]').forEach(input=>{input.value='';});});
  for(const dialog of dialogs)listen(dialog,'click',event=>{if(event.target===dialog){const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close();}});
  render();
  return {render,toast,openEditor,openCredentials,openWritePreview,closeDialog,setBusy,confirm,navigate,destroy(){invalidateInline();abort.abort();for(const timer of timers)clearTimeout(timer);timers.clear();closeDialog();if(confirmResolve){confirmResolve(false);confirmResolve=null;}}};
}

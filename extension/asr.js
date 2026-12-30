'use strict';

// 只缓存用户主动选择的模型。录制数据和识别结果不进入 IndexedDB。
async function modelStore(action,blob){
 const db=await new Promise((resolve,reject)=>{
  const request=indexedDB.open('tabrecorder-asr',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('models');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 });
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction('models',action==='read'?'readonly':'readwrite');
   const store=tx.objectStore('models');
   const request=action==='read'?store.get('zh-en'):action==='save'?store.put(blob,'zh-en'):store.delete('zh-en');
   tx.oncomplete=()=>resolve(request.result);
   tx.onabort=()=>reject(tx.error);
  });
 }finally{db.close()}
}

function createTranscription(){
 const {show}=i18n;
 const toggle=$('transcribe'),picker=$('modelFiles'),live=$('live');
 const list=live.querySelector('.cues'),draft=$('draft'),copy=live.querySelector('button');
 let worker,job,phase='off',generation=0,loadingTimer,canClear=false;
 toggle.checked=false;
 function sync(){
  $('modelOptions').hidden=$('textFiles').hidden=!toggle.checked;
  $('modelImport').hidden=phase!=='select';
  $('chooseModel').disabled=$('forgetModel').disabled=!!active;
  $('forgetModel').hidden=phase!=='ready'&&!(phase==='select'&&canClear);
 }
 function status(next,key){
  phase=next;
  if(key)show('modelStatus',key);
  if(active)ready();else settings();
 }
 function release(){
  generation++;
  clearTimeout(loadingTimer);
  worker?.terminate();
  worker=null;
 }
 function fail(){
  release();
  if(job){
   job.problem='asr.interrupted';
   $('liveStatus').hidden=false;
   show('liveStatus',job.problem);
   draft.textContent='';
   copy.disabled=!job.cues.length;
   job.resolve();
   job=null;
  }
  status('select','asr.failed');
 }
 function receive(data,statusKey){
  if(data.type==='error')return fail();
  if(data.type==='ready'){
   clearTimeout(loadingTimer);
   status('ready',statusKey);
   return;
  }
  if(!job)return;
  if(data.type==='feed')job.pending--;
  const cue=asrCore.cue(data,data.seconds,job.cues.at(-1)?.end||0);
  if(cue&&data.final){
   job.cues.push(cue);
   const follow=list.scrollHeight-list.scrollTop-list.clientHeight<32;
   appendCue(list,cue);
   if(follow)list.scrollTop=list.scrollHeight;
  }
  const partial=cue&&!data.final?cue.text:'';
  if(draft.textContent!==partial)draft.textContent=partial;
  if(partial)draft.scrollTop=draft.scrollHeight;
  copy.disabled=!job.cues.length&&!draft.textContent;
  if(cue)$('liveStatus').hidden=true;
  if(data.type==='finish'){
   job.resolve();
   job=null;
  }
 }

 async function load(selected){
  release();
  const current=generation;
  if(!selected)canClear=false;
  status('loading','asr.loading');
  let blob,pack,cached=false,warning=false;
  try{
   if(selected)blob=asrCore.pack(selected);
   else{
    try{blob=await modelStore('read');cached=!!blob}catch{warning=true}
    if(current!==generation)return;
    canClear=cached;
    if(!blob)return status('select',warning?'asr.storage':'asr.need');
   }
   pack=await asrCore.verify(blob);
   if(current!==generation)return;
   if(!pack)return status('select','asr.invalid');
   canClear=true;
   if(selected&&$('rememberModel').checked){
    try{
     await modelStore('save',new Blob([pack]));
     cached=true;
    }catch{warning=true}
    if(current!==generation)return;
   }
   const url=chrome.runtime.getURL('asr-worker.js');
   try{worker=new Worker(url)}finally{if(url.startsWith('blob:'))URL.revokeObjectURL(url)}
   const statusKey=warning?'asr.temporary':cached?'asr.cached':'asr.ready';
   worker.onmessage=({data})=>{if(current===generation)receive(data,statusKey)};
   worker.onerror=worker.onmessageerror=()=>{if(current===generation)fail()};
   loadingTimer=setTimeout(fail,30000);
   worker.postMessage({type:'load',pack},[pack]);
  }catch{if(current===generation)fail()}
 }
 toggle.onchange=()=>{
  if(toggle.checked)load();
  else{release();status('off')}
 };
 $('chooseModel').onclick=()=>picker.click();
 picker.onchange=()=>{
  const files=Array.from(picker.files);
  picker.value='';
  if(files.length&&!active)load(files);
 };
 $('forgetModel').onclick=async()=>{
  if(active)return;
  release();
  const current=generation;
  status('loading','asr.clearing');
  let message='asr.cleared';
  try{await modelStore('clear')}catch{message='asr.clearFailed'}
  if(current===generation){
   canClear=message==='asr.clearFailed';
   status('select',message);
  }
 };

 function appendCue(node,cue){
  const row=document.createElement('p'),time=document.createElement('span');
  time.textContent=asrCore.stamp(cue.start).split(',')[0];
  row.append(time,document.createTextNode(cue.text));
  node.append(row);
 }
 function enableCopy(button,read){
  let timer;
  button.onclick=async()=>{
   try{
    await navigator.clipboard.writeText(read());
    show(button,'asr.copied');
   }catch{show(button,'asr.copyFailed')}
   clearTimeout(timer);
   timer=setTimeout(()=>show(button,'asr.copy'),2400);
  };
 }
 function begin(r){
  if(!toggle.checked)return;
  const session={pending:0,cues:[],problem:''};
  session.done=new Promise(resolve=>{session.resolve=resolve});
  job=r.transcript=session;
  list.replaceChildren();
  draft.textContent='';
  live.hidden=$('liveStatus').hidden=false;
  show('liveStatus','asr.listening');
  copy.disabled=true;
  enableCopy(copy,()=>[asrCore.plain(session.cues),draft.textContent].filter(Boolean).join('\n'));
  try{worker.postMessage({type:'begin',format:r.c.fmt})}catch{fail()}
 }
 function feed(r,block,frames){
  if(!job||r.transcript!==job)return;
  if(job.pending>=10)return fail();
  try{
   const fmt=r.c.fmt;
   // WAV 仍在使用原缓冲区。只将有效采样的副本转交给识别线程。
   const pcm=block.slice(0,frames*fmt.align);
   job.pending++;
   worker.postMessage({type:'feed',pcm,seconds:r.frames/fmt.rate},[pcm.buffer]);
  }catch{fail()}
 }
 async function finish(r){
  if(!r.transcript)return;
  if(job){
   const timer=setTimeout(fail,3000);
   try{
    worker.postMessage({type:'finish',seconds:r.frames/r.c.fmt.rate});
    await r.transcript.done;
   }catch{fail()}finally{clearTimeout(timer)}
  }
  live.hidden=true;
  list.replaceChildren();
  copy.onclick=null;
  draft.textContent='';
 }
 function render(entry,cues){
  if(!cues?.length)return;
  const section=entry.querySelector('.transcript'),rows=section.querySelector('.cues');
  section.hidden=false;
  for(const cue of cues)appendCue(rows,cue);
  enableCopy(section.querySelector('button'),()=>asrCore.plain(cues));
 }
 return {sync,begin,feed,finish,render,get available(){return !toggle.checked||phase==='ready'}};
}

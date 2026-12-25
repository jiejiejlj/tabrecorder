'use strict';
const $=id=>document.getElementById(id);
const {t,formatNumber}=i18n;

// 只更新已经显示的文字。保留当前状态、媒体节点和下载地址，移除记录后绑定随节点释放。
const bindings=new WeakMap();
function render(message){
 return typeof message==='function'?message():t(message);
}
function renderBound(node){
 const {message,aria}=bindings.get(node);
 const value=render(message);
 if(aria)node.setAttribute('aria-label',value);
 else if(node.textContent!==value)node.textContent=value;
}
function show(target,message,aria=false){
 const node=typeof target==='string'?$(target):target;
 if(!bindings.has(node))node.dataset.localized='';
 bindings.set(node,{message,aria});
 renderBound(node);
}
function message(key,params){
 return ()=>t(key,params);
}
function updateTitle(){
 document.title=($('stage').dataset.mode==='rec'?'● ':'')+$('status').textContent+' · TabRecorder';
}
i18n.init();
for(const {locale,name} of i18n.getLocales()){
 const option=new Option(name,locale);
 option.lang=locale;
 $('language').add(option);
}
$('language').value=i18n.getLocale();
$('language').onchange=()=>i18n.setLocale($('language').value);
i18n.onChange(locale=>{
 $('language').value=locale;
 document.querySelectorAll('[data-localized]').forEach(renderBound);
 updateTitle();
 requestAnimationFrame(positionHelp);
});
for(const option of $('bits').options)show(option,message('audio.bits',{bits:Number(option.value)}));
for(const option of $('rate').options)show(option,()=>formatNumber(option.value/1000)+' kHz');
for(const option of $('limit').options){
 if(option.hasAttribute('data-i18n'))continue;
 const seconds=Number(option.value);
 const hours=seconds%3600===0;
 show(option,message(hours?'timer.hours':'timer.minutes',{count:seconds/(hours?3600:60)}));
}

// 由浏览器处理点击、键盘和点按外部关闭。鼠标悬停只临时预览。
function positionHelp(){
 const tip=document.querySelector('[popover]:popover-open');
 if(!tip)return;
 const button=document.querySelector('[popovertarget="'+tip.id+'"]');
 const rect=button.getBoundingClientRect(),gap=8;
 const {clientWidth,clientHeight}=document.documentElement;
 if(rect.bottom<=0||rect.top>=clientHeight){tip.hidePopover();return}
 const left=rect.left+(rect.width-tip.offsetWidth)/2;
 const above=rect.top-2*gap,below=clientHeight-rect.bottom-2*gap;
 tip.style.maxHeight=Math.floor(Math.max(above,below))+'px';
 const top=above>=tip.offsetHeight?rect.top-gap-tip.offsetHeight:rect.bottom+gap;
 tip.style.left=Math.max(gap,Math.min(left,clientWidth-tip.offsetWidth-gap))+'px';
 tip.style.top=Math.max(gap,top)+'px';
}
function setupHelp(button){
 const tip=$(button.getAttribute('popovertarget'));
 let preview=false,timer;
 button.setAttribute('aria-describedby',tip.id);
 tip.onbeforetoggle=e=>{
  button.setAttribute('aria-expanded',String(e.newState==='open'));
  if(e.newState==='open')requestAnimationFrame(positionHelp);
  else preview=false;
 };
 button.onpointerenter=e=>{
  if(e.pointerType!=='mouse')return;
  clearTimeout(timer);
  timer=setTimeout(()=>{
   if(document.querySelector('[popover]:popover-open')||!button.matches(':hover'))return;
   preview=true;
   tip.showPopover();
  },300);
 };
 button.onclick=e=>{
  clearTimeout(timer);
  // 点击已预览的问号时保留说明，第二次点击再收起。
  if(preview){e.preventDefault();preview=false}
 };
 button.onpointerleave=tip.onpointerleave=()=>{
  clearTimeout(timer);
  if(preview)timer=setTimeout(()=>{if(preview)tip.hidePopover()},160);
 };
 tip.onpointerenter=()=>clearTimeout(timer);
}
document.querySelectorAll('[popovertarget]').forEach(setupHelp);
window.addEventListener('scroll',positionHelp);
window.addEventListener('resize',positionHelp);
document.addEventListener('focusin',e=>{
 const tip=document.querySelector('[popover]:popover-open');
 if(tip&&!tip.contains(e.target)&&e.target.getAttribute('popovertarget')!==tip.id)tip.hidePopover();
});

const presets={
 speech:[16000,1,16],voice:[24000,1,16],stereo:[44100,2,16],edit:[48000,2,24]
};
const names=['rate','channels','bits'];
const segmentBytes=2000000000;
function formatOf(rate,channels,bits){
 const align=channels*bits/8;
 return {rate,channels,bits,align,bps:rate*align,header:bits>16?68:44,partBytes:Math.floor(segmentBytes/(rate*align))*rate*align};
}
function audioFormat(wav){
 return formatOf(...(wav?names.map(id=>Number($(id).value)):presets.speech));
}
function formatText(fmt){
 return t('audio.format',{rate:fmt.rate/1000,bits:fmt.bits,channels:t(fmt.channels===1?'audio.mono':'audio.stereo')});
}
function readDuration(){
 const x=$('limit').value;
 if(x==='manual')return Infinity;
 if(x!=='custom')return Number(x);
 const fields=['hours','minutes','seconds'].map($);
 if(fields.some(f=>!f.validity.valid||!Number.isInteger(f.valueAsNumber)))return NaN;
 const [h,m,s]=fields.map(f=>f.valueAsNumber);
 return h*3600+m*60+s;
}
function updateSettings(e){
 const field=e?.target?.id;
 if(field==='preset'&&presets[$('preset').value]){
  const values=presets[$('preset').value];
  names.forEach((name,i)=>$(name).value=values[i]);
 }else if(names.includes(field)){
  const values=names.map(name=>Number($(name).value));
  $('preset').value=Object.keys(presets).find(k=>presets[k].every((v,i)=>values[i]===v))||'custom';
 }
 settings();
}
function timer(limit,seconds,running){
 const timed=Number.isFinite(limit)&&limit>0;
 show('remaining',timed?message(running?'timer.remaining':'timer.limit',{time:clock(Math.ceil(Math.max(0,limit-seconds)))}):
  limit===Infinity?'timer.noLimit':'timer.invalid');
 $('extend').hidden=$('untimed').hidden=!(running&&timed);
}
function changeTimer(extend){
 const r=active;if(!r||!r.started||r.stopping)return;
 r.c.limit=extend?r.c.limit+600:Infinity;
 timer(r.c.limit,r.frames/r.c.fmt.rate,true);
 estimate(r.c);
}
function estimate(c){
 const timed=Number.isFinite(c.limit)&&c.limit>0;
 const seconds=c.limit===Infinity?3600:c.limit;
 const video=c.video?seconds*(c.profile.bits+128000)/8:0;
 const wav=c.wav?seconds*c.fmt.bps:0;
 const parts=c.wav&&timed?Math.ceil(wav/c.fmt.partBytes):Number(c.wav);
 const count=Number(c.video)+parts;
 const mediaCount=message(timed?'output.files':'output.formats',{count});
 show('count',$('transcribe').checked?()=>t('asr.count',{media:mediaCount()}):mediaCount);
 show('estimate',seconds>0?()=>t(timed?'output.total':'output.hourly',{size:size(video+wav)}):'output.unknown');
 show('videoSize',()=>seconds>0?size(video):'—');
 show('wavSize',()=>seconds>0?size(wav):'—');
 show('wavLabel',parts>1?message('output.parts',{count:parts}):'output.audio');
}
function refreshOptions(c){
 const fmt=c.fmt;
 $('meetingOptions').hidden=$('sources').hidden=!c.meeting;
 $('quietOption').hidden=$('quietTip').hidden=c.meeting;
 $('outputOptions').hidden=c.mode==='audio';
 const wavOnly=$('output').querySelector('[value=wav]');
 wavOnly.disabled=wavOnly.hidden=!c.meeting;
 if(!c.meeting)$('mic').checked=false;
 if(c.mode==='screen'&&$('output').value==='wav')$('output').value='both';
 show('micTip',c.mic?'mic.enabledTip':'mic.disabledTip');
 micStatus(c.mic);
 $('videoOptions').hidden=$('videoFile').hidden=!c.video;
 $('audioOptions').hidden=$('wavFile').hidden=!c.wav;
 show('videoFormat',c.types.length?()=>formatName(c.types[0][0]):'output.unavailable');
 $('customTime').hidden=$('limit').value!=='custom';
 $('error').hidden=c.limit>0;
 show('error','error.duration');
 show('quietTip',$('quiet').checked?'audio.mutedTip':'audio.playbackTip');
 show('audioTitle',()=>$('preset').selectedOptions[0].textContent+' · WAV');
 show('sumRate',()=>formatNumber(fmt.rate/1000)+' kHz');
 show('sumCh',fmt.channels===1?'audio.mono':'audio.stereo');
 show('sumBits',message('audio.bits',{bits:fmt.bits}));
 const tip=fmt.bits!==16?message('audio.bitTip',{bits:fmt.bits}):fmt.channels===2?'audio.stereoTip':'audio.sampleTip';
 show('audioTip',c.video?()=>t('audio.wavOnly',{tip:render(tip)}):tip);
 $('audioPanel').hidden=c.video;
 document.querySelector('figure').hidden=!c.video;
 show('audioDescription',()=>t(c.mic?'audio.mixSize':'audio.tabSize',{size:size(fmt.bps*60)}));
 timer(c.limit,0,false);estimate(c);
}
// 异步错误保留翻译键，保存完成后仍能随界面切换语言。
class RecorderError extends Error {}
function errorKey(error,fallback){
 return error instanceof RecorderError?error.message:fallback;
}
function wavHeader(n,f){
 const b=new ArrayBuffer(f.header),d=new DataView(b);
 function tag(i,s){for(const c of s)d.setUint8(i++,c.charCodeAt(0))}
 function u16(i,v){d.setUint16(i,v,true)}
 function u32(i,v){d.setUint32(i,v,true)}
 if(!Number.isSafeInteger(n)||n<0||n%f.align||n+f.header+(n%2)-8>0xffffffff)throw new RecorderError('error.wavSize');
 const ext=f.bits>16;
 tag(0,'RIFF');u32(4,n+f.header+(n%2)-8);tag(8,'WAVE');tag(12,'fmt ');u32(16,ext?40:16);
 u16(20,ext?65534:1);u16(22,f.channels);u32(24,f.rate);u32(28,f.bps);u16(32,f.align);u16(34,f.bits);
 if(ext){
  u16(36,22);u16(38,f.bits);u32(40,f.channels===1?4:3);
  new Uint8Array(b,44,16).set([1,0,0,0,0,0,16,0,128,0,0,170,0,56,155,113]);
 }
 tag(f.header-8,'data');u32(f.header-4,n);
 return b;
}
function openPart(r){
 const sink=new Sink(r,'wav','audio/wav');
 const id=++r.part;
 sink.name=r.name+(id>1?'_part'+String(id).padStart(2,'0'):'')+'.wav';
 r.sinks.push(sink);r.wav=sink;return sink;
}
function commitBlocks(r){
 if(!r.blocks.length)return;
 const f=r.c.fmt;
 let b=new Blob(r.blocks.splice(0));
 while(b.size){
  if(r.wav.n===f.partBytes){
   const prev=r.wav;
   prev.result=prev.close().then(file=>({file}),error=>{end(r,'reason.part');return {error}});
   const next=openPart(r);
   if(r.dir)next.queue=next.open().catch(e=>{next.failed=errorKey(e,'error.nextFile');end(r,'reason.part')});
  }
  const n=Math.min(b.size,f.partBytes-r.wav.n);
  r.wav.push(b.slice(0,n));b=b.slice(n);
 }
}

const capable=!!(window.isSecureContext&&navigator.mediaDevices?.getDisplayMedia&&window.AudioContext&&window.AudioWorkletNode);
const profiles={
 '1080':{width:1920,height:1080,fps:30,bits:5500000},
 'slides':{width:1920,height:1080,fps:15,bits:3200000},
 '720':{width:1280,height:720,fps:24,bits:2400000}
};
const formats=[
 ['mp4','video/mp4;codecs="avc1.640028,mp4a.40.2"'],
 ['mp4','video/mp4;codecs="avc1.42E028,mp4a.40.2"'],
 ['webm','video/webm;codecs=vp9,opus'],['webm','video/webm;codecs=vp8,opus'],
 ['webm','video/webm']
];
const modeNames={screen:'mode.screen',audio:'mode.audio',meeting:'mode.meeting'};
let folder=null,active=null;
function config(){
 const mode=document.querySelector('input[name=mode]:checked').value;
 const meeting=mode==='meeting',output=$('output').value;
 const video=mode!=='audio'&&!(meeting&&output==='wav');
 const wav=!video||output!=='video';
 return {mode,meeting,mic:meeting&&$('mic').checked,video,wav,fmt:audioFormat(wav),profile:profiles[$('quality').value],limit:readDuration(),
  types:formats.filter(([ext,mime])=>($('codec').value==='auto'||ext==='webm')&&window.MediaRecorder?.isTypeSupported(mime))};
}
function clock(s){return [Math.floor(s/3600),Math.floor(s/60)%60,Math.floor(s)%60].map(x=>String(x).padStart(2,'0')).join(':')}
function size(n){return n>=1e9?formatNumber(n/1e9,2)+' GB':formatNumber(n/1e6,1)+' MB'}
function showSize(bytes){show('size',()=>size(bytes))}
function formatName(ext){return ext==='webm'?'WebM':ext.toUpperCase()}
function label(mode,headline,body){
 $('stage').dataset.mode=mode;
 show('status',headline);
 show('msg',body);
 updateTitle();
}
function ready(c=config()){
 const can=capable&&(!c.video||c.types.length>0);
 transcription.sync();
 const running=!!active?.started;
 $('start').disabled=!!active||!can||!transcription.available||!(c.limit>0);
 $('start').hidden=running;
 show('startLabel',active?'action.connecting':c.mic?'action.shareMic':$('result').hidden?'action.start':'action.again');
 $('stop').hidden=!running;
 $('stop').disabled=!running||active.stopping;
 show('stop',active?.stopping?'action.saving':'action.stop');
 for(const field of $('setup').querySelectorAll('input,select'))field.disabled=!!active;
 show('limitLabel',running?'timer.initial':'timer.duration');
 $('folderActions').hidden=!!active||!window.showDirectoryPicker;
 show('saveTip',folder?'storage.folderTip':active?'storage.activeTip':'storage.manualTip');
 return can&&c.limit>0;
}
function settings(){
 if(active)return;
 $('clock').textContent='00:00:00';
 showSize(0);
 show('meterText','audio.level');
 const c=config(),can=ready(c);
 show('destination',folder?message('storage.folder',{folder:folder.name}):'storage.default');
 show('folder',folder?'storage.change':'storage.choose');
 $('unset').hidden=!folder;
 refreshOptions(c);
 show('format',()=>[c.video&&c.types.length?formatName(c.types[0][0]):'',c.wav?'WAV':''].filter(Boolean).join(' + '));
 show('previewTitle',c.meeting?'preview.meeting':'preview.screen');
 show('previewHint',c.meeting?'preview.meetingHint':'preview.screenHint');
 if(!(c.limit>0))label('err','error.checkDuration','error.duration');
 else if(!can)label('err','error.unavailable',capable?'error.noEncoder':'error.browser');
 else if(!transcription.available)label('idle','asr.title','asr.before');
 else if(c.meeting)label('idle','status.ready',c.mic?'status.meetingMic':'status.meeting');
 else label('idle','status.ready','status.screen');
}
class Sink{
 constructor(session,ext,mime){
  this.session=session;this.ext=ext;this.wav=ext==='wav';this.mime=mime;this.name=session.name+'.'+ext;
  this.n=0;this.queue=Promise.resolve();this.parts=[];this.failed='';
 }
 async open(){
  if(!this.session.dir)return;
  const dir=this.session.dir;
  this.handle=await dir.getFileHandle(this.name,{create:true});
  if((await this.handle.getFile()).size)throw new RecorderError('error.exists');
  this.out=await this.handle.createWritable();
  if(this.wav)await this.out.write(wavHeader(0,this.session.c.fmt));
 }
 push(b){
  if(this.failed||!b.size)return;
  this.n+=b.size;
  if(!this.session.dir){this.parts.push(b);return}
  this.queue=this.queue.then(()=>this.failed?undefined:this.out.write(b)).catch(e=>{
   this.failed=errorKey(e,'error.write');end(this.session,'reason.write');
  });
 }
 async close(){
  await this.queue;
  if(this.failed||!this.n){
   await this.abort();throw new RecorderError(this.failed||'error.empty');
  }
  const fmt=this.session.c.fmt;
  const pad=this.wav&&this.n%2?new Uint8Array(1):new Uint8Array(0);
  if(this.out){
   if(pad.length)await this.out.write(pad.buffer);
   if(this.wav)await this.out.write({type:'write',position:0,data:wavHeader(this.n,fmt)});
   await this.out.close();this.out=null;
   const file=await this.handle.getFile();
   if(file.size!==this.n+(this.wav?fmt.header+pad.length:0))throw new RecorderError('error.size');
   return file;
  }
  const blob=new Blob(this.wav?[wavHeader(this.n,fmt),...this.parts,pad]:this.parts,{type:this.mime});
  this.parts=[];return blob;
 }
 async abort(){
  if(this.out)await this.out.abort().catch(()=>{});
 }
}
// 结果只属于当前页面。每份文件有独立的下载状态和一个可释放的预览地址。
function updateResults(entry){
 const list=$('recordings');
 if(entry){
  const pending=entry.querySelectorAll('.pending').length;
  const progress=entry.querySelector('.progress');
  show(progress,pending?message('results.pending',{count:pending}):entry.querySelector('.saved')?'results.saved':'results.requested');
  progress.classList.toggle('waiting',pending>0);
 }
 const count=list.childElementCount,pending=list.querySelectorAll('.pending').length;
 show('resultCount',()=>[t('results.count',{count}),pending?t('results.pending',{count:pending}):''].filter(Boolean).join(' · '));
 $('result').hidden=!count;
}
function addFile(entry,s,blob){
 const row=$('file').content.firstElementChild.cloneNode(true);
 const button=row.querySelector('.save');
 const ext=formatName(s.ext);
 row.querySelector('b').textContent=s.name;
 const bytes=blob.size,fmt=s.wav?s.session.c.fmt:null;
 show(row.querySelector('.info'),()=>[bytes<100000?formatNumber(bytes)+' B':size(bytes),fmt?formatText(fmt):''].filter(Boolean).join('　'));
 show(row.querySelector('.fileState'),s.handle?message('results.savedTo',{folder:s.session.dir.name}):'results.waiting');
 row.classList.add(s.handle?'saved':'pending');
 show(button,message(s.handle?'results.copy':'results.download',{format:ext}));
 button.dataset.url=URL.createObjectURL(blob);
 entry.querySelector('.fileList').append(row);
 if(s.ext==='txt'||s.ext==='srt')return;
 const player=document.createElement(s.wav?'audio':'video');
 player.controls=true;player.preload='none';player.playsInline=true;
 player.setAttribute('controlslist','nodownload');
 show(player,message('results.preview',{name:s.name}),true);
 player.src=button.dataset.url;
 if(s.wav&&s.session.part>1)row.firstElementChild.append(player);
 else entry.querySelector('.players').append(player);
}
function addRecording(r,files,report){
 const entry=$('recording').content.firstElementChild.cloneNode(true);
 i18n.translate(entry);
 const {mode,mic,fmt}=r.c,date=r.date,count=files.length,duration=clock(r.frames/fmt.rate);
 const title=()=>t(modeNames[mode])+'　'+i18n.formatDate(date);
 show(entry.querySelector('.sessionName'),title);
 show(entry.querySelector('.sessionInfo'),()=>[duration,t('output.files',{count}),mic?t('results.mic'):''].filter(Boolean).join(' · '));
 show(entry.querySelector('.report'),report);
 show(entry.querySelector('.remove'),()=>t('results.removeLabel',{title:title()}),true);
 transcription.render(entry,r.transcript?.cues);
 for(const {sink,blob} of files)addFile(entry,sink,blob);
 for(const group of $('recordings').querySelectorAll('details[open]'))group.open=false;
 $('recordings').prepend(entry);
 updateResults(entry);
}
function downloadFile(button){
 const row=button.closest('.files');
 const name=row.querySelector('b').textContent;
 const saved=row.classList.contains('saved');
 const warning=row.classList.contains('requested')?'confirm.repeat':saved?'confirm.copy':'';
 if(warning&&!confirm(t(warning,{name})))return;
 const link=document.createElement('a');
 link.href=button.dataset.url;link.download=name;link.click();
 row.classList.remove('pending');row.classList.add('requested');
 if(!saved)show(row.querySelector('.fileState'),'results.verify');
 show(button,message('results.retry',{format:formatName(name.split('.').pop())}));
 updateResults(row.closest('.recording'));
}
function removeRecording(entry){
 if(!confirm(t(entry.querySelector('.pending')?'confirm.removePending':'confirm.remove')))return;
 for(const player of entry.querySelectorAll('video,audio')){
  player.pause();player.removeAttribute('src');player.load();
 }
 for(const button of entry.querySelectorAll('.save'))URL.revokeObjectURL(button.dataset.url);
 entry.remove();updateResults();
 if(!active&&$('result').hidden)settings();
}
$('recordings').onclick=e=>{
 if(e.target.matches('.save'))downloadFile(e.target);
 if(e.target.matches('.remove'))removeRecording(e.target.closest('.recording'));
};
$('recordings').addEventListener('toggle',e=>{
 if(!e.target.open)for(const player of e.target.querySelectorAll('audio,video'))player.pause();
},true);
function micStatus(selected,track){
 const live=track?.readyState==='live';
 $('toggleMic').hidden=!live;
 show('toggleMic',track?.enabled?'mic.pause':'mic.resume');
 $('micState').classList.toggle('enabled',selected);
 show('micState',!selected?'mic.off':!live?'mic.pending':!track.enabled?'mic.paused':track.muted?'mic.muted':'mic.live');
}
function releaseMic(r){
 r.mic?.stop();
 $('mic').checked=false;
 micStatus(false);
}
async function requestMic(r){
 label('busy','mic.request','mic.permission');
 // 共享可能在麦克风授权框尚未关闭时结束。迟到的授权也必须立即释放。
 const controller=new AbortController();
 const cancelled=new Promise((_,reject)=>{
  for(const track of [r.screen,r.audio]){
   track.addEventListener('ended',()=>reject(new RecorderError('error.sharingEnded')),{signal:controller.signal});
  }
 });
 try{
  const request=navigator.mediaDevices.getUserMedia({
   audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false
  }).then(stream=>{
   if(controller.signal.aborted){stream.getTracks().forEach(t=>t.stop());return}
   return stream.getAudioTracks()[0];
  },()=>{throw new RecorderError('error.micPermission')});
  r.mic=await Promise.race([request,cancelled]);
 }finally{controller.abort()}
 if(r.mic?.readyState!=='live')throw new RecorderError('error.noMic');
 r.mic.onmute=r.mic.onunmute=()=>{if(r===active&&r.started&&!r.stopping)micStatus(true,r.mic)};
 r.mic.onended=()=>end(r,'reason.mic');
}
function audioInput(r){
 const ctx=r.mixer||r.context;
 const tab=ctx.createMediaStreamSource(new MediaStream([r.audio]));
 if(!r.mic)return tab;
 // 两路各预留一半幅度。只送入编码器和静音的 PCM 处理节点，不监听麦克风。
 const mix=ctx.createGain();
 mix.gain.value=0.5;
 tab.connect(mix);
 r.micGain=ctx.createGain();
 ctx.createMediaStreamSource(new MediaStream([r.mic])).connect(r.micGain).connect(mix);
 if(!r.c.video)return mix;
 const destination=ctx.createMediaStreamDestination();
 mix.connect(destination);
 r.mixed=destination.stream;
 return r.mixer?r.context.createMediaStreamSource(r.mixed):mix;
}
function videoRecorder(r){
 const stream=r.mixed?new MediaStream([r.screen,...r.mixed.getAudioTracks()]):r.stream;
 for(const [ext,mimeType] of r.c.types){
  try{
   const rec=new MediaRecorder(stream,{videoBitsPerSecond:r.c.profile.bits,audioBitsPerSecond:128000,mimeType});
   const sink=new Sink(r,ext,mimeType);r.sinks.push(sink);r.rec=rec;r.video=sink;
   r.recDone=new Promise(ok=>{rec.onstop=ok});
   rec.ondataavailable=e=>{if(e.data?.size)sink.push(e.data)};
   rec.onerror=()=>{r.failure='error.encoder';end(r,'reason.encoder')};
   return;
  }catch(e){}
 }
 throw new RecorderError('error.webm');
}
function showVideoInfo(r){
 const s=r.screen.getSettings(),fmt=r.c.fmt;
 const video=r.c.video?[formatName(r.video.ext)+(r.wav?' + WAV':''),s.width&&s.height?s.width+' × '+s.height:'',
  s.frameRate?Math.round(s.frameRate)+' fps':''].filter(Boolean).join('　'):'';
 show('format',()=>video||'WAV　'+formatText(fmt));
}
function update(r,block){
 if(r!==active||r.done)return;
 if(block==='end'){r.ack?.();return}
 if(!r.started)return;
 const f=r.c.fmt,peak=block.peak;
 const frames=Math.min(r.c.limit*f.rate-r.frames,block.pcm.length/f.align);
 if(!(frames>0))return;
 r.frames+=frames;
 transcription.feed(r,block.pcm,frames);
 if(r.wav){
  r.blocks.push(block.pcm.subarray(0,frames*f.align));
  if(r.blocks.length>=10)commitBlocks(r);
 }
 if(peak>24/32768)r.sound=r.frames;
 const seconds=r.frames/f.rate;
 $('clock').textContent=clock(seconds);
 showSize((r.video?.n||0)+(r.wav?r.frames*f.align:0));
 const db=20*Math.log10(peak);
 $('level').style.width=Math.max(0,Math.min(100,(db+60)*100/60))+'%';
 show('meterText',peak?()=>formatNumber(db,1)+' dBFS':'audio.silent');
 if(r.stopping)return;
 timer(r.c.limit,seconds,true);
 if((r.frames-r.sound)/f.rate>8)show('msg','status.silent');
 else if(r.c.video&&r.screen.muted)show('msg','status.noVideo');
 else if(r.c.meeting)show('msg',meetingMessage(r));
 else show('msg',r.sound?'status.sound':'status.play');
 if(seconds>=r.c.limit)end(r,'reason.limit');
}
function meetingMessage(r){
 return r.mic?.enabled?'mic.independent':'mic.tabOnly';
}
function cleanup(r){
 clearInterval(r.check);
 releaseMic(r);
 r.mixed?.getTracks().forEach(t=>t.stop());
 r.stream?.getTracks().forEach(t=>t.stop());r.source?.disconnect();r.node?.disconnect();
 for(const ctx of [r.context,r.mixer])if(ctx&&ctx.state!=='closed')ctx.close().catch(()=>{});

 $('route').hidden=true;$('monitor').srcObject=null;$('monitor').hidden=true;$('empty').hidden=false;
}
function reportText(messages){
 return ()=>messages.map(render).join(' ');
}
// 先完成媒体写入。若文件夹不可写，保留可手动下载的转写副本。
async function addTextFiles(r,files,problems){
 const cues=r.transcript?.cues;
 if(!cues?.length)return;
 const exports=[
  ['txt','text/plain',asrCore.plain(cues)],
  ['srt','application/x-subrip',asrCore.subtitles(cues)]
 ];
 for(const [ext,mime,content] of exports){
  const sink=new Sink(r,ext,mime);
  const blob=new Blob([content],{type:mime+';charset=utf-8'});
  if(r.dir){
   try{
    await sink.open();
    sink.push(blob);
    await sink.close();
   }catch{
    await sink.abort();
    sink.handle=null;
    problems.push(message('asr.saveFailed',{format:formatName(ext)}));
   }
  }
  files.push({sink,blob});
 }
}
async function end(r,reason='reason.finished'){
 if(!r||r!==active||r.stopping||!r.started)return;
 r.stopping=true;ready();$('extend').hidden=$('untimed').hidden=true;show('remaining','status.saving');
 label('busy','status.saving','status.wait');
 if(r.rec&&r.rec.state!=='inactive'){try{r.rec.stop()}catch{r.failure='error.encoder'}}
 releaseMic(r);
 const flushed=new Promise(resolve=>{r.ack=resolve;setTimeout(resolve,1800);r.node.port.postMessage('end')});
 if(r.rec){
  let timeout;
  await Promise.race([r.recDone,new Promise(ok=>{timeout=setTimeout(()=>{r.failure='error.timeout';ok()},18000)})]);clearTimeout(timeout);
 }
 await flushed;r.done=true;
 cleanup(r);
 const textDone=transcription.finish(r);
 if(r.wav)commitBlocks(r);
 const final=await Promise.allSettled(r.sinks.map(async s=>{
  if(!s.result)return s.close();
  const result=await s.result;if(result.error)throw result.error;return result.file;
 }));
 const problems=r.failure?[r.failure]:[],files=[];
 for(let i=0;i<final.length;i++){
  const s=r.sinks[i],f=final[i];
  if(f.status==='fulfilled')files.push({sink:s,blob:f.value});
  else{
   await s.abort();
   const format=formatName(s.ext),key=errorKey(f.reason,'error.write');
   problems.push(()=>t('error.incomplete',{format,detail:t(key)}));
  }
 }
 await textDone;
 await addTextFiles(r,files,problems);
 const textStatus=r.transcript&&(r.transcript.problem||(!r.transcript.cues.length&&'asr.empty'));
 const ok=files.length>0;
 const summary=problems.length?reportText(problems):r.dir?message('status.savedHint',{folder:r.dir.name}):'status.download';
 if(ok)addRecording(r,files,reportText([reason,...(r.sound?[]:['reason.silent']),...(textStatus?[textStatus]:[]),...problems]));
 show('previewTitle',ok?'preview.ended':'preview.failed');
 show('previewHint',ok?'preview.results':'preview.check');
 show('meterText','status.stopped');$('level').style.width='0%';showSize(r.sinks.reduce((a,s)=>a+s.n,0));
 label(problems.length?'err':'done',problems.length?'error.checkFiles':r.dir?'status.saved':'status.done',
  textStatus?reportText([summary,textStatus]):summary);
 active=null;
 const next=config();
 ready(next);refreshOptions(next);
 show('remaining',message('timer.recorded',{time:clock(r.frames/r.c.fmt.rate)}));
 if(!r.c.video)show('audioDescription',ok?'preview.audioDone':'preview.audioFailed');
}
async function start(){
 if(active||!ready()||!transcription.available)return;
 for(const player of $('recordings').querySelectorAll('audio,video'))player.pause();
 const c=config(),date=new Date(),stamp=new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,19).replace('T','_').replaceAll(':','');
 const r=active={c,date,dir:folder,name:t(modeNames[c.mode]).replace(/[<>:"/\\|?*\x00-\x1f]/g,'_')+'_'+stamp+'_'+crypto.randomUUID().slice(0,6),sinks:[],frames:0,blocks:[],sound:0,part:0};
 ready();label('busy','status.select','status.selectHint');
 try{
  const p=c.profile;
  r.context=new AudioContext({sampleRate:c.fmt.rate});
  if(r.context.sampleRate!==c.fmt.rate||!r.context.audioWorklet)throw new RecorderError('error.audioFormat');
  // 视频混音保持 48 kHz，独立 WAV 使用所选采样率。
  if(c.mic&&c.video&&c.fmt.rate!==48000)r.mixer=new AudioContext({sampleRate:48000});
  const resumed=Promise.all([r.context.resume(),r.mixer?.resume()]);resumed.catch(()=>{});
  const v=c.video?{displaySurface:'browser',width:{ideal:p.width,max:p.width},height:{ideal:p.height,max:p.height},frameRate:{ideal:p.fps,max:p.fps}}:{displaySurface:'browser',frameRate:1};
  let control={};
  if(window.CaptureController){
   try{
    const controller=new CaptureController();
    controller.setFocusBehavior('no-focus-change');
    control={controller};
   }catch(ignore){}
  }
  const quiet=!c.meeting&&$('quiet').checked;
  if(quiet&&navigator.mediaDevices.getSupportedConstraints?.().suppressLocalAudioPlayback===false)throw new RecorderError('error.muteUnsupported');
  r.stream=await navigator.mediaDevices.getDisplayMedia({...control,video:v,audio:{suppressLocalAudioPlayback:quiet,echoCancellation:false,noiseSuppression:false,autoGainControl:false},
    systemAudio:'exclude',selfBrowserSurface:'exclude',surfaceSwitching:'exclude',monitorTypeSurfaces:'exclude',preferCurrentTab:false});
  r.screen=r.stream.getVideoTracks()[0];r.audio=r.stream.getAudioTracks()[0];
  if(r.screen?.getSettings().displaySurface!=='browser')throw new RecorderError('error.tab');
  if(!r.audio)throw new RecorderError('error.noAudio');
  if(quiet&&r.stream.getAudioTracks()[0].getSettings().suppressLocalAudioPlayback!==true){
    throw new RecorderError('error.muteUnconfirmed');
  }
  if(!c.video)r.screen.enabled=false;
  else{try{r.screen.contentHint='detail'}catch(e){}}
  const tracks=[r.screen,r.audio];
  for(const t of tracks){
   if(t.readyState!=='live')throw new RecorderError('error.shareAgain');
   t.addEventListener('ended',()=>{
    if(r.started)end(r,'reason.stopped');
    else r.mic?.stop(); // 准备编码器或等待文件夹写入时也立即释放麦克风。
   },{once:true});
  }
  if(c.mic)await requestMic(r);
  r.source=audioInput(r);
  if(c.video)videoRecorder(r);
  if(c.wav)openPart(r);
  const workletURL=chrome.runtime.getURL('pcm-worklet.js');
  await Promise.all([resumed,r.context.audioWorklet.addModule(workletURL)]);
  for(const sink of r.sinks)await sink.open();
  r.node=new AudioWorkletNode(r.context,'pcm-tap',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCountMode:'max',processorOptions:c.fmt});
  r.node.port.onmessage=e=>update(r,e.data);
  r.node.onprocessorerror=()=>{r.failure='error.processor';end(r)};
  if(tracks.some(t=>t.readyState!=='live'))throw new RecorderError('error.shareAgain');
  if(r.mic&&r.mic.readyState!=='live')throw new RecorderError('error.micDisconnected');
  r.source.connect(r.node);r.node.connect(r.context.destination);
  r.rec?.start(2000);r.started=performance.now()||1;
  transcription.begin(r);
  if(c.video){
   const preview=$('monitor');preview.muted=true;preview.srcObject=r.stream;preview.hidden=false;$('empty').hidden=true;
   preview.play().catch(()=>{});
   const format=formatName(r.video.ext);
   show('videoFormat',()=>format);
  }else{show('audioDescription','audio.only')}
  micStatus(c.mic,r.mic);
  $('route').hidden=false;
  show('route',quiet?'audio.muted':'audio.audible');
  showSize(0);showVideoInfo(r);$('clock').textContent='00:00:00';
  timer(c.limit,0,true);estimate(c);
  ready();label('rec','status.recording',c.meeting?meetingMessage(r):'status.play');
  r.check=setInterval(()=>{
   if(r.stopping)return;
   showVideoInfo(r);
   if((performance.now()-r.started)/1000>=c.limit+0.5)end(r,'reason.limit');
   if(r.context.state!=='running')show('msg','status.paused');
  },1000);
 }catch(e){
  cleanup(r);
  for(const sink of r.sinks)await sink.abort();
  active=null;settings();
  label('err','error.start',e.name==='NotAllowedError'?'error.permission':errorKey(e,'error.unknown'));
 }
}
$('folder').onclick=async()=>{
 if(active)return;
 try{
  const dir=await window.showDirectoryPicker({mode:'readwrite'});
  folder=dir;settings();
 }catch(e){if(e.name!=='AbortError')label('err','error.folder','error.chooseFolder')}
};
$('unset').onclick=()=>{folder=null;settings()};
$('setup').onchange=updateSettings;
$('customTime').oninput=updateSettings;
$('extend').onclick=()=>changeTimer(true);
$('untimed').onclick=()=>changeTimer(false);
$('toggleMic').onclick=()=>{
 const r=active;
 if(!r?.started||r.stopping||r.mic?.readyState!=='live')return;
 r.mic.enabled=!r.mic.enabled;
 r.micGain.gain.value=r.mic.enabled?1:0;
 micStatus(true,r.mic);
 show('msg',meetingMessage(r));
};
$('start').onclick=start;$('stop').onclick=()=>end(active);
window.addEventListener('beforeunload',e=>{if(active||$('recordings').querySelector('.pending')){e.preventDefault();e.returnValue=''}});
$('mic').checked=false;
const transcription=createTranscription();
settings();

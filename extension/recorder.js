'use strict';
const $=id=>document.getElementById(id);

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
 return (fmt.rate/1000)+' kHz · '+fmt.bits+' 位 PCM · '+(fmt.channels===1?'单声道':'双声道');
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
 $('remaining').textContent=timed?(running?'剩余 ':'定时 ')+clock(Math.ceil(Math.max(0,limit-seconds))):limit===Infinity?'手动停止 · 未设置定时':'请填写有效时长';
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
 $('count').textContent=count+(timed?' 个文件':' 种格式');
 $('estimate').textContent=seconds>0?(timed?'约 ':'每小时约 ')+size(video+wav):'时长待定';
 $('videoSize').textContent=seconds>0?size(video):'—';
 $('wavSize').textContent=seconds>0?size(wav):'—';
 $('wavLabel').textContent=parts>1?'独立音频（分 '+parts+' 份）':'独立音频';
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
 $('micTip').textContent=c.mic?'会议中静音后，这里仍会录入你的声音。建议戴耳机，减少回声。':'要录下自己请开启。若会议页已播放你的声音，请保持关闭。';
 micStatus(c.mic);
 $('videoOptions').hidden=$('videoFile').hidden=!c.video;
 $('audioOptions').hidden=$('wavFile').hidden=!c.wav;
 $('videoFormat').textContent=c.types.length?videoFormat(c.types[0][0]):'不可用';
 $('customTime').hidden=$('limit').value!=='custom';
 $('error').hidden=c.limit>0;
 $('error').textContent=c.limit>0?'':'时长至少 1 秒。小时填 0–99，分、秒填 0–59 的整数。';
 $('quietTip').textContent=$('quiet').checked?'播放器请保持有声。停止共享前先暂停回放，以免外放。':'本机将播放所选标签页的声音。';
 $('audioTitle').textContent=$('preset').selectedOptions[0].textContent+' · WAV';
 $('sumRate').textContent=fmt.rate/1000+' kHz';
 $('sumCh').textContent=fmt.channels===1?'单声道':'双声道';
 $('sumBits').textContent=fmt.bits+' 位';
 $('audioTip').textContent=(c.video?'仅影响独立 WAV。':'')+
  (fmt.bits!==16?'请确认模型支持 '+fmt.bits+' 位整数 PCM。':fmt.channels===2?'单声道音源会复制到左右声道。':'转写请按模型要求选择采样率。');
 $('audioPanel').hidden=c.video;
 document.querySelector('figure').hidden=!c.video;
 $('audioDescription').textContent=(c.mic?'保存标签页与麦克风的混音':'只保存所选标签页的声音')+'，每分钟约 '+size(fmt.bps*60)+'。';
 timer(c.limit,0,false);estimate(c);
}
function wavHeader(n,f){
 const b=new ArrayBuffer(f.header),d=new DataView(b);
 function tag(i,s){for(const c of s)d.setUint8(i++,c.charCodeAt(0))}
 function u16(i,v){d.setUint16(i,v,true)}
 function u32(i,v){d.setUint32(i,v,true)}
 if(!Number.isSafeInteger(n)||n<0||n%f.align||n+f.header+(n%2)-8>0xffffffff)throw Error('WAV 数据长度超出范围。');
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
   prev.result=prev.close().then(file=>({file}),error=>{r.failure=error.message;end(r,'分段写入失败');return {error}});
   const next=openPart(r);
   if(r.dir)next.queue=next.open().catch(e=>{next.failed=e.message||'无法打开下一份文件';end(r,'分段写入失败')});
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
const modeNames={screen:'录屏',audio:'录音',meeting:'会议'};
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
function size(n){return n>=1e9?(n/1e9).toFixed(2)+' GB':(n/1e6).toFixed(1)+' MB'}
function videoFormat(ext){return ext==='webm'?'WebM':'MP4'}
function label(mode,headline,body){
 $('stage').dataset.mode=mode;$('status').textContent=headline;$('msg').textContent=body;
 document.title=(mode==='rec'?'● ':'')+headline+' · TabRecorder';
}
function ready(c=config()){
 const can=capable&&(!c.video||c.types.length>0);
 const running=!!active?.started;
 $('start').disabled=!!active||!can||!(c.limit>0);
 $('start').hidden=running;
 $('startLabel').textContent=active?'正在连接…':c.mic?'共享并授权麦克风':$('result').hidden?'选择标签页并录制':'再次录制';
 $('stop').hidden=!running;
 $('stop').disabled=!running||active.stopping;
 $('stop').textContent=active?.stopping?'正在保存…':'停止录制';
 for(const field of $('setup').querySelectorAll('input,select'))field.disabled=!!active;
 $('limitLabel').textContent=running?'初始时长':'录制时长';
 $('folderActions').hidden=!!active||!window.showDirectoryPicker;
 $('saveTip').textContent=folder?'分块写入文件夹，完成保存后再关闭。':
  active?'录制结束后请逐个点击下载。':'停止后手动下载，通常保存在系统的“下载”文件夹。';
 return can&&c.limit>0;
}
function settings(){
 if(active)return;
 $('clock').textContent='00:00:00';
 $('size').textContent='0.0 MB';
 $('meterText').textContent='音频电平';
 const c=config(),can=ready(c);
 $('destination').textContent=folder?'「'+folder.name+'」':'浏览器默认下载位置';
 $('folder').textContent=folder?'更换文件夹':'选择文件夹';
 $('unset').hidden=!folder;
 refreshOptions(c);
 $('format').textContent=[c.video&&c.types.length?videoFormat(c.types[0][0]):'',c.wav?'WAV':''].filter(Boolean).join(' + ');
 $('previewTitle').textContent=c.meeting?'共享后在此预览会议画面':'共享后在此预览画面';
 $('previewHint').textContent=c.meeting?'会议声音照常播放，预览保持静音。':'预览保持静音，成片保留原声。';
 if(!(c.limit>0))label('err','请检查时长',$('error').textContent);
 else if(!can)label('err','当前模式不可用',capable?'当前浏览器没有可用的视频编码器，请试试仅 WAV。':'请在支持标签页共享的桌面版 Chrome 中打开本扩展。');
 else if(c.meeting)label('idle','准备就绪',c.mic?'请选择会议标签页并共享音频，再单独授权麦克风。':'请选择会议标签页并勾选“共享标签页音频”。本机将保留会议声音。');
 else label('idle','准备就绪','请选“Chrome 标签页”，勾选“共享标签页音频”。看到录制计时后再开始播放。');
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
  if((await this.handle.getFile()).size)throw Error('文件名已存在，请重新开始。');
  this.out=await this.handle.createWritable();
  if(this.wav)await this.out.write(wavHeader(0,this.session.c.fmt));
 }
 push(b){
  if(this.failed||!b.size)return;
  this.n+=b.size;
  if(!this.session.dir){this.parts.push(b);return}
  this.queue=this.queue.then(()=>this.failed?undefined:this.out.write(b)).catch(e=>{
   this.failed=e.message||'写入失败';end(this.session,'写入中断，请检查文件夹权限和可用空间。');
  });
 }
 async close(){
  await this.queue;
  if(this.failed||!this.n){
   await this.abort();throw Error(this.failed||'没有收到数据');
  }
  const fmt=this.session.c.fmt;
  const pad=this.wav&&this.n%2?new Uint8Array(1):new Uint8Array(0);
  if(this.out){
   if(pad.length)await this.out.write(pad.buffer);
   if(this.wav)await this.out.write({type:'write',position:0,data:wavHeader(this.n,fmt)});
   await this.out.close();this.out=null;
   const file=await this.handle.getFile();
   if(file.size!==this.n+(this.wav?fmt.header+pad.length:0))throw Error('保存的文件长度与录制数据不一致');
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
  progress.textContent=pending?pending+' 个待下载':entry.querySelector('.saved')?'已存入文件夹':'已发起下载';
  progress.classList.toggle('waiting',pending>0);
 }
 const count=list.childElementCount,pending=list.querySelectorAll('.pending').length;
 $('resultCount').textContent='本页 '+count+' 次录制'+(pending?' · '+pending+' 个文件待下载':'');
 $('result').hidden=!count;
}
function addFile(entry,s,blob){
 const row=$('file').content.firstElementChild.cloneNode(true);
 const button=row.querySelector('.save');
 const ext=s.ext.toUpperCase();
 row.querySelector('b').textContent=s.name;
 row.querySelector('.info').textContent=size(blob.size)+(s.wav?'　'+formatText(s.session.c.fmt):'');
 row.querySelector('.fileState').textContent=s.handle?'已保存到「'+s.session.dir.name+'」':'待下载';
 row.classList.add(s.handle?'saved':'pending');
 button.textContent=(s.handle?'下载副本':'下载')+' '+ext;
 button.dataset.url=URL.createObjectURL(blob);
 entry.querySelector('.fileList').append(row);
 const player=document.createElement(s.wav?'audio':'video');
 player.controls=true;player.preload='none';player.playsInline=true;
 player.setAttribute('controlslist','nodownload');
 player.setAttribute('aria-label','预览 '+s.name);
 player.src=button.dataset.url;
 if(s.wav&&s.session.part>1)row.firstElementChild.append(player);
 else entry.querySelector('.players').append(player);
}
function addRecording(r,files,report){
 const entry=$('recording').content.firstElementChild.cloneNode(true);
 const title=modeNames[r.c.mode]+'　'+r.date.toLocaleString('zh-CN',{hour12:false});
 entry.querySelector('.sessionName').textContent=title;
 entry.querySelector('.sessionInfo').textContent=clock(r.frames/r.c.fmt.rate)+' · '+files.length+' 个文件'+(r.c.mic?' · 含麦克风':'');
 entry.querySelector('.report').textContent=report;
 entry.querySelector('.remove').setAttribute('aria-label','移除记录 '+title);
 for(const {sink,blob} of files)addFile(entry,sink,blob);
 for(const group of $('recordings').querySelectorAll('details[open]'))group.open=false;
 $('recordings').prepend(entry);
 updateResults(entry);
}
function downloadFile(button){
 const row=button.closest('.files');
 const name=row.querySelector('b').textContent;
 const saved=row.classList.contains('saved');
 const warning=row.classList.contains('requested')?'已发起过下载，请先检查浏览器的下载记录。':
  saved?'已保存到所选文件夹。':'';
 if(warning&&!confirm('「'+name+'」'+warning+'仍要再下载一份吗？'))return;
 const link=document.createElement('a');
 link.href=button.dataset.url;link.download=name;link.click();
 row.classList.remove('pending');row.classList.add('requested');
 if(!saved)row.querySelector('.fileState').textContent='已发起下载，请在浏览器中确认';
 button.textContent='再次下载 '+name.split('.').pop().toUpperCase();
 updateResults(row.closest('.recording'));
}
function removeRecording(entry){
 const warning=entry.querySelector('.pending')?'还有文件未下载，移除后将无法找回。':'请确认文件已保存。';
 if(!confirm(warning+'移除本次录制的预览和下载入口吗？已保存的文件不受影响。'))return;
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
 $('toggleMic').textContent=track?.enabled?'暂停录入麦克风':'恢复录入麦克风';
 $('micState').classList.toggle('enabled',selected);
 $('micState').textContent=!selected?'麦克风关闭':!live?'本地麦克风 · 待授权':
  !track.enabled?'麦克风已暂停':track.muted?'麦克风暂时无输入':'＋ 本地麦克风 · 正在录入';
}
function releaseMic(r){
 r.mic?.stop();
 $('mic').checked=false;
 micStatus(false);
}
async function requestMic(r){
 label('busy','等待麦克风授权','请允许录制台使用麦克风。会议中的静音不会暂停这里的录音。');
 // 共享可能在麦克风授权框尚未关闭时结束。迟到的授权也必须立即释放。
 const controller=new AbortController();
 const cancelled=new Promise((_,reject)=>{
  for(const track of [r.screen,r.audio]){
   track.addEventListener('ended',()=>reject(Error('共享已结束，未开始录制。')),{signal:controller.signal});
  }
 });
 try{
  const request=navigator.mediaDevices.getUserMedia({
   audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false
  }).then(stream=>{
   if(controller.signal.aborted){stream.getTracks().forEach(t=>t.stop());return}
   return stream.getAudioTracks()[0];
  },()=>{throw Error('无法使用麦克风。请检查授权和设备，或关闭“同时录入我的麦克风”后再试。')});
  r.mic=await Promise.race([request,cancelled]);
 }finally{controller.abort()}
 if(r.mic?.readyState!=='live')throw Error('没有可用的麦克风音轨，请检查设备。');
 r.mic.onmute=r.mic.onunmute=()=>{if(r===active&&r.started&&!r.stopping)micStatus(true,r.mic)};
 r.mic.onended=()=>end(r,'麦克风已断开，录制提前结束');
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
   rec.onerror=e=>{r.failure=e.error?.message||'视频编码出错';end(r,'编码中断，已尝试保存可用片段。')};
   return;
  }catch(e){}
 }
 throw Error('视频编码器不可用，请从视频格式中选择 WebM 再试。');
}
function videoInfo(r){
 const s=r.screen.getSettings();
 return r.c.video?[videoFormat(r.video.ext)+(r.wav?' + WAV':''),s.width&&s.height?s.width+' × '+s.height:'',s.frameRate?Math.round(s.frameRate)+' fps':''].filter(Boolean).join('　'):'WAV　'+formatText(r.c.fmt);
}
function update(r,block){
 if(r!==active||r.done)return;
 if(block==='end'){r.ack?.();return}
 if(!r.started)return;
 const f=r.c.fmt,peak=block.peak;
 const frames=Math.min(r.c.limit*f.rate-r.frames,block.pcm.length/f.align);
 if(!(frames>0))return;
 r.frames+=frames;
 if(r.wav){
  r.blocks.push(block.pcm.subarray(0,frames*f.align));
  if(r.blocks.length>=10)commitBlocks(r);
 }
 if(peak>24/32768)r.sound=r.frames;
 const seconds=r.frames/f.rate;
 $('clock').textContent=clock(seconds);
 $('size').textContent=size((r.video?.n||0)+(r.wav?r.frames*f.align:0));
 const db=20*Math.log10(peak);
 $('level').style.width=Math.max(0,Math.min(100,(db+60)*100/60))+'%';
 $('meterText').textContent=peak?db.toFixed(1)+' dBFS':'静音';
 if(r.stopping)return;
 timer(r.c.limit,seconds,true);
 if((r.frames-r.sound)/f.rate>8)$('msg').textContent='已超过 8 秒没有明显声音。若有人正在讲话，请检查回放页的静音和音量设置。';
 else if(r.c.video&&r.screen.muted)$('msg').textContent='暂时没有画面，请检查共享的标签页是否正常显示。';
 else if(r.c.meeting)$('msg').textContent=meetingMessage(r);
 else if(r.sound)$('msg').textContent='已检测到声音。播放完毕后请停止录制，等候文件保存。';
 else $('msg').textContent='现在可以播放回放。请检查音量条是否跳动。';
 if(seconds>=r.c.limit)end(r,'达到时长上限');
}
function meetingMessage(r){
 return r.mic?.enabled?'录制台麦克风独立工作，在会议中静音不会暂停这里的录音。':'仅录入会议页声音，你的发言可能不会录入。';
}
function cleanup(r){
 clearInterval(r.check);
 releaseMic(r);
 r.mixed?.getTracks().forEach(t=>t.stop());
 r.stream?.getTracks().forEach(t=>t.stop());r.source?.disconnect();r.node?.disconnect();
 for(const ctx of [r.context,r.mixer])if(ctx&&ctx.state!=='closed')ctx.close().catch(()=>{});

 $('route').hidden=true;$('monitor').srcObject=null;$('monitor').hidden=true;$('empty').hidden=false;
}
async function end(r,reason='录制结束'){
 if(!r||r!==active||r.stopping||!r.started)return;
 r.stopping=true;ready();$('extend').hidden=$('untimed').hidden=true;$('remaining').textContent='正在保存';
 label('busy','正在保存','请保留本页，等待数据全部写入。');
 if(r.rec&&r.rec.state!=='inactive'){try{r.rec.stop()}catch(e){r.failure=e.message}}
 releaseMic(r);
 const flushed=new Promise(resolve=>{r.ack=resolve;setTimeout(resolve,1800);r.node.port.postMessage('end')});
 if(r.rec){
  let timeout;
  await Promise.race([r.recDone,new Promise(ok=>{timeout=setTimeout(()=>{r.failure='等待视频编码结束超时，视频尾部可能缺失。';ok()},18000)})]);clearTimeout(timeout);
 }
 await flushed;r.done=true;
 cleanup(r);
 if(r.wav)commitBlocks(r);
 const final=await Promise.allSettled(r.sinks.map(async s=>{
  if(!s.result)return s.close();
  const result=await s.result;if(result.error)throw result.error;return result.file;
 }));
 const problems=r.failure?[r.failure]:[],files=[];
 for(let i=0;i<final.length;i++){
  const s=r.sinks[i],f=final[i];
  if(f.status==='fulfilled')files.push({sink:s,blob:f.value});
  else{await s.abort();problems.push(s.ext.toUpperCase()+' 未完整保存，'+f.reason.message)}
 }
 const ok=files.length>0;
 const summary=problems.length?problems.join('。'):r.dir?'已保存到「'+r.dir.name+'」。建议检查画面、声音和结束位置。':'请在下方逐个下载文件，确认保存后再关闭本页。';
 if(ok)addRecording(r,files,reason+'。'+(r.sound?'':'未检测到明显声音。')+problems.join('。'));
 $('previewTitle').textContent=ok?'录制已结束':'没有生成可用文件';
 $('previewHint').textContent=ok?'在本页下方检查录制结果。':'请检查浏览器权限和磁盘空间。';
 $('meterText').textContent='已停止';$('level').style.width='0%';$('size').textContent=size(r.sinks.reduce((a,s)=>a+s.n,0));
 label(problems.length?'err':'done',problems.length?'请检查文件':r.dir?'已保存':'录制结束',summary);
 active=null;
 const next=config();
 ready(next);refreshOptions(next);
 $('remaining').textContent='已录制 '+clock(r.frames/r.c.fmt.rate);
 if(!r.c.video)$('audioDescription').textContent=$('previewTitle').textContent+'。'+$('previewHint').textContent;
}
async function start(){
 if(active||!ready())return;
 for(const player of $('recordings').querySelectorAll('audio,video'))player.pause();
 const c=config(),date=new Date(),stamp=new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,19).replace('T','_').replaceAll(':','');
 const r=active={c,date,dir:folder,name:modeNames[c.mode]+'_'+stamp+'_'+crypto.randomUUID().slice(0,6),sinks:[],frames:0,blocks:[],sound:0,part:0};
 ready();label('busy','选择共享来源','请只选择要录制的标签页，并勾选共享标签页音频。');
 try{
  const p=c.profile;
  r.context=new AudioContext({sampleRate:c.fmt.rate});
  if(r.context.sampleRate!==c.fmt.rate||!r.context.audioWorklet)throw Error('当前浏览器不能处理所选音频格式。请改用其他采样率。');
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
  if(quiet&&navigator.mediaDevices.getSupportedConstraints?.().suppressLocalAudioPlayback===false)throw Error('浏览器不支持单独关闭回放声音，本次未开始。接受外放时可取消勾选后重试。');
  r.stream=await navigator.mediaDevices.getDisplayMedia({...control,video:v,audio:{suppressLocalAudioPlayback:quiet,echoCancellation:false,noiseSuppression:false,autoGainControl:false},
    systemAudio:'exclude',selfBrowserSurface:'exclude',surfaceSwitching:'exclude',monitorTypeSurfaces:'exclude',preferCurrentTab:false});
  r.screen=r.stream.getVideoTracks()[0];r.audio=r.stream.getAudioTracks()[0];
  if(r.screen?.getSettings().displaySurface!=='browser')throw Error('请选择“Chrome 标签页”，不接收整个屏幕或窗口。');
  if(!r.audio)throw Error('没有收到音轨，请重新选择标签页并勾选“共享标签页音频”。');
  if(quiet&&r.stream.getAudioTracks()[0].getSettings().suppressLocalAudioPlayback!==true){
    throw Error('浏览器没有确认已关闭本机回放声音，已停止共享。请先暂停回放，若接受外放可取消勾选后重试。');
  }
  if(!c.video)r.screen.enabled=false;
  else{try{r.screen.contentHint='detail'}catch(e){}}
  const tracks=[r.screen,r.audio];
  for(const t of tracks){
   if(t.readyState!=='live')throw Error('共享已结束，请重新选择标签页。');
   t.addEventListener('ended',()=>{
    if(r.started)end(r,'已停止共享');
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
  r.node.onprocessorerror=()=>{r.failure='音频处理意外中断';end(r)};
  if(tracks.some(t=>t.readyState!=='live'))throw Error('共享已结束，请重新选择标签页。');
  if(r.mic&&r.mic.readyState!=='live')throw Error('麦克风已断开，请检查设备。');
  r.source.connect(r.node);r.node.connect(r.context.destination);
  r.rec?.start(2000);r.started=performance.now()||1;
  if(c.video){
   const preview=$('monitor');preview.muted=true;preview.srcObject=r.stream;preview.hidden=false;$('empty').hidden=true;
   preview.play().catch(()=>{});
   $('videoFormat').textContent=videoFormat(r.video.ext);
  }else{$('audioDescription').textContent='仅保存声音，不保存画面。请留意音量条。'}
  micStatus(c.mic,r.mic);
  $('route').hidden=false;
  $('route').textContent=quiet?'本机不播放回放声音，所选标签页的原声仍会录入。':'已保留本机回放声音。';
  $('size').textContent='0.0 MB';$('format').textContent=videoInfo(r);$('clock').textContent='00:00:00';
  timer(c.limit,0,true);estimate(c);
  ready();label('rec','正在录制',c.meeting?meetingMessage(r):'现在可以播放回放。请检查音量条是否跳动。');
  r.check=setInterval(()=>{
   if(r.stopping)return;
   $('format').textContent=videoInfo(r);
   if((performance.now()-r.started)/1000>=c.limit+0.5)end(r,'达到时长上限');
   if(r.context.state!=='running')$('msg').textContent='音频处理暂停，请检查浏览器是否允许音频播放。';
  },1000);
 }catch(e){
  cleanup(r);
  for(const sink of r.sinks)await sink.abort();
  active=null;settings();
  label('err','未开始录制',e.name==='NotAllowedError'?'共享或文件夹访问没有获准，请重新选择。':e.message);
 }
}
$('folder').onclick=async()=>{
 if(active)return;
 try{
  const dir=await window.showDirectoryPicker({mode:'readwrite'});
  folder=dir;settings();
 }catch(e){if(e.name!=='AbortError')label('err','无法使用该文件夹','请选择普通文件夹或使用手动下载。')}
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
 $('msg').textContent=meetingMessage(r);
};
$('start').onclick=start;$('stop').onclick=()=>end(active);
window.addEventListener('beforeunload',e=>{if(active||$('recordings').querySelector('.pending')){e.preventDefault();e.returnValue=''}});
$('mic').checked=false;
settings();

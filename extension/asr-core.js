'use strict';

// 只接受这一套权重和词表。文件顺序也是 Emscripten 内存文件系统的布局。
const asrCore=(()=>{
 const parts=[
  ['encoder.onnx','encoder-epoch-99-avg-1.int8.onnx',42980793],
  ['decoder.onnx','decoder-epoch-99-avg-1.onnx',13877276],
  ['joiner.onnx','joiner-epoch-99-avg-1.int8.onnx',3228485],
  ['tokens.txt','tokens.txt',56317]
 ];
 let size=0;
 const files=parts.map(([name,,bytes])=>{
  const start=size;
  size+=bytes;
  return {filename:'/'+name,start,end:size};
 });
 const index={files,remote_package_size:size};
 const digest='097e30549e2a39913e6383f0a252f00e9368340ddf3a866d874e6e04264e7361';

 function pack(selected){
  if(selected.length===1)return selected[0];
  const blocks=parts.map(([,name,bytes])=>selected.find(f=>f.name===name&&f.size===bytes));
  return blocks.every(Boolean)?new Blob(blocks):null;
 }
 async function verify(blob){
  if(blob?.size!==size)return null;
  const buffer=await blob.arrayBuffer();
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',buffer));
  return Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('')===digest?buffer:null;
 }

 function mono(pcm,{bits,channels,align}){
  const view=new DataView(pcm.buffer,pcm.byteOffset,pcm.byteLength);
  const audio=new Float32Array(pcm.length/align);
  const scale=channels*2**(bits-1);
  let pos=0;
  for(let i=0;i<audio.length;i++){
   let sum=0;
   for(let ch=0;ch<channels;ch++,pos+=bits/8){
    if(bits===16)sum+=view.getInt16(pos,true);
    else if(bits===24)sum+=view.getUint16(pos,true)+view.getInt8(pos+2)*65536;
    else sum+=view.getInt32(pos,true);
   }
   audio[i]=sum/scale;
  }
  return audio;
 }

 // 词元时间相对本句起点。首尾略留余量，不能越过已录制的采样或覆盖上句。
 function cue(result,seconds,previousEnd){
  const text=result.text.trim();
  const limit=Math.round(seconds*1000);
  if(!text||limit<=previousEnd)return null;
  const base=result.start_time||0,times=result.timestamps||[];
  const first=times[0]??0,last=times.at(-1);
  const start=Math.max(previousEnd,Math.min(limit-1,Math.round((base+first)*1000)-200));
  const end=Math.min(limit,Math.max(start+1,last==null?limit:Math.round((base+last)*1000)+350));
  return {start,end,text};
 }
 function stamp(ms){
  const values=[Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60];
  return values.map(n=>String(n).padStart(2,'0')).join(':')+','+String(ms%1000).padStart(3,'0');
 }
 function plain(cues){return cues.map(c=>c.text).join('\n')}
 function subtitles(cues){
  return cues.map(({start,end,text},i)=>[i+1,stamp(start)+' --> '+stamp(end),text,''].join('\r\n')).join('\r\n');
 }
 return {index,pack,verify,mono,cue,stamp,plain,subtitles};
})();

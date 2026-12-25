'use strict';
importScripts('asr-core.js','vendor/sherpa.js');

let engine,stream,format;
async function load(pack){
 const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(sherpaGzip):Uint8Array.from(atob(sherpaGzip),c=>c.charCodeAt(0));
 const source=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 const Module={
  wasmBinary:new Uint8Array(await new Response(source).arrayBuffer()),
  getPreloadedPackage(){return pack},
  onRuntimeInitialized(){
   engine=createOnlineRecognizer(Module);
   postMessage({type:engine.handle?'ready':'error'});
  },
  onAbort(){postMessage({type:'error'})}
 };
 startSherpa(Module,asrCore.index);
}

function decode(data){
 const done=data.type==='finish';
 if(done){
  // 让模型处理最后不足一个窗口的发言。补入的静音不参与时间轴计算。
  stream.acceptWaveform(format.rate,new Float32Array(Math.round(format.rate*0.8)));
  stream.inputFinished();
 }else{
  stream.acceptWaveform(format.rate,asrCore.mono(data.pcm,format));
 }
 while(engine.isReady(stream))engine.decode(stream);
 const {text,start_time,timestamps}=engine.getResult(stream);
 const final=done||engine.isEndpoint(stream);
 if(done){
  stream.free();stream=null;
 }else if(final)engine.reset(stream);
 postMessage({type:data.type,text,start_time,timestamps,final,seconds:data.seconds});
}

self.onmessage=({data})=>{
 if(data.type==='load'){
  load(data.pack).catch(()=>postMessage({type:'error'}));
 }else if(data.type==='begin'){
  format=data.format;
  stream=engine.createStream();
 }else decode(data);
};

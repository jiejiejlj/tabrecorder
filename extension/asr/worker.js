'use strict';

// sherpa 是经典脚本。与页面共享的模块在加载模型时导入。
importScripts('vendor/sherpa.js');

let engine, stream, format, asrCore;

// 本地解压随包提供的 WASM。模型由主线程校验后转交，不从网络读取。
async function load(pack) {
 ({asrCore} = await import('./core.js'));
 const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(sherpaGzip) :
  Uint8Array.from(atob(sherpaGzip), c => c.charCodeAt(0));
 const source = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 const Module = {
  wasmBinary:new Uint8Array(await new Response(source).arrayBuffer()),
  getPreloadedPackage() { return pack; },
  onRuntimeInitialized() {
   engine = createOnlineRecognizer(Module);
   postMessage({type:engine.handle ? 'ready' : 'error'});
  },
  onAbort() { postMessage({type:'error'}); }
 };
 startSherpa(Module, asrCore.index);
}

// 用录制台提供的累计秒数约束字幕时间，解码耗时和结尾补入的静音均不计入。
function decode(data) {
 const done = data.type === 'finish';
 if (done) {
  // 让模型处理末尾不足一个识别窗口的发言。
  stream.acceptWaveform(format.rate, new Float32Array(Math.round(format.rate * 0.8)));
  stream.inputFinished();
 } else {
  stream.acceptWaveform(format.rate, asrCore.mono(data.pcm, format));
 }
 while (engine.isReady(stream)) engine.decode(stream);
 const {text, start_time, timestamps} = engine.getResult(stream);
 const final = done || engine.isEndpoint(stream);
 // 句末重置解码状态，整场结束才释放音频流。下一场继续复用模型。
 if (done) {
  stream.free();
  stream = null;
 } else if (final) engine.reset(stream);
 postMessage({type:data.type, text, start_time, timestamps, final, seconds:data.seconds});
}

self.onmessage = ({data}) => {
 if (data.type === 'load') {
  load(data.pack).catch(() => postMessage({type:'error'}));
 } else if (data.type === 'begin') {
  format = data.format;
  stream = engine.createStream();
 } else decode(data);
};

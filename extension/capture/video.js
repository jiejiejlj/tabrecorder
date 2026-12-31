import {RecorderError} from '../errors.js';

// 浏览器声称支持的编码器也可能初始化失败。按配置的顺序逐个尝试。
export function createVideo(stream, {profile, types}, onVideo, onError) {
 let recorder, format;
 for (const [ext, mime] of types) {
  try {
   recorder = new MediaRecorder(stream, {
    videoBitsPerSecond:profile.bits, audioBitsPerSecond:128000, mimeType:mime
   });
   format = {ext, mime};
   break;
  } catch {}
 }
 if (!recorder) throw new RecorderError('error.webm');

 // stop 事件前还有最后一块 dataavailable。即使轨道先结束也要等它写入。
 const done = new Promise(resolve => { recorder.onstop = () => resolve(''); });
 recorder.ondataavailable = ({data}) => { if (data?.size) onVideo(data); };
 recorder.onerror = onError;

 async function stop() {
  let timer, failure = '';
  try {
   if (recorder.state !== 'inactive') recorder.stop();
  } catch {
   // 即使 stop 抛错，编码器也可能已排入最后的 dataavailable 和 stop 事件。
   failure = 'error.encoder';
  }
  try {
   const timeout = new Promise(resolve => { timer = setTimeout(() => resolve('error.timeout'), 18000); });
   const result = await Promise.race([done, timeout]);
   return result || failure;
  } finally {
   clearTimeout(timer);
  }
 }

 function close() {
  recorder.ondataavailable = recorder.onerror = null;
  if (recorder.state !== 'inactive') {
   try { recorder.stop(); } catch {}
  }
 }

 return {format, start:() => recorder.start(2000), stop, close};
}

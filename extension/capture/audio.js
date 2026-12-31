import {RecorderError} from '../errors.js';

// 在用户点击时恢复音频上下文，等共享授权成功后再连接音轨。
export function createAudio({fmt, video, mic}, onBlock, onError) {
 let context, mixer, resumed, source, mixed, micGain, node, acknowledge;

 function resume() {
  context = new AudioContext({sampleRate:fmt.rate});
  if (context.sampleRate !== fmt.rate || !context.audioWorklet) throw new RecorderError('error.audioFormat');
  // 视频的会议混音保持 48 kHz，PCM 采样率由录制参数决定。
  if (mic && video && fmt.rate !== 48000) mixer = new AudioContext({sampleRate:48000});
  resumed = Promise.all([context.resume(), mixer?.resume()]);
  resumed.catch(() => {}); // 授权期间可能失败，稍后在 prepare 中统一处理。
 }

 async function prepare(tab, microphone) {
  const ctx = mixer || context;
  const input = track => ctx.createMediaStreamSource(new MediaStream([track]));
  source = input(tab);
  if (microphone) {
   // 两路各预留一半幅度，混音只送入编码器和静音的 PCM 处理节点。
   const mix = ctx.createGain();
   mix.gain.value = 0.5;
   micGain = ctx.createGain();
   source.connect(mix);
   input(microphone).connect(micGain).connect(mix);
   source = mix;
   if (video) {
    const destination = ctx.createMediaStreamDestination();
    mix.connect(destination);
    mixed = destination.stream;
    if (mixer) source = context.createMediaStreamSource(mixed);
   }
  }
  await Promise.all([resumed, context.audioWorklet.addModule(chrome.runtime.getURL('capture/pcm-worklet.js'))]);
  return mixed;
 }

 function start() {
  node = new AudioWorkletNode(context, 'pcm-tap', {
   numberOfInputs:1, numberOfOutputs:1, outputChannelCount:[1], channelCountMode:'max', processorOptions:fmt
  });
  node.port.onmessage = ({data}) => {
   if (data === 'end') acknowledge?.();
   else onBlock(data);
  };
  node.onprocessorerror = onError;
  source.connect(node);
  node.connect(context.destination);
 }

 // 先交付末尾不足一块的采样，再处理 end 回执。处理器失去响应也要允许保存。
 function flush() {
  return new Promise(resolve => {
   const timer = setTimeout(resolve, 1800);
   acknowledge = () => { clearTimeout(timer); resolve(); };
   node.port.postMessage('end');
  });
 }

 function close() {
  acknowledge?.();
  if (node) {
   node.port.onmessage = node.onprocessorerror = null;
   node.disconnect();
  }
  source?.disconnect();
  mixed?.getTracks().forEach(track => track.stop());
  for (const ctx of [context, mixer]) {
   if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {});
  }
 }

 return {
  resume, prepare, start, flush, close,
  setMicEnabled(enabled) { micGain.gain.value = enabled ? 1 : 0; },
  get paused() { return context?.state !== 'running'; }
 };
}

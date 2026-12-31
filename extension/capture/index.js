import {RecorderError} from '../errors.js';
import {createAudio} from './audio.js';
import {createVideo} from './video.js';

// 共享框必须在用户点击的调用链中打开。收到轨道后还要核对实际共享范围。
function shareTab({profile, video, quiet}) {
 const devices = navigator.mediaDevices;
 if (quiet && devices.getSupportedConstraints?.().suppressLocalAudioPlayback === false) {
  throw new RecorderError('error.muteUnsupported');
 }
 const limit = value => ({ideal:value, max:value});
 const options = {
  video:video ? {
   displaySurface:'browser', width:limit(profile.width), height:limit(profile.height), frameRate:limit(profile.fps)
  } : {displaySurface:'browser', frameRate:1},
  audio:{suppressLocalAudioPlayback:quiet, echoCancellation:false, noiseSuppression:false, autoGainControl:false},
  systemAudio:'exclude', selfBrowserSurface:'exclude', surfaceSwitching:'exclude',
  monitorTypeSurfaces:'exclude', preferCurrentTab:false
 };
 if (globalThis.CaptureController) {
  try {
   const controller = new CaptureController();
   controller.setFocusBehavior('no-focus-change');
   options.controller = controller;
  } catch {}
 }
 return devices.getDisplayMedia(options);
}

// 浏览器授权框不能取消。结束本场采集时立即退出等待，并释放随后才获准的轨道。
function acquire(request, signal) {
 return new Promise((resolve, reject) => {
  const cancel = () => reject(new RecorderError('error.sharingEnded'));
  signal.addEventListener('abort', cancel, {once:true});
  request.then(stream => {
   signal.removeEventListener('abort', cancel);
   const release = () => stream.getTracks().forEach(track => track.stop());
   if (signal.aborted) return release();
   signal.addEventListener('abort', release, {once:true});
   resolve(stream);
  }, reject);
 });
}

// 每场采集只持有自己打开的设备、音频图和编码器。文件和界面由录制台协调。
export function createCapture(config, {onStop, onBlock, onVideo, onMicRequest, onMicChange}) {
 const controller = new AbortController();
 const {signal} = controller;
 const audio = createAudio(config, onBlock, () => stopFor('reason.finished', 'error.processor'));
 let stream, screen, tab, mic, video, stopping;
 let started = false, failure = '';

 function stopFor(reason, error) {
  if (error) failure = error;
  if (started && !stopping && !signal.aborted) onStop(reason, error);
 }

 async function requestMic() {
  onMicRequest();
  const request = navigator.mediaDevices.getUserMedia({
   audio:{echoCancellation:true, noiseSuppression:true, autoGainControl:true}, video:false
  }).catch(() => { throw new RecorderError('error.micPermission'); });
  const input = await acquire(request, signal);
  mic = input.getAudioTracks()[0];
  if (mic?.readyState !== 'live') throw new RecorderError('error.noMic');
  const update = () => { if (started && !stopping) onMicChange(); };
  mic.addEventListener('mute', update, {signal});
  mic.addEventListener('unmute', update, {signal});
  mic.addEventListener('ended', () => stopFor('reason.mic'), {signal});
 }

 async function prepare() {
  if (signal.aborted) throw new RecorderError('error.sharingEnded');
  try {
   audio.resume();
   stream = await acquire(shareTab(config), signal);
   screen = stream.getVideoTracks()[0];
   tab = stream.getAudioTracks()[0];
   if (screen?.getSettings().displaySurface !== 'browser') throw new RecorderError('error.tab');
   if (!tab) throw new RecorderError('error.noAudio');
   if (config.quiet && tab.getSettings().suppressLocalAudioPlayback !== true) {
    throw new RecorderError('error.muteUnconfirmed');
   }
   if (!config.video) screen.enabled = false;
   else { try { screen.contentHint = 'detail'; } catch {} }
   for (const track of [screen, tab]) {
    if (track.readyState !== 'live') throw new RecorderError('error.shareAgain');
    // 在麦克风授权、编码器准备或文件打开期间结束共享，也要马上释放设备。
    track.addEventListener('ended', () => started ? stopFor('reason.stopped') : abort(), {signal});
   }
   if (config.meeting && config.mic) await requestMic();
   const mixed = await audio.prepare(tab, mic);
   if (signal.aborted) throw new RecorderError('error.shareAgain');
   if (!config.video) return null;
   const input = mixed ? new MediaStream([screen, ...mixed.getAudioTracks()]) : stream;
   video = createVideo(input, config, onVideo, () => stopFor('reason.encoder', 'error.encoder'));
   return video.format;
  } catch (error) {
   abort();
   throw error;
  }
 }

 // 文件准备期间用户可能已停止共享，连接处理节点前再检查一次。
 function start() {
  if (screen.readyState !== 'live' || tab.readyState !== 'live') throw new RecorderError('error.shareAgain');
  if (mic && mic.readyState !== 'live') throw new RecorderError('error.micDisconnected');
  audio.start();
  video?.start();
  started = true;
 }

 function toggleMic() {
  if (!started || stopping || mic?.readyState !== 'live') return false;
  mic.enabled = !mic.enabled;
  audio.setMicEnabled(mic.enabled);
  onMicChange();
  return true;
 }

 function abort() {
  if (signal.aborted) return;
  controller.abort();
  video?.close();
  audio.close();
 }

 // 立即停麦，视频和音频并行交付末块。全部完成后才释放共享流。
 async function finish() {
  if (!started) {
   abort();
   return '';
  }
  const encoded = video?.stop();
  mic?.stop();
  const [error] = await Promise.all([encoded, audio.flush().catch(() => { failure = 'error.processor'; })]);
  abort();
  return error || failure;
 }

 return {
  prepare, start, abort, toggleMic,
  stop() { return stopping ??= finish(); },
  get stream() { return stream; },
  get screen() { return screen; },
  get mic() { return mic; },
  get paused() { return audio.paused; }
 };
}

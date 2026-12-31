// 用模拟设备验证采集时序。PCM 处理器运行自制采样，不打开浏览器或申请权限。
import assert from 'node:assert/strict';
import {createCapture} from '../dist/extension/capture/index.js';

class Track extends EventTarget {
 constructor(kind, settings = {}) {
  super();
  Object.assign(this, {kind, settings, enabled:true, readyState:'live'});
 }
 getSettings() { return this.settings; }
 stop() { this.readyState = 'ended'; }
 end() { this.stop(); this.dispatchEvent(new Event('ended')); }
}
globalThis.MediaStream = class {
 constructor(tracks) { this.tracks = tracks; }
 getTracks() { return this.tracks; }
 getAudioTracks() { return this.tracks.filter(t => t.kind === 'audio'); }
 getVideoTracks() { return this.tracks.filter(t => t.kind === 'video'); }
};
const devices = {};
Object.defineProperty(globalThis, 'navigator', {value:{mediaDevices:devices}, configurable:true});
globalThis.chrome = {runtime:{getURL:path => new URL('../dist/extension/' + path, import.meta.url)}};

let processor, recorder, tap;
const contexts = [], gains = [];
class AudioNode {
 connect(target) { return target; }
 disconnect() {}
}
globalThis.AudioContext = class {
 constructor({sampleRate}) { this.sampleRate = sampleRate; contexts.push(this); }
 audioWorklet = {addModule:url => import(url)};
 async resume() { this.state = 'running'; }
 async close() { this.state = 'closed'; }
 createMediaStreamSource() { return new AudioNode(); }
 createMediaStreamDestination() { return {stream:new MediaStream([new Track('audio')])}; }
 createGain() {
  const gain = {value:1};
  gains.push(gain);
  return Object.assign(new AudioNode(), {gain});
 }
};
globalThis.AudioWorkletProcessor = class { port = {}; };
globalThis.registerProcessor = (name, type) => { processor = type; };
globalThis.AudioWorkletNode = class extends AudioNode {
 constructor(context, name, options) {
  super();
  tap = this;
  const worklet = new processor(options);
  this.port = {postMessage:data => queueMicrotask(() => worklet.port.onmessage({data}))};
  worklet.port.postMessage = data => this.port.onmessage({data});
  worklet.process([[[0.5, -1]]], [[[0, 0]]]);
 }
};
globalThis.MediaRecorder = class {
 constructor(stream, options) {
  if (options.mimeType === 'video/mp4') throw Error('unavailable');
  this.stream = stream;
  this.state = 'inactive';
  recorder = this;
 }
 start() { this.state = 'recording'; }
 stop() {
  this.state = 'inactive';
  queueMicrotask(() => {
   this.ondataavailable?.({data:new Blob(['last'])});
   this.onstop();
  });
 }
};

const meeting = {meeting:true, mic:true};
function session(config = {}, surface = 'browser', withAudio = true) {
 const screen = new Track('video', {displaySurface:surface});
 const tab = new Track('audio'), mic = new Track('audio');
 const stream = new MediaStream(withAudio ? [screen, tab] : [screen]);
 const events = [], blocks = [], chunks = [];
 devices.getDisplayMedia = async () => { events.push('share'); return stream; };
 devices.getUserMedia = async () => new MediaStream([mic]);
 const capture = createCapture({
  video:false, quiet:false, fmt:{rate:16000, channels:1, bits:16},
  profile:{width:1280, height:720, fps:24, bits:2400000},
  types:[['mp4','video/mp4'], ['webm','video/webm']], ...config
 }, {
  onMicRequest:() => events.push('request'), onMicChange:() => events.push('change'),
  onBlock:block => blocks.push(block), onVideo:blob => chunks.push(blob),
  onStop:(reason, failure) => events.push([reason, failure])
 });
 return {capture, screen, tab, mic, events, blocks, chunks};
}

// 共享范围和静音设置均须核对，失败时不得继续申请麦克风。
for (const [config, surface, audio, message] of [
 [meeting, 'window', true, 'error.tab'],
 [meeting, 'browser', false, 'error.noAudio'],
 [{quiet:true}, 'browser', true, 'error.muteUnconfirmed']
]) {
 const {capture, screen, events} = session(config, surface, audio);
 await assert.rejects(capture.prepare(), {message});
 assert.deepEqual(events, ['share']);
 assert.equal(screen.readyState, 'ended');
}
{
 const {capture, screen} = session(meeting);
 devices.getUserMedia = async () => { throw Error('denied'); };
 await assert.rejects(capture.prepare(), {message:'error.micPermission'});
 assert.equal(screen.readyState, 'ended');
}
{
 const {capture, screen, tab} = session();
 const ready = capture.prepare();
 capture.abort();
 await assert.rejects(ready, {message:'error.sharingEnded'});
 assert.equal(screen.readyState, 'ended');
 assert.equal(tab.readyState, 'ended');
}
// 在授权框打开时停止共享。稍后获准的麦克风也必须释放。
{
 const {capture, screen, mic} = session(meeting);
 let grant;
 const requested = new Promise(open => {
  devices.getUserMedia = () => new Promise(resolve => { grant = resolve; open(); });
 });
 const ready = capture.prepare();
 await requested;
 screen.end();
 await assert.rejects(ready, {message:'error.sharingEnded'});
 grant(new MediaStream([mic]));
 await new Promise(resolve => setImmediate(resolve));
 assert.equal(mic.readyState, 'ended');
}
{
 const {capture, screen} = session();
 await capture.prepare();
 screen.end(); // 文件尚在打开
 assert.throws(() => capture.start(), {message:'error.shareAgain'});
}
{
 const {capture, screen, blocks, events} = session();
 const ready = capture.prepare();
 assert.deepEqual(events, ['share']); // 用户点击的同步调用链内发起
 assert.equal(await ready, null);
 assert.equal(screen.enabled, false);
 capture.start();
 tap.onprocessorerror();
 assert.deepEqual(events.at(-1), ['reason.finished', 'error.processor']);
 assert.equal(await capture.stop(), 'error.processor');
 assert.deepEqual(blocks, [{pcm:Uint8Array.of(0, 64, 0, 128), peak:1}]);
}
{
 const {capture, mic, tab, chunks, events} = session({...meeting, video:true});
 assert.deepEqual(await capture.prepare(), {ext:'webm', mime:'video/webm'});
 assert.deepEqual(contexts.slice(-2).map(c => c.sampleRate), [16000, 48000]);
 const [mixed] = recorder.stream.getAudioTracks();
 assert.notEqual(mixed, tab);
 capture.start();
 capture.toggleMic();
 assert.equal(mic.enabled, false);
 assert.deepEqual(gains.map(g => g.value), [0.5, 0]);
 assert.deepEqual(events, ['share', 'request', 'change']);
 mic.end();
 assert.deepEqual(events.at(-1), ['reason.mic', undefined]);
 const done = capture.stop();
 assert.equal(capture.stop(), done);
 assert.equal(await done, '');
 assert.equal(await chunks[0].text(), 'last');
 assert.equal(mixed.readyState, 'ended');
 assert.equal(tab.readyState, 'ended');
}
{
 const {capture, events, chunks} = session({video:true});
 await capture.prepare();
 capture.start();
 recorder.onerror();
 assert.deepEqual(events.at(-1), ['reason.encoder', 'error.encoder']);
 assert.equal(await capture.stop(), 'error.encoder');
 assert.equal(await chunks[0].text(), 'last');
}
{
 const {capture, chunks} = session({video:true});
 await capture.prepare();
 capture.start();
 const stop = recorder.stop.bind(recorder);
 recorder.stop = () => {
  setImmediate(stop);
  throw Error('stop failed');
 };
 assert.equal(await capture.stop(), 'error.encoder');
 assert.equal(await chunks[0].text(), 'last');
}
assert.ok(contexts.every(c => c.state === 'closed'));
console.log('Capture, device cleanup and final media blocks checked.');

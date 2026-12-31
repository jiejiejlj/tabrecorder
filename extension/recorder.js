import {createTranscription} from './asr/index.js';
import {createCapture} from './capture/index.js';
import {errorKey} from './errors.js';
import {i18n} from './i18n/index.js';
import {createOutput} from './output/index.js';
import {createResults} from './results/index.js';
import {initSettings, readSettings, renderSettings, showEstimate} from './settings/index.js';
import {modeName} from './ui/format.js';
import {initHelp} from './ui/help.js';
import * as ui from './ui/studio.js';

const $ = id => document.getElementById(id);
const capable = !!(window.isSecureContext && navigator.mediaDevices?.getDisplayMedia && window.AudioContext && window.AudioWorkletNode);
let active = null, folder = null;

i18n.init($('language'));
i18n.onChange(ui.updateTitle);
initHelp();
initSettings(refresh);
const results = createResults(refresh);
const transcription = createTranscription(() => active ? syncControls() : refresh());

function canStart(c) {
 return capable && (!c.video || c.types.length > 0) && c.limit > 0 && transcription.available;
}

function syncControls(c = active?.c ?? readSettings()) {
 transcription.setBusy(!!active);
 ui.controls({
  busy:!!active, running:!!active?.started, stopping:!!active?.stopping, canStart:canStart(c),
  mic:c.mic, empty:results.empty, folder:folder?.name
 });
}

function refresh() {
 if (active) return;
 const c = readSettings();
 syncControls(c);
 renderSettings(c, transcription.enabled);
 ui.micStatus(c.mic);
 ui.timer(c.limit, 0, false);
 ui.idle(c, folder?.name, capable, transcription.available);
}

function changeTimer(extend) {
 const r = active;
 if (!r?.started || r.stopping) return;
 r.c.limit = extend ? r.c.limit + 600 : Infinity;
 ui.timer(r.c.limit, r.frames / r.c.fmt.rate, true);
 showEstimate(r.c, transcription.enabled);
}

// 用实际采样帧数统一计时。末块可能跨过定时终点，WAV 和转写只接收同一段有效数据。
function update(r, {pcm, peak}) {
 if (r !== active || r.done || !r.started) return;
 const {fmt, limit, video, meeting} = r.c;
 const frames = Math.min(limit * fmt.rate - r.frames, pcm.length / fmt.align);
 if (!(frames > 0)) return;
 r.frames += frames;
 const data = pcm.subarray(0, frames * fmt.align), seconds = r.frames / fmt.rate;
 r.transcription?.feed(data, seconds);
 r.output.writePCM(data);
 if (peak > 24 / 32768) r.sound = r.frames;
 ui.level(seconds, r.output.bytes, peak);
 if (r.stopping) return;
 ui.timer(limit, seconds, true);
 if ((r.frames - r.sound) / fmt.rate > 8) i18n.show('msg', 'status.silent');
 else if (video && r.capture.screen.muted) i18n.show('msg', 'status.noVideo');
 else if (meeting) i18n.show('msg', ui.meetingMessage(r.capture.mic));
 else i18n.show('msg', r.sound ? 'status.sound' : 'status.play');
 if (seconds >= limit) end(r, 'reason.limit');
}

async function end(r, reason = 'reason.finished') {
 if (!r || r !== active || r.stopping || !r.started) return;
 r.stopping = true;
 clearInterval(r.check);
 syncControls();
 ui.saving();
 // 立即停麦，等待采集模块交付最后的视频和 PCM，再结束转写和文件写入。
 const stopped = r.capture.stop();
 ui.resetMic();
 const failure = await stopped;
 r.done = true;
 ui.clearPreview();
 const {mode, video, mic, fmt} = r.c;
 const seconds = r.frames / fmt.rate;
 const {files, problems, transcript, split} = await r.output.finish(r.transcription?.finish(seconds));
 const next = readSettings();
 renderSettings(next, transcription.enabled);
 const report = ui.completed({
  ok:files.length > 0, video, seconds, bytes:r.output.bytes, folder:r.dir?.name,
  reason, silent:!r.sound, failure, problems, textStatus:transcript?.status
 });
 if (files.length) results.add({mode, mic, format:fmt, date:r.date, seconds, files, split, report, transcript});
 active = null;
 syncControls(next);
}

function recordingName(mode, date) {
 const stamp = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  .toISOString().slice(0, 19).replace('T', '_').replaceAll(':', '');
 const prefix = modeName(mode).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
 return prefix + '_' + stamp + '_' + crypto.randomUUID().slice(0, 6);
}

async function start() {
 if (active) return;
 const c = readSettings();
 if (!canStart(c)) return;
 results.pause();
 const r = active = {c, date:new Date(), dir:folder, frames:0, sound:0};
 syncControls();
 ui.label('busy', 'status.select', 'status.selectHint');
 try {
  const name = recordingName(c.mode, r.date);
  const onStop = reason => end(r, reason);
  r.capture = createCapture(c, {
   onStop, onBlock:block => update(r, block), onVideo:blob => r.output.writeVideo(blob),
   onMicRequest:() => ui.label('busy', 'mic.request', 'mic.permission'),
   onMicChange:() => ui.micStatus(true, r.capture.mic)
  });
  // 共享授权必须由本次点击直接触发。文件准备好后才连接采样节点、开启编码器。
  const video = await r.capture.prepare();
  r.output = createOutput({name, dir:r.dir, format:c.wav ? c.fmt : null, video, onStop});
  await r.output.open();
  r.capture.start();
  r.started = performance.now() || 1;
  r.transcription = transcription.begin(c.fmt);
  ui.preview(r.capture.stream, video?.ext, c.quiet);
  ui.micStatus(c.mic, r.capture.mic);
  ui.timer(c.limit, 0, true);
  const info = () => ui.videoInfo(c, video?.ext, r.capture.screen.getSettings());
  info();
  syncControls();
  ui.label('rec', 'status.recording', c.meeting ? ui.meetingMessage(r.capture.mic) : 'status.play');
  r.check = setInterval(() => {
   info();
   if ((performance.now() - r.started) / 1000 >= c.limit + 0.5) return end(r, 'reason.limit');
   if (r.capture.paused) i18n.show('msg', 'status.paused');
  }, 1000);
 } catch (error) {
  clearInterval(r.check);
  r.capture?.abort();
  ui.resetMic();
  ui.clearPreview();
  await r.output?.abort();
  active = null;
  refresh();
  ui.label('err', 'error.start', error.name === 'NotAllowedError' ? 'error.permission' : errorKey(error, 'error.unknown'));
 }
}

$('folder').onclick = async () => {
 if (active) return;
 try {
  folder = await window.showDirectoryPicker({mode:'readwrite'});
  refresh();
 } catch (error) {
  if (error.name !== 'AbortError') ui.label('err', 'error.folder', 'error.chooseFolder');
 }
};
$('unset').onclick = () => { folder = null; refresh(); };
$('extend').onclick = () => changeTimer(true);
$('untimed').onclick = () => changeTimer(false);
$('toggleMic').onclick = () => {
 if (active?.capture.toggleMic()) i18n.show('msg', ui.meetingMessage(active.capture.mic));
};
$('start').onclick = start;
$('stop').onclick = () => end(active);
window.addEventListener('beforeunload', event => {
 if (active || results.hasPending) {
  event.preventDefault();
  event.returnValue = '';
 }
});
refresh();

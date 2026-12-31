import {i18n} from '../i18n/index.js';
import {clock, formatName, formatText, size} from './format.js';

const $ = id => document.getElementById(id);
const {show, message, formatNumber, render, t} = i18n;

export function updateTitle() {
 document.title = ($('stage').dataset.mode === 'rec' ? '● ' : '') + $('status').textContent + ' · TabRecorder';
}

export function label(mode, headline, body) {
 $('stage').dataset.mode = mode;
 show('status', headline);
 show('msg', body);
 updateTitle();
}

export function controls({busy, running, stopping, canStart, mic, empty, folder}) {
 $('start').disabled = busy || !canStart;
 $('start').hidden = running;
 show('startLabel', busy ? 'action.connecting' : mic ? 'action.shareMic' : empty ? 'action.start' : 'action.again');
 $('stop').hidden = !running;
 $('stop').disabled = !running || stopping;
 show('stop', stopping ? 'action.saving' : 'action.stop');
 for (const field of $('setup').querySelectorAll('input,select')) field.disabled = busy;
 show('limitLabel', running ? 'timer.initial' : 'timer.duration');
 $('folderActions').hidden = busy || !window.showDirectoryPicker;
 show('saveTip', folder ? 'storage.folderTip' : busy ? 'storage.activeTip' : 'storage.manualTip');
}

export function timer(limit, seconds, running) {
 const timed = Number.isFinite(limit) && limit > 0;
 const time = timed ? clock(Math.ceil(Math.max(0, limit - seconds))) : '';
 show('remaining', timed ? message(running ? 'timer.remaining' : 'timer.limit', {time}) :
  limit === Infinity ? 'timer.noLimit' : 'timer.invalid');
 $('extend').hidden = $('untimed').hidden = !(running && timed);
}

export function micStatus(selected, track) {
 const live = track?.readyState === 'live';
 $('toggleMic').hidden = !live;
 show('toggleMic', track?.enabled ? 'mic.pause' : 'mic.resume');
 $('micState').classList.toggle('enabled', selected);
 show('micState', !selected ? 'mic.off' : !live ? 'mic.pending' : !track.enabled ? 'mic.paused' : track.muted ? 'mic.muted' : 'mic.live');
}

export function resetMic() {
 $('mic').checked = false;
 micStatus(false);
}

export function meetingMessage(mic) {
 return mic?.enabled ? 'mic.independent' : 'mic.tabOnly';
}

function showSize(bytes) {
 show('size', () => size(bytes));
}

export function idle(c, folder, capable, available) {
 $('clock').textContent = clock(0);
 showSize(0);
 show('meterText', 'audio.level');
 show('destination', folder ? message('storage.folder', {folder}) : 'storage.default');
 show('folder', folder ? 'storage.change' : 'storage.choose');
 $('unset').hidden = !folder;
 const video = c.video && c.types.length ? formatName(c.types[0][0]) : '';
 const format = [video, c.wav ? 'WAV' : ''].filter(Boolean).join(' + ');
 show('format', () => format);
 show('previewTitle', c.meeting ? 'preview.meeting' : 'preview.screen');
 show('previewHint', c.meeting ? 'preview.meetingHint' : 'preview.screenHint');
 if (!(c.limit > 0)) label('err', 'error.checkDuration', 'error.duration');
 else if (!capable || (c.video && !c.types.length)) label('err', 'error.unavailable', capable ? 'error.noEncoder' : 'error.browser');
 else if (!available) label('idle', 'asr.title', 'asr.before');
 else if (c.meeting) label('idle', 'status.ready', c.mic ? 'status.meetingMic' : 'status.meeting');
 else label('idle', 'status.ready', 'status.screen');
}

export function preview(stream, ext, quiet) {
 if (ext) {
  const monitor = $('monitor');
  monitor.muted = true;
  monitor.srcObject = stream;
  monitor.hidden = false;
  $('empty').hidden = true;
  monitor.play().catch(() => {});
  show('videoFormat', () => formatName(ext));
 } else show('audioDescription', 'audio.only');
 $('route').hidden = false;
 show('route', quiet ? 'audio.muted' : 'audio.audible');
 showSize(0);
 $('clock').textContent = clock(0);
}

export function clearPreview() {
 $('route').hidden = true;
 $('monitor').srcObject = null;
 $('monitor').hidden = true;
 $('empty').hidden = false;
}

export function videoInfo({fmt, wav}, ext, {width, height, frameRate}) {
 const video = ext && [formatName(ext) + (wav ? ' + WAV' : ''), width && height ? width + ' × ' + height : '',
  frameRate ? Math.round(frameRate) + ' fps' : ''].filter(Boolean).join('　');
 show('format', () => video || 'WAV　' + formatText(fmt));
}

export function level(seconds, bytes, peak) {
 $('clock').textContent = clock(seconds);
 showSize(bytes);
 const db = 20 * Math.log10(peak);
 $('level').style.width = Math.max(0, Math.min(100, (db + 60) * 100 / 60)) + '%';
 show('meterText', peak ? () => formatNumber(db, 1) + ' dBFS' : 'audio.silent');
}

export function saving() {
 $('extend').hidden = $('untimed').hidden = true;
 show('remaining', 'status.saving');
 label('busy', 'status.saving', 'status.wait');
}

function reportText(messages) {
 return () => messages.map(render).join(' ');
}

// 错误和结束原因保留翻译键，历史记录随界面重新翻译。
export function completed({ok, video, seconds, bytes, folder, reason, silent, failure, problems, textStatus}) {
 const errors = problems.map(({ext, key}) => {
  const format = formatName(ext);
  return key === 'asr.saveFailed' ? message(key, {format}) : () => t('error.incomplete', {format, detail:t(key)});
 });
 if (failure) errors.unshift(failure);
 const summary = errors.length ? reportText(errors) : folder ? message('status.savedHint', {folder}) : 'status.download';
 show('previewTitle', ok ? 'preview.ended' : 'preview.failed');
 show('previewHint', ok ? 'preview.results' : 'preview.check');
 show('meterText', 'status.stopped');
 $('level').style.width = '0%';
 showSize(bytes);
 label(errors.length ? 'err' : 'done', errors.length ? 'error.checkFiles' : folder ? 'status.saved' : 'status.done',
  textStatus ? reportText([summary, textStatus]) : summary);
 show('remaining', message('timer.recorded', {time:clock(seconds)}));
 if (!video) show('audioDescription', ok ? 'preview.audioDone' : 'preview.audioFailed');
 return reportText([reason, silent && 'reason.silent', textStatus, ...errors].filter(Boolean));
}

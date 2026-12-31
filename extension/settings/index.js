import {i18n} from '../i18n/index.js';
import {formatOf} from '../output/wav.js';
import {formatName, size} from '../ui/format.js';

const $ = id => document.getElementById(id);
const {t, formatNumber, show, message, render} = i18n;
const presets = {
 speech:[16000,1,16], voice:[24000,1,16], stereo:[44100,2,16], edit:[48000,2,24]
};
const fields = ['rate', 'channels', 'bits'];
const profiles = {
 '1080':{width:1920,height:1080,fps:30,bits:5500000},
 'slides':{width:1920,height:1080,fps:15,bits:3200000},
 '720':{width:1280,height:720,fps:24,bits:2400000}
};
const formats = [
 ['mp4','video/mp4;codecs="avc1.640028,mp4a.40.2"'],
 ['mp4','video/mp4;codecs="avc1.42E028,mp4a.40.2"'],
 ['webm','video/webm;codecs=vp9,opus'],['webm','video/webm;codecs=vp8,opus'],
 ['webm','video/webm']
];

function audioValues() {
 return fields.map(id => Number($(id).value));
}

function updatePreset(field) {
 const preset = $('preset');
 if (field === 'preset' && presets[preset.value]) {
  fields.forEach((id, i) => $(id).value = presets[preset.value][i]);
 } else if (fields.includes(field)) {
  const values = audioValues();
  preset.value = Object.keys(presets).find(k => presets[k].every((v, i) => values[i] === v)) || 'custom';
 }
}

export function initSettings(onChange) {
 $('mic').checked = false;
 for (const option of $('bits').options) show(option, message('audio.bits', {bits:Number(option.value)}));
 for (const option of $('rate').options) show(option, () => formatNumber(option.value / 1000) + ' kHz');
 for (const option of $('limit').options) {
  if (option.hasAttribute('data-i18n')) continue;
  const seconds = Number(option.value), hours = seconds % 3600 === 0;
  show(option, message(hours ? 'timer.hours' : 'timer.minutes', {count:seconds / (hours ? 3600 : 60)}));
 }
 $('setup').onchange = event => {
  updatePreset(event.target.id);
  onChange();
 };
 $('customTime').oninput = onChange;
}

function readDuration() {
 const limit = $('limit').value;
 if (limit === 'manual') return Infinity;
 if (limit !== 'custom') return Number(limit);
 const inputs = ['hours', 'minutes', 'seconds'].map($);
 if (inputs.some(input => !input.validity.valid || !Number.isInteger(input.valueAsNumber))) return NaN;
 const [h, m, s] = inputs.map(input => input.valueAsNumber);
 return h * 3600 + m * 60 + s;
}

// 录制期间只使用本次读取的选项，隐藏的控件不会开启麦克风或静音。
export function readSettings() {
 const mode = document.querySelector('input[name=mode]:checked').value;
 const meeting = mode === 'meeting', output = $('output').value;
 const video = mode !== 'audio' && !(meeting && output === 'wav');
 const wav = !video || output !== 'video';
 const types = formats.filter(([ext, mime]) =>
  ($('codec').value === 'auto' || ext === 'webm') && globalThis.MediaRecorder?.isTypeSupported(mime));
 return {
  mode, meeting, mic:meeting && $('mic').checked, quiet:!meeting && $('quiet').checked,
  video, wav, fmt:formatOf(...(wav ? audioValues() : presets.speech)),
  profile:profiles[$('quality').value], types, limit:readDuration()
 };
}

export function estimate(c) {
 const timed = Number.isFinite(c.limit) && c.limit > 0;
 const seconds = c.limit === Infinity ? 3600 : c.limit;
 const video = c.video ? seconds * (c.profile.bits + 128000) / 8 : 0;
 const wav = c.wav ? seconds * c.fmt.bps : 0;
 const parts = c.wav && timed ? Math.ceil(wav / c.fmt.partBytes) : Number(c.wav);
 return {timed, seconds, video, wav, parts, count:Number(c.video) + parts};
}

export function showEstimate(c, transcribing) {
 const {timed, seconds, video, wav, parts, count} = estimate(c);
 const mediaCount = message(timed ? 'output.files' : 'output.formats', {count});
 show('count', transcribing ? () => t('asr.count', {media:mediaCount()}) : mediaCount);
 show('estimate', seconds > 0 ? () => t(timed ? 'output.total' : 'output.hourly', {size:size(video + wav)}) : 'output.unknown');
 show('videoSize', () => seconds > 0 ? size(video) : '—');
 show('wavSize', () => seconds > 0 ? size(wav) : '—');
 show('wavLabel', parts > 1 ? message('output.parts', {count:parts}) : 'output.audio');
}

export function renderSettings(c, transcribing) {
 const {fmt, meeting, mic, video, wav, types} = c;
 $('meetingOptions').hidden = $('sources').hidden = !meeting;
 $('quietOption').hidden = $('quietTip').hidden = meeting;
 $('outputOptions').hidden = c.mode === 'audio';
 const wavOnly = $('output').querySelector('[value=wav]');
 wavOnly.disabled = wavOnly.hidden = !meeting;
 if (!meeting) $('mic').checked = false;
 if (c.mode === 'screen' && $('output').value === 'wav') $('output').value = 'both';
 show('micTip', mic ? 'mic.enabledTip' : 'mic.disabledTip');
 $('videoOptions').hidden = $('videoFile').hidden = !video;
 $('audioOptions').hidden = $('wavFile').hidden = !wav;
 show('videoFormat', types.length ? () => formatName(types[0][0]) : 'output.unavailable');
 $('customTime').hidden = $('limit').value !== 'custom';
 $('error').hidden = c.limit > 0;
 show('error', 'error.duration');
 show('quietTip', c.quiet ? 'audio.mutedTip' : 'audio.playbackTip');
 show('audioTitle', () => $('preset').selectedOptions[0].textContent + ' · WAV');
 show('sumRate', () => formatNumber(fmt.rate / 1000) + ' kHz');
 show('sumCh', fmt.channels === 1 ? 'audio.mono' : 'audio.stereo');
 show('sumBits', message('audio.bits', {bits:fmt.bits}));
 const tip = fmt.bits !== 16 ? message('audio.bitTip', {bits:fmt.bits}) : fmt.channels === 2 ? 'audio.stereoTip' : 'audio.sampleTip';
 show('audioTip', video ? () => t('audio.wavOnly', {tip:render(tip)}) : tip);
 $('audioPanel').hidden = video;
 document.querySelector('figure').hidden = !video;
 show('audioDescription', () => t(mic ? 'audio.mixSize' : 'audio.tabSize', {size:size(fmt.bps * 60)}));
 showEstimate(c, transcribing);
}

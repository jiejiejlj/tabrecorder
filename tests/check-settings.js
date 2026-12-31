// 用最小的表单数据核对模式、预设、时长与分卷估算。
import assert from 'node:assert/strict';
import {estimate, initSettings, readSettings} from '../dist/extension/settings/index.js';

const mode = {value:'meeting'};
const fields = {
 setup:{}, preset:{value:'edit'}, rate:{options:[]}, channels:{}, bits:{options:[]},
 codec:{value:'auto'}, quality:{value:'720'}, output:{value:'wav'}, mic:{checked:true}, quiet:{checked:true},
 limit:{value:'manual', options:[]}, customTime:{}
};
globalThis.document = {
 getElementById:id => fields[id],
 querySelector:selector => {
  assert.equal(selector, 'input[name=mode]:checked');
  return mode;
 }
};
globalThis.MediaRecorder = {isTypeSupported:mime => mime.includes('webm') || mime.includes('42E028')};

let changes = 0;
initSettings(() => changes++);
assert.equal(fields.mic.checked, false);
fields.mic.checked = true;
fields.setup.onchange({target:{id:'preset'}});
const meeting = readSettings();
assert.equal(meeting.mic, true);
assert.equal(meeting.quiet, false);
assert.equal(meeting.video, false);
assert.equal(meeting.wav, true);
assert.equal(meeting.limit, Infinity);
assert.deepEqual(estimate(meeting), {
 timed:false, seconds:3600, video:0, wav:48000 * 6 * 3600, parts:1, count:1
});

// 离开会议后，隐藏的麦克风和仅 WAV 选项不能影响屏幕录制。
mode.value = 'screen';
const screen = readSettings();
assert.equal(screen.video && screen.wav && screen.quiet && !screen.mic, true);
assert.equal(screen.types[0][0], 'mp4');
const partSeconds = screen.fmt.partBytes / screen.fmt.bps;
assert.equal(estimate({...screen, limit:partSeconds}).count, 2);
const split = estimate({...screen, limit:partSeconds + 1});
assert.equal(split.parts, 2);
assert.equal(split.count, 3);
assert.equal(split.video, (partSeconds + 1) * (2400000 + 128000) / 8);

fields.bits.value = '32';
fields.setup.onchange({target:{id:'bits'}});
assert.equal(fields.preset.value, 'custom');
assert.equal(changes, 2);
fields.codec.value = 'webm';
fields.output.value = 'video';
const video = readSettings();
assert.equal(video.wav, false);
assert.equal(video.fmt.rate, 16000);
assert.ok(video.types.length && video.types.every(([ext]) => ext === 'webm'));
assert.equal(estimate(video).count, 1);

mode.value = 'audio';
fields.limit.value = 'custom';
for (const id of ['hours', 'minutes', 'seconds']) fields[id] = {valueAsNumber:1, validity:{valid:true}};
const audio = readSettings();
assert.equal(audio.video, false);
assert.equal(audio.wav, true);
assert.equal(audio.fmt.bits, 32);
assert.equal(audio.limit, 3661);
fields.seconds.validity.valid = false;
assert.ok(Number.isNaN(readSettings().limit));
fields.seconds.validity.valid = true;
fields.seconds.valueAsNumber = 1.5;
assert.ok(Number.isNaN(readSettings().limit));
for (const id of ['hours', 'minutes', 'seconds']) fields[id].valueAsNumber = 0;
assert.equal(readSettings().limit, 0);
assert.equal(estimate(readSettings()).timed, false);
console.log('Recording modes, duration, presets and file estimates checked.');

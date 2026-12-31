// 使用扩展的模型清单、采样转换和字幕排版逻辑，无需下载模型。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {asrCore} from '../dist/extension/asr/core.js';
import {createTranscription} from '../dist/extension/asr/index.js';
import {i18n} from '../dist/extension/i18n/index.js';

const {files,remote_package_size:size}=asrCore.index;
assert.equal(size,60142871);
assert.equal(files.at(-1).end,size);
for(const [i,file] of files.entries()){
 assert.equal(file.start,files[i-1]?.end||0);
 assert.ok(file.end>file.start);
}
assert.equal(asrCore.pack([]),null);
assert.equal(asrCore.pack([{name:'tokens.txt'},{name:'wrong'}]),null);
for(const bits of [16,24,32]){
 const width=bits/8;
 const pcm=new Uint8Array(width*4);
 pcm[width-1]=128;
 pcm[width*2-1]=64;
 pcm[width*3-1]=32;
 pcm[width*4-1]=32;
 assert.deepEqual([...asrCore.mono(pcm,{bits,channels:1,align:width})],[-1,.5,.25,.25]);
 assert.deepEqual([...asrCore.mono(pcm,{bits,channels:2,align:width*2})],[-.25,.25]);
}

const first=asrCore.cue({text:' 你好 ',start_time:5.76,timestamps:[1.92,4.36]},12,0);
assert.deepEqual(first,{start:7480,end:10470,text:'你好'});
const last=asrCore.cue({text:'Hello',start_time:10,timestamps:[0.2,1.3]},11,first.end);
assert.deepEqual(last,{start:first.end,end:11000,text:'Hello'});
assert.equal(asrCore.cue({text:' '},12,0),null);
assert.equal(asrCore.cue({text:'after stop'},11,last.end),null);
assert.equal(asrCore.stamp(360012345),'100:00:12,345');
assert.equal(asrCore.plain([first,last]),'你好\nHello');
assert.equal(asrCore.subtitles([first,last]),
 '1\r\n00:00:07,480 --> 00:00:10,470\r\n你好\r\n\r\n2\r\n00:00:10,470 --> 00:00:11,000\r\nHello\r\n');

// 核对随包提供的 WASM 与固定上游版本一致。
const vendor = new URL('../dist/extension/asr/vendor/sherpa.js', import.meta.url);
const encoded=readFileSync(vendor,'utf8').match(/const sherpaGzip = '([^']+)'/)[1];
const wasm=gunzipSync(Buffer.from(encoded,'base64'));
assert.equal(createHash('sha256').update(wasm).digest('hex'),
 'aba480b3c6a213b252a36040dea28c8b8746bda51ca21b5871d659382e4beeb4');

// 用录制台的入口驱动连续转写。替身模拟页面和识别线程，不需要模型或录制权限。
const elements = new Map();
function element(id) {
 if (!elements.has(id)) elements.set(id, {
  textContent:'', querySelector:element, append() {}, replaceChildren() {}
 });
 return elements.get(id);
}
const document = {getElementById:element, createElement:element, createTextNode:text => text};
i18n.show = (target, key) => {
 (typeof target === 'string' ? element(target) : target).textContent = key;
};
const chrome = {runtime:{getURL:path => path}};
let worker;
class Worker {
 constructor(url) { this.url = url; worker = this; }
 postMessage(data, transfer = []) { this.last = structuredClone(data, {transfer}); }
 reply(data) { this.onmessage({data}); }
 terminate() { this.stopped = true; }
}
Object.assign(globalThis, {chrome, document, Worker});

async function checkSessions() {
 const asr = createTranscription(() => {});
 const format = {rate:16000, bits:16, channels:1, align:2};
 assert.ok(!asr.enabled && asr.available);
 assert.equal(asr.begin(format), undefined);
 assert.equal(worker, undefined);

 const toggle = element('transcribe'), picker = element('modelFiles');
 toggle.checked = true;
 await toggle.onchange();
 assert.ok(asr.enabled && !asr.available);
 picker.files = [new Blob(['sample'])];
 const before = element('modelStatus').textContent;
 asr.setBusy(true);
 assert.ok(element('chooseModel').disabled && picker.disabled && element('forgetModel').disabled);
 await picker.onchange();
 assert.equal(element('modelStatus').textContent, before);
 asr.setBusy(false);
 await picker.onchange();
 assert.equal(element('modelStatus').textContent, 'asr.invalid');
 assert.equal(worker, undefined);

 // 只在这个测试里跳过真实模型的摘要校验。
 const verify = asrCore.verify;
 asrCore.verify = blob => blob.arrayBuffer();
 try { await picker.onchange(); } finally { asrCore.verify = verify; }
 assert.equal(worker.url, 'asr/worker.js');
 assert.equal(worker.last.type, 'load');
 worker.reply({type:'ready'});
 assert.ok(asr.available);
 const session = asr.begin(format);
 assert.deepEqual(worker.last, {type:'begin', format});
 const pcm = new Uint8Array([9, 1, 2, 9]);
 session.feed(pcm.subarray(1, 3), 1);
 assert.deepEqual([...worker.last.pcm], [1, 2]);
 assert.deepEqual([...pcm], [9, 1, 2, 9]);
 worker.reply({type:'feed', seconds:1, text:'草稿', final:false});
 assert.equal(element('draft').textContent, '草稿');
 const done = session.finish(1);
 assert.deepEqual(worker.last, {type:'finish', seconds:1});
 worker.reply({type:'finish', seconds:1, text:'定稿', final:true});
 const result = await done;
 assert.equal(result.status, '');
 assert.deepEqual(result.files.map(file => file.ext), ['txt', 'srt']);
 assert.equal(await result.files[0].blob.text(), '定稿');
 assert.equal(await result.files[1].blob.text(), '1\r\n00:00:00,000 --> 00:00:01,000\r\n定稿\r\n');
 assert.ok(element('live').hidden);

 // 静音场次不继承上场定稿，也不生成空的 TXT、SRT。
 const silent = asr.begin(format).finish(2);
 worker.reply({type:'finish', seconds:2, text:'', final:true});
 const empty = await silent;
 assert.equal(empty.status, 'asr.empty');
 assert.deepEqual(empty.files, []);

 // 上场的音频不能串入下一场。积压中断时只导出本场定稿，丢弃草稿。
 const next = asr.begin(format);
 session.feed(pcm, 2);
 assert.equal(worker.last.type, 'begin');
 next.feed(pcm, 1);
 worker.reply({type:'feed', seconds:1, text:'保留', final:true});
 next.feed(pcm, 2);
 worker.reply({type:'feed', seconds:2, text:'未完成', final:false});
 for (let i = 0; i < 10; i++) next.feed(pcm, 3 + i);
 assert.ok(!worker.stopped);
 next.feed(pcm, 13);
 assert.ok(worker.stopped && !asr.available);
 const partial = await next.finish(13);
 assert.equal(partial.status, 'asr.interrupted');
 assert.equal(await partial.files[0].blob.text(), '保留');
 worker.reply({type:'ready'});
 assert.ok(!asr.available);
 toggle.checked = false;
 await toggle.onchange();
 assert.ok(asr.available);
}

await checkSessions();
console.log('Offline ASR runtime, audio, subtitle timing and transcription sessions checked.');

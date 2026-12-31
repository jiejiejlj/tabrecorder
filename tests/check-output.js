// 用合成采样和内存目录检查真实写入路径，无需浏览器或磁盘权限。
import assert from 'node:assert/strict';
import {createOutput} from '../dist/extension/output/index.js';
import {formatOf, wavHeader} from '../dist/extension/output/wav.js';

const video = {ext:'webm', mime:'video/webm'};
const clip = new Blob(['video'], {type:video.mime});
const speech = formatOf(16000, 1, 16);
const pcm = Uint8Array.of(1, 2, 3, 4);

// 模拟浏览器文件句柄。只有 close 成功后，文件内容才对 getFile 可见。
function directory({failOpen, failWrite, shortFile} = {}) {
 const saved = new Map(), aborted = [];
 return {
  name:'测试目录', saved, aborted,
  async getFileHandle(name, options) {
   assert.equal(options.create, true);
   if (name === failOpen) throw Error('cannot open');
   return {
    async getFile() { return saved.get(name) ?? new Blob(); },
    async createWritable() {
     let blob = new Blob(), writing = false;
     return {
      async write(chunk) {
       assert.ok(!writing, 'concurrent writes');
       writing = true;
       await Promise.resolve();
       if (name === failWrite) throw Error('cannot write');
       if (chunk.type === 'write') {
        assert.equal(chunk.position, 0);
        blob = new Blob([chunk.data, blob.slice(chunk.data.byteLength)]);
       } else blob = new Blob([blob, chunk]);
       writing = false;
      },
      async close() { saved.set(name, name === shortFile ? blob.slice(1) : blob); },
      async abort() { aborted.push(name); }
     };
    }
   };
  }
 };
}

// 每卷恰好容纳整数秒。16 位使用标准头，24/32 位额外写入声道和有效位数。
for (const [rate, channels, bits] of [[16000,1,16], [44100,2,16], [8000,1,24], [48000,2,32]]) {
 const fmt = formatOf(rate, channels, bits);
 assert.equal(fmt.bps, rate * channels * bits / 8);
 assert.equal(fmt.partBytes % fmt.bps, 0);
 assert.ok(fmt.partBytes <= 2e9 && fmt.partBytes + fmt.bps > 2e9);
 const header = Buffer.from(wavHeader(fmt.bps, fmt));
 assert.equal(header.length, bits === 16 ? 44 : 68);
 assert.equal(header.toString('ascii', 0, 4), 'RIFF');
 assert.equal(header.toString('ascii', 8, 16), 'WAVEfmt ');
 assert.equal(header.readUInt16LE(20), bits === 16 ? 1 : 65534);
 assert.equal(header.readUInt16LE(22), channels);
 assert.equal(header.readUInt32LE(24), rate);
 assert.equal(header.readUInt32LE(28), fmt.bps);
 assert.equal(header.readUInt16LE(32), fmt.align);
 assert.equal(header.readUInt16LE(34), bits);
 if (bits > 16) {
  assert.equal(header.readUInt16LE(38), bits);
  assert.equal(header.readUInt32LE(40), channels === 1 ? 4 : 3);
 }
}
for (const invalid of [-2, 1, 2 ** 32]) assert.throws(() => wavHeader(invalid, speech), /error.wavSize/);

// 缩小分卷容量，让一批音频跨越多卷并恰好填满末卷。两种保存方式应逐字节一致。
for (const dir of [null, directory()]) {
 const format = {...formatOf(8000, 1, 24), partBytes:9};
 const output = createOutput({name:'demo', dir, format, video});
 await output.open();
 output.writeVideo(clip);
 const samples = Uint8Array.from({length:36}, (_, i) => i + 1);
 for (let i = 0; i < samples.length; i += 3) {
  output.writePCM(samples.subarray(i, i + 3));
  assert.equal(output.bytes, i + 3 + clip.size);
 }
 const {files, problems} = await output.finish();
 assert.deepEqual(problems, []);
 assert.equal(output.bytes, samples.length + clip.size);
 assert.deepEqual(files.map(f => f.name), [
  'demo.webm', 'demo.wav', 'demo_part02.wav', 'demo_part03.wav', 'demo_part04.wav'
 ]);
 assert.equal(await files[0].blob.text(), 'video');
 for (const [i, file] of files.slice(1).entries()) {
  assert.equal(file.folder, dir?.name ?? null);
  assert.equal(file.mime, 'audio/wav');
  const bytes = Buffer.from(await file.blob.arrayBuffer());
  assert.equal(bytes.length, 78);
  assert.equal(bytes.readUInt32LE(4), 70);
  assert.equal(bytes.toString('ascii', 60, 64), 'data');
  assert.equal(bytes.readUInt32LE(64), 9);
  assert.deepEqual([...bytes.subarray(68)], [...samples.slice(i * 9, i * 9 + 9), 0]);
 }
}

// 媒体失败只丢弃相应文件。TXT、SRT 若写入失败，仍保留可手动下载的副本。
const transcript = {files:[
 {ext:'txt', blob:new Blob(['你好'], {type:'text/plain'})},
 {ext:'srt', blob:new Blob(['字幕'], {type:'application/x-subrip'})}
]};
for (const [fault, key, reason] of [
 [{failWrite:'demo.webm'}, 'error.write', 'reason.write'],
 [{shortFile:'demo.webm'}, 'error.size'],
 [{failWrite:'demo.srt'}, 'asr.saveFailed']
]) {
 const dir = directory(fault), stops = [];
 const output = createOutput({name:'demo', dir, format:speech, video, onStop:key => stops.push(key)});
 await output.open();
 output.writeVideo(clip);
 output.writePCM(pcm);
 const result = await output.finish(Promise.resolve(transcript));
 assert.equal(result.transcript, transcript);
 assert.deepEqual(stops, reason ? [reason] : []);
 const fallback = key === 'asr.saveFailed';
 assert.deepEqual(result.problems, [{ext:fallback ? 'srt' : 'webm', key}]);
 assert.deepEqual(result.files.map(f => f.ext), fallback ? ['webm','wav','txt','srt'] : ['wav','txt','srt']);
 assert.equal(result.files.at(-1).folder, fallback ? null : dir.name);
 assert.equal(await result.files.at(-1).blob.text(), '字幕');
 assert.equal(dir.saved.get('demo.wav').size, speech.header + pcm.byteLength);
 assert.equal(output.bytes, clip.size + pcm.byteLength);
}

// 打开新卷或关闭满卷失败时，仅请求一次停止，仍保留其余成功的卷。
for (const [fault, key, kept] of [
 [{failOpen:'demo_part02.wav'}, 'error.nextFile', ['demo.wav', 'demo_part03.wav']],
 [{shortFile:'demo.wav'}, 'error.size', ['demo_part02.wav', 'demo_part03.wav']]
]) {
 const dir = directory(fault), stops = [];
 const output = createOutput({name:'demo', dir, format:{...speech, partBytes:2}, onStop:key => stops.push(key)});
 await output.open();
 output.writePCM(pcm);
 output.writePCM(pcm.subarray(0, 2));
 const {files, problems, split} = await output.finish();
 assert.equal(split, true);
 assert.deepEqual(stops, ['reason.part']);
 assert.deepEqual(problems, [{ext:'wav', key}]);
 assert.deepEqual(files.map(f => f.name), kept);
}

// 首个 WAV 与已有文件重名时，由录制台撤销先打开的视频写入，保留原文件。
{
 const dir = directory();
 dir.saved.set('demo.wav', new Blob(['existing']));
 const output = createOutput({name:'demo', dir, video, format:speech});
 await assert.rejects(output.open(), /error.exists/);
 assert.deepEqual(dir.aborted, []); // 允许先释放采集轨，再等待文件系统回滚。
 await output.abort();
 await output.abort();
 assert.deepEqual(dir.aborted, ['demo.webm']);
 assert.equal(await dir.saved.get('demo.wav').text(), 'existing');
}
console.log('WAV headers, splitting, output queues and save failures checked.');

import {RecorderError, errorKey} from '../errors.js';
import {wavHeader} from './wav.js';

// 每个文件有独立的写入队列。未选择文件夹时只保留分块，结束后组装为 Blob。
class Sink {
 constructor(base, ext, mime, dir, onStop, format = null) {
  this.name = base + '.' + ext;
  this.ext = ext;
  this.mime = mime;
  this.dir = dir;
  this.onStop = onStop;
  this.format = format;
  this.bytes = 0;
  this.parts = [];
  this.queue = Promise.resolve();
 }

 async open() {
  if (!this.dir) return;
  this.handle = await this.dir.getFileHandle(this.name, {create:true});
  if ((await this.handle.getFile()).size) throw new RecorderError('error.exists');
  this.out = await this.handle.createWritable();
  if (this.format) await this.out.write(wavHeader(0, this.format));
 }

 // 切卷时不能阻塞采样。新卷先打开文件，再按收到的顺序写入。
 openNext() {
  this.queue = this.open().catch(error => {
   this.failed = errorKey(error, 'error.nextFile');
   this.onStop?.('reason.part');
  });
 }

 push(blob) {
  if (this.failed || !blob.size) return;
  this.bytes += blob.size;
  if (!this.dir) {
   this.parts.push(blob);
   return;
  }
  this.queue = this.queue.then(() => {
   if (!this.failed) return this.out.write(blob);
  }).catch(error => {
   this.failed = errorKey(error, 'error.write');
   this.onStop?.('reason.write');
  });
 }

 async close() {
  await this.queue;
  if (this.failed || !this.bytes) throw new RecorderError(this.failed || 'error.empty');
  const header = this.format && wavHeader(this.bytes, this.format);
  const pad = header && this.bytes % 2 ? new Uint8Array(1) : null;
  if (!this.dir) {
   if (header) this.parts.unshift(header);
   if (pad) this.parts.push(pad);
   const blob = new Blob(this.parts, {type:this.mime});
   this.parts.length = 0;
   return blob;
  }
  if (pad) await this.out.write(pad);
  if (header) await this.out.write({type:'write', position:0, data:header});
  await this.out.close();
  this.out = null;
  const file = await this.handle.getFile();
  const expected = this.bytes + (header?.byteLength || 0) + (pad?.byteLength || 0);
  if (file.size !== expected) throw new RecorderError('error.size');
  return file;
 }

 async abort() {
  await this.queue;
  this.parts.length = 0;
  if (this.out) await this.out.abort().catch(() => {});
  this.out = null;
 }

 // 录制结果只保留文件信息，不引用写入句柄、队列或采集对象。
 file(blob, folder = this.dir?.name ?? null) {
  return {name:this.name, ext:this.ext, mime:this.mime, blob, folder};
 }
}

// 一场录制共用同一文件名前缀。视频、各卷 WAV 和转写分别报告保存结果。
export function createOutput({name, dir, format, video, onStop}) {
 const sinks = [], blocks = [];
 const movie = video && new Sink(name, video.ext, video.mime, dir, onStop);
 if (movie) sinks.push(movie);
 let wav, part = 0, buffered = 0;
 if (format) nextPart();

 // 打开失败时由录制台先释放共享和麦克风，再调用 abort 撤销已经打开的文件。
 async function open() {
  for (const sink of sinks) await sink.open();
 }

 async function abort() {
  blocks.length = buffered = 0;
  await Promise.all(sinks.map(sink => sink.abort()));
 }

 // 满卷先行关闭，立即接住异步错误，停止录制时再按卷号汇总。
 async function saveMedia(sink, full = false) {
  try {
   return {file:sink.file(await sink.close())};
  } catch (error) {
   if (full && !sink.failed) onStop?.('reason.part');
   await sink.abort();
   return {problem:{ext:sink.ext, key:errorKey(error, 'error.write')}};
  }
 }

 function nextPart() {
  if (wav) wav.result = saveMedia(wav, true);
  part++;
  const base = part === 1 ? name : name + '_part' + String(part).padStart(2, '0');
  wav = new Sink(base, 'wav', 'audio/wav', dir, onStop, format);
  sinks.push(wav);
  if (dir && part > 1) wav.openNext();
 }

 // 仅当确实还有数据时才开下一卷，避免恰好录满一卷时生成空文件。
 function flush() {
  if (!blocks.length) return;
  const batch = new Blob(blocks);
  blocks.length = buffered = 0;
  for (let offset = 0; offset < batch.size;) {
   if (wav.bytes === format.partBytes) nextPart();
   const end = Math.min(batch.size, offset + format.partBytes - wav.bytes);
   wav.push(batch.slice(offset, end));
   offset = end;
  }
 }

 function writePCM(pcm) {
  if (!wav || !pcm.byteLength) return;
  blocks.push(pcm);
  buffered += pcm.byteLength;
  if (blocks.length >= 10) flush();
 }

 // 媒体收尾与末句识别并行。文本写入失败时仍提供原始 Blob 供手动下载。
 async function finish(transcriptPromise) {
  flush();
  const [media, transcript] = await Promise.all([
   Promise.all(sinks.map(sink => sink.result ?? saveMedia(sink))), transcriptPromise
  ]);
  const files = [], problems = [];
  for (const {file, problem} of media) {
   if (file) files.push(file);
   else problems.push(problem);
  }
  for (const {ext, blob} of transcript?.files ?? []) {
   const sink = new Sink(name, ext, blob.type, dir);
   try {
    if (dir) {
     await sink.open();
     sink.push(blob);
     await sink.close();
    }
    files.push(sink.file(blob));
   } catch {
    await sink.abort();
    files.push(sink.file(blob, null));
    problems.push({ext, key:'asr.saveFailed'});
   }
  }
  return {files, problems, transcript, split:part > 1};
 }

 return {
  open, writePCM, finish, abort,
  writeVideo(blob) { movie?.push(blob); },
  get bytes() { return sinks.reduce((total, sink) => total + sink.bytes, buffered); }
 };
}

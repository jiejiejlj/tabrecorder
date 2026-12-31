'use strict';

// 页面和 Worker 共用的模型布局、音频转换和字幕格式。这里不依赖浏览器界面。
const asrCore = (() => {
 // 内存文件名、导入文件名和字节数。拼接顺序必须与 Emscripten 的文件偏移一致。
 const parts = [
  ['encoder.onnx', 'encoder-epoch-99-avg-1.int8.onnx', 42980793],
  ['decoder.onnx', 'decoder-epoch-99-avg-1.onnx', 13877276],
  ['joiner.onnx', 'joiner-epoch-99-avg-1.int8.onnx', 3228485],
  ['tokens.txt', 'tokens.txt', 56317]
 ];
 let size = 0;
 const files = parts.map(([name, , bytes]) => {
  const start = size;
  size += bytes;
  return {filename:'/' + name, start, end:size};
 });
 const index = {files, remote_package_size:size};
 const digest = '097e30549e2a39913e6383f0a252f00e9368340ddf3a866d874e6e04264e7361';

 // 支持已合并的数据包，也允许用户一次选中解压目录中的多个文件。
 function pack(selected) {
  if (selected.length === 1) return selected[0];
  const blocks = parts.map(([, name, bytes]) => selected.find(f => f.name === name && f.size === bytes));
  return blocks.every(Boolean) ? new Blob(blocks) : null;
 }

 // 先检查大小，只有整包摘要匹配时才把原始缓冲区交给识别线程。
 async function verify(blob) {
  if (blob?.size !== size) return null;
  const buffer = await blob.arrayBuffer();
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer));
  return Array.from(hash, n => n.toString(16).padStart(2, '0')).join('') === digest ? buffer : null;
 }

 // 将交错的小端整数 PCM 按帧混为单声道，归一化到模型使用的浮点范围。
 function mono(pcm, {bits, channels, align}) {
  const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const audio = new Float32Array(pcm.length / align);
  const scale = channels * 2 ** (bits - 1);
  let pos = 0;
  for (let i = 0; i < audio.length; i++) {
   let sum = 0;
   for (let ch = 0; ch < channels; ch++, pos += bits / 8) {
    if (bits === 16) sum += view.getInt16(pos, true);
    // DataView 没有有符号 24 位读取，用最高字节保留符号。
    else if (bits === 24) sum += view.getUint16(pos, true) + view.getInt8(pos + 2) * 65536;
    else sum += view.getInt32(pos, true);
   }
   audio[i] = sum / scale;
  }
  return audio;
 }

 // 词元时间相对本句起点。首尾略留余量，不能越过已录制的采样或覆盖上句。
 function cue(result, seconds, previousEnd) {
  const text = result.text.trim();
  const limit = Math.round(seconds * 1000);
  if (!text || limit <= previousEnd) return null;
  const base = result.start_time || 0, times = result.timestamps || [];
  const first = times[0] ?? 0, last = times.at(-1);
  const start = Math.max(previousEnd, Math.min(limit - 1, Math.round((base + first) * 1000) - 200));
  const end = Math.min(limit, Math.max(start + 1, last == null ? limit : Math.round((base + last) * 1000) + 350));
  return {start, end, text};
 }

 // SRT 以逗号分隔毫秒。小时数不按天回绕。
 function stamp(ms) {
  const values = [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60];
  return values.map(n => String(n).padStart(2, '0')).join(':') + ',' + String(ms % 1000).padStart(3, '0');
 }

 // 剪贴板和 TXT 共用逐句换行的纯文本。
 function plain(cues) {
  return cues.map(c => c.text).join('\n');
 }

 // 按时间轴连续编号，字幕块之间保留空行。
 function subtitles(cues) {
  return cues.map(({start, end, text}, i) =>
   [i + 1, stamp(start) + ' --> ' + stamp(end), text, ''].join('\r\n')).join('\r\n');
 }

 return {index, pack, verify, mono, cue, stamp, plain, subtitles};
})();

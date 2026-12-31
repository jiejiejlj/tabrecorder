import {RecorderError} from '../errors.js';

// 预计份数和实际分卷使用相同的容量，每个满卷都以整秒结束。
const segmentBytes = 2_000_000_000;
export function formatOf(rate, channels, bits) {
 const align = channels * bits / 8;
 const bps = rate * align;
 return {rate, channels, bits, align, bps, header:bits > 16 ? 68 : 44,
  partBytes:Math.floor(segmentBytes / bps) * bps};
}

// RIFF 长度包含对齐字节，data 长度只计算原始 PCM。
export function wavHeader(bytes, fmt) {
 const riffSize = bytes + fmt.header + bytes % 2 - 8;
 if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes % fmt.align || riffSize > 0xffffffff) {
  throw new RecorderError('error.wavSize');
 }
 const buffer = new ArrayBuffer(fmt.header);
 const view = new DataView(buffer);
 function tag(offset, name) {
  for (const char of name) view.setUint8(offset++, char.charCodeAt(0));
 }
 const u16 = (offset, value) => view.setUint16(offset, value, true);
 const u32 = (offset, value) => view.setUint32(offset, value, true);
 const extended = fmt.bits > 16;
 tag(0, 'RIFF');
 u32(4, riffSize);
 tag(8, 'WAVE');
 tag(12, 'fmt ');
 u32(16, extended ? 40 : 16);
 u16(20, extended ? 65534 : 1);
 u16(22, fmt.channels);
 u32(24, fmt.rate);
 u32(28, fmt.bps);
 u16(32, fmt.align);
 u16(34, fmt.bits);
 if (extended) {
  // WAVE_FORMAT_EXTENSIBLE 还需写入有效位数、声道掩码和 PCM 子格式。
  u16(36, 22);
  u16(38, fmt.bits);
  u32(40, fmt.channels === 1 ? 4 : 3);
  new Uint8Array(buffer, 44, 16).set([1,0,0,0,0,0,16,0,128,0,0,170,0,56,155,113]);
 }
 tag(fmt.header - 8, 'data');
 u32(fmt.header - 4, bytes);
 return buffer;
}

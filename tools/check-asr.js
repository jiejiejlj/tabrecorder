// 执行与两个入口相同的模型清单、采样转换和字幕排版逻辑，无需下载模型。
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {gunzipSync}=require('node:zlib');
const {createHash}=require('node:crypto');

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
const encoded=readFileSync('vendor/sherpa.js','utf8').match(/const sherpaGzip = '([^']+)'/)[1];
const wasm=gunzipSync(Buffer.from(encoded,'base64'));
assert.equal(createHash('sha256').update(wasm).digest('hex'),
 'aba480b3c6a213b252a36040dea28c8b8746bda51ca21b5871d659382e4beeb4');
console.log('Offline ASR runtime, audio formats and subtitle timing checked.');

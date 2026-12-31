'use strict';

// 扩展版和单文件版共用的转写入口。模型可跨场次复用，每次录制单独保存文字和进度。
function createTranscription(onChange) {
 const {show} = i18n;
 const $ = id => document.getElementById(id);
 const toggle = $('transcribe'), picker = $('modelFiles'), forget = $('forgetModel');
 const live = $('live'), list = live.querySelector('.cues'), draft = $('draft');
 const copy = live.querySelector('button'), liveStatus = $('liveStatus');
 let worker, job, loadingTimer;
 let phase = 'off', generation = 0, canClear = false;

 // 只缓存用户主动选择的模型。录制数据和识别结果不进入 IndexedDB。
 async function modelStore(action, blob) {
  const db = await new Promise((resolve, reject) => {
   const request = indexedDB.open('tabrecorder-asr', 1);
   request.onupgradeneeded = () => request.result.createObjectStore('models');
   request.onsuccess = () => resolve(request.result);
   request.onerror = () => reject(request.error);
  });
  try {
   return await new Promise((resolve, reject) => {
    const tx = db.transaction('models', action === 'read' ? 'readonly' : 'readwrite');
    const store = tx.objectStore('models');
    const request = action === 'read' ? store.get('zh-en') :
     action === 'save' ? store.put(blob, 'zh-en') : store.delete('zh-en');
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
   });
  } finally {
   db.close();
  }
 }

 // 从请求共享到文件保存结束，禁止替换或清除当前模型。
 function setBusy(busy) {
  $('chooseModel').disabled = picker.disabled = forget.disabled = busy;
 }

 // 先更新模型控件，再通知录制台重新判断能否开始录制。
 function status(next, key) {
  phase = next;
  $('modelOptions').hidden = $('textFiles').hidden = !toggle.checked;
  $('modelImport').hidden = phase !== 'select';
  forget.hidden = phase !== 'ready' && !(phase === 'select' && canClear);
  if (key) show('modelStatus', key);
  onChange();
 }

 // 缓存读写和校验可能晚于关闭或重新导入完成。旧请求不能重新启动识别线程。
 function release() {
  generation++;
  clearTimeout(loadingTimer);
  worker?.terminate();
  worker = null;
 }

 // 识别失败只中断转写。保留已确认的句子，让录制和保存继续。
 function fail() {
  release();
  if (job) {
   job.problem = 'asr.interrupted';
   liveStatus.hidden = false;
   show(liveStatus, job.problem);
   draft.textContent = '';
   copy.disabled = !job.cues.length;
   job.resolve();
   job = null;
  }
  status('select', 'asr.failed');
 }

 // 扩展从本地路径启动 Worker，单文件版使用构建时内嵌的脚本。
 function startWorker(pack, current, statusKey) {
  const url = chrome.runtime.getURL('asr/worker.js');
  try {
   worker = new Worker(url);
  } finally {
   if (url.startsWith('blob:')) URL.revokeObjectURL(url);
  }
  worker.onmessage = ({data}) => {
   if (current !== generation) return;
   if (data.type === 'error') return fail();
   if (data.type === 'ready') {
    clearTimeout(loadingTimer);
    status('ready', statusKey);
   } else if (job) receive(data);
  };
  worker.onerror = worker.onmessageerror = () => { if (current === generation) fail(); };
  loadingTimer = setTimeout(fail, 30000);
  worker.postMessage({type:'load', pack}, [pack]);
 }

 // 手动导入和缓存命中都先校验模型。无法写入缓存时仍可在本页使用。
 async function load(selected) {
  release();
  const current = generation;
  if (!selected) canClear = false;
  status('loading', 'asr.loading');
  let blob, cached = false, warning = false;
  try {
   if (selected) {
    blob = asrCore.pack(selected);
   } else {
    try {
     blob = await modelStore('read');
     cached = !!blob;
    } catch { warning = true; }
    if (current !== generation) return;
    canClear = cached;
    if (!blob) return status('select', warning ? 'asr.storage' : 'asr.need');
   }
   const pack = await asrCore.verify(blob);
   if (current !== generation) return;
   if (!pack) return status('select', 'asr.invalid');
   canClear = true;
   if (selected && $('rememberModel').checked) {
    try {
     await modelStore('save', new Blob([pack]));
     cached = true;
    } catch { warning = true; }
    if (current !== generation) return;
   }
   startWorker(pack, current, warning ? 'asr.temporary' : cached ? 'asr.cached' : 'asr.ready');
  } catch {
   if (current === generation) fail();
  }
 }

 toggle.checked = false;
 toggle.onchange = () => {
  if (toggle.checked) return load();
  release();
  status('off');
 };
 $('chooseModel').onclick = () => picker.click();
 picker.onchange = () => {
  const files = Array.from(picker.files);
  picker.value = '';
  if (files.length && !picker.disabled) return load(files);
 };
 forget.onclick = async () => {
  if (forget.disabled) return;
  release();
  const current = generation;
  status('loading', 'asr.clearing');
  let key = 'asr.cleared';
  try { await modelStore('clear'); } catch { key = 'asr.clearFailed'; }
  if (current !== generation) return;
  canClear = key === 'asr.clearFailed';
  status('select', key);
 };

 // 实时区和历史记录共用同一种时间标记。识别文本始终按纯文本插入。
 function appendCue(node, cue) {
  const row = document.createElement('p'), time = document.createElement('span');
  time.textContent = asrCore.stamp(cue.start).split(',')[0];
  row.append(time, document.createTextNode(cue.text));
  node.append(row);
 }

 // 点击时再读取全文，实时区还要包含正在修订的末句。
 function enableCopy(button, read) {
  let timer;
  button.onclick = async () => {
   try {
    await navigator.clipboard.writeText(read());
    show(button, 'asr.copied');
   } catch { show(button, 'asr.copyFailed'); }
   clearTimeout(timer);
   timer = setTimeout(() => show(button, 'asr.copy'), 2400);
  };
 }

 // 每个音频块对应一次回执。临时文字可以反复改写，只有定稿才加入时间轴。
 function receive(data) {
  if (data.type === 'feed') job.pending--;
  const cue = asrCore.cue(data, data.seconds, job.cues.at(-1)?.end || 0);
  if (cue && data.final) {
   job.cues.push(cue);
   // 用户正在查看前文时保留滚动位置。
   const follow = list.scrollHeight - list.scrollTop - list.clientHeight < 32;
   appendCue(list, cue);
   if (follow) list.scrollTop = list.scrollHeight;
  }
  const partial = cue && !data.final ? cue.text : '';
  if (draft.textContent !== partial) draft.textContent = partial;
  if (partial) draft.scrollTop = draft.scrollHeight;
  copy.disabled = !job.cues.length && !partial;
  if (cue) liveStatus.hidden = true;
  if (data.type === 'finish') {
   job.resolve();
   job = null;
  }
 }

 // 历史记录、复制和两个导出文件都只使用本场定稿。无定稿时不生成空文件。
 function result({cues, problem}) {
  const files = [];
  if (cues.length) {
   files.push(
    {ext:'txt', blob:new Blob([asrCore.plain(cues)], {type:'text/plain;charset=utf-8'})},
    {ext:'srt', blob:new Blob([asrCore.subtitles(cues)], {type:'application/x-subrip;charset=utf-8'})}
   );
  }
  function render(entry) {
   if (!cues.length) return;
   const section = entry.querySelector('.transcript'), rows = section.querySelector('.cues');
   section.hidden = false;
   for (const cue of cues) appendCue(rows, cue);
   enableCopy(section.querySelector('button'), () => asrCore.plain(cues));
  }
  return {files, render, status:problem || (cues.length ? '' : 'asr.empty')};
 }

 // 录制台只传入采样格式、有效 PCM 和累计录制秒数。关闭转写时不创建会话。
 function begin(format) {
  if (!toggle.checked) return;
  const session = {pending:0, cues:[], problem:''};
  session.done = new Promise(resolve => { session.resolve = resolve; });
  job = session;
  list.replaceChildren();
  draft.textContent = '';
  live.hidden = liveStatus.hidden = false;
  show(liveStatus, 'asr.listening');
  copy.disabled = true;
  enableCopy(copy, () => [asrCore.plain(session.cues), draft.textContent].filter(Boolean).join('\n'));
  try { worker.postMessage({type:'begin', format}); } catch { fail(); }

  // WAV 仍在使用原缓冲区。只转交有效采样的副本，限制积压以免拖慢录制。
  function feed(block, seconds) {
   if (job !== session) return;
   if (session.pending >= 10) return fail();
   try {
    const pcm = block.slice();
    session.pending++;
    worker.postMessage({type:'feed', pcm, seconds}, [pcm.buffer]);
   } catch { fail(); }
  }

  // 最多等三秒取回末句。若之前已中断，直接用现有定稿生成结果。
  async function finish(seconds) {
   if (job === session) {
    const timer = setTimeout(fail, 3000);
    try {
     worker.postMessage({type:'finish', seconds});
     await session.done;
    } catch { fail(); } finally { clearTimeout(timer); }
   }
   live.hidden = true;
   list.replaceChildren();
   copy.onclick = null;
   draft.textContent = '';
   return result(session);
  }

  return {feed, finish};
 }

 return {
  setBusy, begin,
  get enabled() { return toggle.checked; },
  get available() { return !toggle.checked || phase === 'ready'; }
 };
}

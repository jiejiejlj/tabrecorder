import {i18n} from '../i18n/index.js';
import {clock, formatName, formatText, modeName, size} from '../ui/format.js';

const {t, formatNumber, show, message} = i18n;

// 一条历史记录只保留展示所需的元数据和预览地址。采集流、写入句柄随录制结束释放。
export function createResults(onEmpty) {
 const panel = document.getElementById('result');
 const list = document.getElementById('recordings');
 const recording = document.getElementById('recording');
 const file = document.getElementById('file');

 function updateCounts(entry) {
  if (entry) {
   const pending = entry.querySelectorAll('.pending').length;
   const progress = entry.querySelector('.progress');
   show(progress, pending ? message('results.pending', {count:pending}) :
    entry.querySelector('.saved') ? 'results.saved' : 'results.requested');
   progress.classList.toggle('waiting', pending > 0);
  }
  const count = list.childElementCount, pending = list.querySelectorAll('.pending').length;
  show('resultCount', () => [t('results.count', {count}), pending ? t('results.pending', {count:pending}) : '']
   .filter(Boolean).join(' · '));
  panel.hidden = !count;
 }

 // 按文件分别跟踪下载状态。浏览器只允许判断下载是否已发起。
 function download(button) {
  const row = button.closest('.files');
  const name = row.querySelector('b').textContent;
  const saved = row.classList.contains('saved');
  const warning = row.classList.contains('requested') ? 'confirm.repeat' : saved ? 'confirm.copy' : '';
  if (warning && !confirm(t(warning, {name}))) return;
  const link = document.createElement('a');
  link.href = button.dataset.url;
  link.download = name;
  link.click();
  row.classList.remove('pending');
  row.classList.add('requested');
  if (!saved) show(row.querySelector('.fileState'), 'results.verify');
  show(button, message('results.retry', {format:formatName(button.dataset.ext)}));
  updateCounts(row.closest('.recording'));
 }

 function addFile(entry, {name, ext, mime, blob, folder}, format, split) {
  const row = file.content.firstElementChild.cloneNode(true);
  const button = row.querySelector('.save');
  const bytes = blob.size, wav = ext === 'wav';
  row.querySelector('b').textContent = name;
  show(row.querySelector('.info'), () => [
   bytes < 100000 ? formatNumber(bytes) + ' B' : size(bytes),
   wav ? formatText(format) : ''
  ].filter(Boolean).join('　'));
  show(row.querySelector('.fileState'), folder ? message('results.savedTo', {folder}) : 'results.waiting');
  row.classList.add(folder ? 'saved' : 'pending');
  show(button, message(folder ? 'results.copy' : 'results.download', {format:formatName(ext)}));
  button.dataset.url = URL.createObjectURL(blob);
  button.dataset.ext = ext;
  entry.querySelector('.fileList').append(row);
  if (!mime.startsWith('audio/') && !mime.startsWith('video/')) return;
  const player = document.createElement(wav ? 'audio' : 'video');
  player.controls = true;
  player.preload = 'none';
  player.playsInline = true;
  player.setAttribute('controlslist', 'nodownload');
  show(player, message('results.preview', {name}), true);
  player.src = button.dataset.url;
  // 分卷的播放器紧随对应文件，便于按卷试听。
  if (wav && split) row.firstElementChild.append(player);
  else entry.querySelector('.players').append(player);
 }

 function add({mode, mic, format, date, seconds, files, split, report, transcript}) {
  const entry = recording.content.firstElementChild.cloneNode(true);
  i18n.translate(entry);
  const count = files.length, duration = clock(seconds);
  const title = () => modeName(mode) + '　' + i18n.formatDate(date);
  show(entry.querySelector('.sessionName'), title);
  show(entry.querySelector('.sessionInfo'), () =>
   [duration, t('output.files', {count}), mic ? t('results.mic') : ''].filter(Boolean).join(' · '));
  show(entry.querySelector('.report'), report);
  show(entry.querySelector('.remove'), () => t('results.removeLabel', {title:title()}), true);
  transcript?.render(entry);
  for (const item of files) addFile(entry, item, format, split);
  for (const group of list.querySelectorAll('details[open]')) group.open = false;
  list.prepend(entry);
  updateCounts(entry);
 }

 function pause(root = list) {
  for (const player of root.querySelectorAll('audio,video')) player.pause();
 }

 // 先解除播放器的引用，再逐一回收本条记录的下载地址。已写入磁盘的文件不受影响。
 function remove(entry) {
  if (!confirm(t(entry.querySelector('.pending') ? 'confirm.removePending' : 'confirm.remove'))) return;
  pause(entry);
  for (const player of entry.querySelectorAll('audio,video')) {
   player.removeAttribute('src');
   player.load();
  }
  for (const button of entry.querySelectorAll('.save')) URL.revokeObjectURL(button.dataset.url);
  entry.remove();
  updateCounts();
  if (!list.childElementCount) onEmpty();
 }

 list.onclick = ({target}) => {
  if (target.matches('.save')) download(target);
  if (target.matches('.remove')) remove(target.closest('.recording'));
 };
 list.addEventListener('toggle', ({target}) => {
  if (!target.open) pause(target);
 }, true);

 return {
  add, pause,
  get empty() { return !list.childElementCount; },
  get hasPending() { return !!list.querySelector('.pending'); }
 };
}

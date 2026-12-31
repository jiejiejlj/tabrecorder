import {i18n} from '../i18n/index.js';

// 由浏览器处理点击、键盘和点按外部关闭。鼠标悬停只临时预览。
function positionHelp() {
 const tip = document.querySelector('[popover]:popover-open');
 if (!tip) return;
 const button = document.querySelector('[popovertarget="' + tip.id + '"]');
 const rect = button.getBoundingClientRect(), gap = 8;
 const {clientWidth, clientHeight} = document.documentElement;
 if (rect.bottom <= 0 || rect.top >= clientHeight) return tip.hidePopover();
 const left = rect.left + (rect.width - tip.offsetWidth) / 2;
 const above = rect.top - 2 * gap, below = clientHeight - rect.bottom - 2 * gap;
 tip.style.maxHeight = Math.floor(Math.max(above, below)) + 'px';
 const top = above >= tip.offsetHeight ? rect.top - gap - tip.offsetHeight : rect.bottom + gap;
 tip.style.left = Math.max(gap, Math.min(left, clientWidth - tip.offsetWidth - gap)) + 'px';
 tip.style.top = Math.max(gap, top) + 'px';
}

function setupHelp(button) {
 const tip = document.getElementById(button.getAttribute('popovertarget'));
 let preview = false, timer;
 button.setAttribute('aria-describedby', tip.id);
 tip.onbeforetoggle = event => {
  button.setAttribute('aria-expanded', String(event.newState === 'open'));
  if (event.newState === 'open') requestAnimationFrame(positionHelp);
  else preview = false;
 };
 button.onpointerenter = event => {
  if (event.pointerType !== 'mouse') return;
  clearTimeout(timer);
  timer = setTimeout(() => {
   if (document.querySelector('[popover]:popover-open') || !button.matches(':hover')) return;
   preview = true;
   tip.showPopover();
  }, 300);
 };
 button.onclick = event => {
  clearTimeout(timer);
  // 点击已预览的问号时保留说明，第二次点击再收起。
  if (preview) {
   event.preventDefault();
   preview = false;
  }
 };
 button.onpointerleave = tip.onpointerleave = () => {
  clearTimeout(timer);
  if (preview) timer = setTimeout(() => { if (preview) tip.hidePopover(); }, 160);
 };
 tip.onpointerenter = () => clearTimeout(timer);
}

export function initHelp() {
 i18n.onChange(() => requestAnimationFrame(positionHelp));
 document.querySelectorAll('[popovertarget]').forEach(setupHelp);
 window.addEventListener('scroll', positionHelp);
 window.addEventListener('resize', positionHelp);
 document.addEventListener('focusin', event => {
  const tip = document.querySelector('[popover]:popover-open');
  if (tip && !tip.contains(event.target) && event.target.getAttribute('popovertarget') !== tip.id) tip.hidePopover();
 });
}

import {localePacks} from './locales.generated.js';

// 翻译源文件在 locales/，维护步骤见 docs/i18n.md。
export const i18n = (() => {
 const storageKey = 'tabrecorder.locale';
 // 按语言代码索引语言包，并将别名映射到对应的语言代码。
 const packs = new Map(localePacks.map(pack => [pack.meta.locale, pack]));
 const aliases = new Map();
 for (const {meta} of localePacks) {
  for (const alias of meta.aliases) aliases.set(alias, meta.locale);
 }
 const listeners = new Set();
 const numbers = new Map();
 // 用 WeakMap 保存文案绑定，避免阻止已移除的节点被回收。
 const bindings = new WeakMap();
 let current, plurals, dates, languageMenu;

 // 优先使用已保存的有效语言，再按浏览器偏好匹配，都未命中时用英文。
 function preferredLocale() {
  try {
   const saved = localStorage.getItem(storageKey);
   if (packs.has(saved)) return saved;
  } catch {} // 浏览器策略可能禁用存储。
  for (const preference of navigator.languages) {
   let tag;
   try { tag = new Intl.Locale(preference).baseName; } catch { continue; }
   // 从完整标签逐级缩短，每一级都检查语言代码和别名，例如 zh-Hans-SG → zh-Hans → zh。
   while (tag) {
    if (packs.has(tag)) return tag;
    if (aliases.has(tag)) return aliases.get(tag);
    const index = tag.lastIndexOf('-');
    if (index < 0) break;
    tag = tag.slice(0, index);
   }
  }
  return 'en';
 }

 // 按小数位数复用当前语言的数字格式化器，避免频繁更新时重复创建。
 function formatNumber(number, digits) {
  if (!numbers.has(digits)) {
   const options = digits === undefined ? {} : {minimumFractionDigits:digits, maximumFractionDigits:digits};
   numbers.set(digits, new Intl.NumberFormat(current.meta.locale, options));
  }
  return numbers.get(digits).format(number);
 }

 // 立即翻译一条文案。缺少译文时先查简体中文，仍未找到则显示键名。
 function t(key, params = {}) {
  let message = current.messages[key] ?? packs.get('zh-CN').messages[key];
  if (message === undefined) {
   console.warn('Missing translation', key);
   return key;
  }
  // 数量文案先按 count 选择复数形式，再替换句中的占位符。
  if (typeof message !== 'string') message = message[plurals.select(params.count)] ?? message.other;
  return message.replace(/\{(\w+)\}/g, (token, name) => {
   const value = params[name];
   return typeof value === 'number' ? formatNumber(value) : value ?? token;
  });
 }

 // 翻译整页或新克隆的模板中的静态文字和无障碍标签。
 function translate(root = document) {
  for (const node of root.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
  for (const node of root.querySelectorAll('[data-i18n-aria-label]')) {
   node.setAttribute('aria-label', t(node.dataset.i18nAriaLabel));
  }
 }

 // 保留翻译键和参数，显示时再用当前语言翻译。
 function message(key, params) {
  return () => t(key, params);
 }

 // 动态文案可以是翻译键，也可以是返回文字的函数。
 function render(text) {
  return typeof text === 'function' ? text() : t(text);
 }

 // 只更新绑定的文字或无障碍标签，保留播放器等节点的状态。
 function renderBound(node) {
  const {text, aria} = bindings.get(node);
  const value = render(text);
  if (aria) node.setAttribute('aria-label', value);
  else if (node.textContent !== value) node.textContent = value;
 }

 // 通过元素 ID 或节点绑定文案，立即显示，并在切换语言时刷新。
 function show(target, text, aria = false) {
  const node = typeof target === 'string' ? document.getElementById(target) : target;
  if (!bindings.has(node)) node.dataset.localized = '';
  bindings.set(node, {text, aria});
  renderBound(node);
 }

 // 切换语言时同步菜单、格式化规则和页面文字，最后通知页面更新标题等内容。
 function setLocale(locale, remember = true) {
  if (!packs.has(locale)) return;
  if (remember) {
   try { localStorage.setItem(storageKey, locale); } catch {}
  }
  if (languageMenu) languageMenu.value = locale;
  if (current?.meta.locale === locale) return;
  current = packs.get(locale);
  plurals = new Intl.PluralRules(locale);
  dates = new Intl.DateTimeFormat(locale, {dateStyle:'medium', timeStyle:'medium', hour12:false});
  numbers.clear();
  document.documentElement.lang = locale;
  document.documentElement.dir = current.meta.direction;
  translate();
  // 按钮等元素可能同时有静态默认值和动态状态，后者优先。
  document.querySelectorAll('[data-localized]').forEach(renderBound);
  for (const listener of listeners) listener(locale);
 }

 // 按语言包的排列顺序返回菜单所需的语言信息。
 function getLocales() {
  return localePacks.map(pack => pack.meta);
 }

 // 用各语言自己的名称填充菜单。初始化时只读取偏好，手动选择后才保存。
 function init(menu) {
  if (menu) {
   languageMenu = menu;
   menu.replaceChildren(...getLocales().map(({locale, name}) => {
    const option = new Option(name, locale);
    option.lang = locale;
    return option;
   }));
   menu.onchange = () => setLocale(menu.value);
  }
  setLocale(preferredLocale(), false);
 }

 return {
  init, getLocales,
  getLocale: () => current.meta.locale,
  onChange: listener => listeners.add(listener),
  setLocale, t, translate, show, message, render, formatNumber,
  formatDate: date => dates.format(date)
 };
})();

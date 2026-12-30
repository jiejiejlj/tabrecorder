'use strict';

// 扩展版和单文件版共用此入口。翻译源文件在 locales/，维护步骤见 docs/i18n.md。
const i18n = (() => {
 const storageKey = 'tabrecorder.locale';
 const packs = new Map(localePacks.map(pack => [pack.meta.locale, pack]));
 const aliases = new Map();
 for (const {meta} of localePacks) {
  for (const alias of meta.aliases) aliases.set(alias, meta.locale);
 }
 const listeners = new Set();
 const numbers = new Map();
 const bindings = new WeakMap();
 let current, plurals, dates, languageMenu;

 function preferredLocale() {
  try {
   const saved = localStorage.getItem(storageKey);
   if (packs.has(saved)) return saved;
  } catch {} // 本地文件或浏览器策略可能禁用存储。
  for (const preference of navigator.languages) {
   let tag;
   try { tag = new Intl.Locale(preference).baseName; } catch { continue; }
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

 function formatNumber(number, digits) {
  if (!numbers.has(digits)) {
   const options = digits === undefined ? {} : {minimumFractionDigits:digits, maximumFractionDigits:digits};
   numbers.set(digits, new Intl.NumberFormat(current.meta.locale, options));
  }
  return numbers.get(digits).format(number);
 }

 function t(key, params = {}) {
  let message = current.messages[key] ?? packs.get('zh-CN').messages[key];
  if (message === undefined) {
   console.warn('Missing translation', key);
   return key;
  }
  if (typeof message !== 'string') message = message[plurals.select(params.count)] ?? message.other;
  return message.replace(/\{(\w+)\}/g, (token, name) => {
   const value = params[name];
   return typeof value === 'number' ? formatNumber(value) : value ?? token;
  });
 }

 function translate(root = document) {
  for (const node of root.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
  for (const node of root.querySelectorAll('[data-i18n-aria-label]')) {
   node.setAttribute('aria-label', t(node.dataset.i18nAriaLabel));
  }
 }

 // 动态文案保留键或计算函数，切换语言时只更新文字。移除节点后绑定可随之释放。
 function message(key, params) {
  return () => t(key, params);
 }

 function render(text) {
  return typeof text === 'function' ? text() : t(text);
 }

 function renderBound(node) {
  const {text, aria} = bindings.get(node);
  const value = render(text);
  if (aria) node.setAttribute('aria-label', value);
  else if (node.textContent !== value) node.textContent = value;
 }

 function show(target, text, aria = false) {
  const node = typeof target === 'string' ? document.getElementById(target) : target;
  if (!bindings.has(node)) node.dataset.localized = '';
  bindings.set(node, {text, aria});
  renderBound(node);
 }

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

 function getLocales() {
  return localePacks.map(pack => pack.meta);
 }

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

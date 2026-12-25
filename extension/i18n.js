'use strict';

// 所有语言都随程序提供。单文件版和扩展版共用这套选择和格式化规则。
const i18n = (() => {
 const storageKey = 'tabrecorder.locale';
 const packs = new Map(localePacks.map(pack => [pack.meta.locale, pack]));
 const aliases = new Map();
 for (const {meta} of localePacks) {
  for (const alias of meta.aliases) aliases.set(alias, meta.locale);
 }
 const listeners = new Set();
 const numbers = new Map();
 let current, plurals, dates;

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

 function setLocale(locale, remember = true) {
  if (!packs.has(locale)) return;
  if (remember) {
   try { localStorage.setItem(storageKey, locale); } catch {}
  }
  if (current?.meta.locale === locale) return;
  current = packs.get(locale);
  plurals = new Intl.PluralRules(locale);
  dates = new Intl.DateTimeFormat(locale, {dateStyle:'medium', timeStyle:'medium', hour12:false});
  numbers.clear();
  document.documentElement.lang = locale;
  document.documentElement.dir = current.meta.direction;
  translate();
  for (const listener of listeners) listener(locale);
 }

 return {
  init: () => setLocale(preferredLocale(), false),
  getLocale: () => current.meta.locale,
  getLocales: () => localePacks.map(pack => pack.meta),
  onChange: listener => listeners.add(listener),
  setLocale, t, translate, formatNumber,
  formatDate: date => dates.format(date)
 };
})();

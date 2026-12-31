import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {i18n} from '../dist/extension/i18n/index.js';
import {localePacks} from '../dist/extension/i18n/locales.generated.js';

const root = new URL('../dist/extension/', import.meta.url);
const source = name => readFileSync(new URL(name, root), 'utf8');
const base = localePacks.find(pack => pack.meta.locale === 'zh-CN').messages;
const keys = Object.keys(base).sort();
const tags = new Set();

function checkKeys(actual, label) {
 const missing = keys.filter(key => !actual.has(key));
 const extra = [...actual].filter(key => !Object.hasOwn(base, key));
 assert.ok(!missing.length && !extra.length,
  label + ' / missing: ' + missing.join(', ') + ' / extra: ' + extra.join(', '));
}

function placeholders(value, label) {
 assert.ok(typeof value === 'string' && value.trim(), label + ': empty translation');
 const names = [...value.matchAll(/\{([a-zA-Z]\w*)\}/g)].map(match => match[1]);
 assert.doesNotMatch(value.replace(/\{[a-zA-Z]\w*\}/g, ''), /[{}]/, label + ': invalid placeholder');
 return [...new Set(names)].sort();
}

for (const {meta, messages} of localePacks) {
 const {locale, name, direction, aliases} = meta;
 assert.ok(name.trim() && ['ltr', 'rtl'].includes(direction) && Array.isArray(aliases), locale);
 for (const tag of [locale, ...aliases]) {
  assert.equal(new Intl.Locale(tag).baseName, tag, 'Use a canonical language tag: ' + tag);
  assert.ok(!tags.has(tag), 'Duplicate locale or alias: ' + tag);
  tags.add(tag);
 }
 const categories = new Intl.PluralRules(locale).resolvedOptions().pluralCategories.sort();
 checkKeys(new Set(Object.keys(messages)), locale);
 for (const key of keys) {
  const label = locale + ' / ' + key;
  const value = messages[key];
  if (typeof base[key] === 'string') {
   assert.deepEqual(placeholders(value, label), placeholders(base[key], label), label + ': incorrect placeholders');
  } else {
   assert.deepEqual(Object.keys(value).sort(), categories, label + ': incorrect plural forms');
   for (const form of categories) {
    assert.deepEqual(placeholders(value[form], label), placeholders(base[key].other, label), label + ' / ' + form);
   }
  }
 }
}

// 从录制台入口追踪静态导入，同时检查各模块直接引用的翻译键。
const used = new Set(['app.description', 'app.open']);
for (const match of source('recorder.html').matchAll(/data-i18n(?:-aria-label)?="([^"]+)"/g)) used.add(match[1]);
const imports = /(?:^|;)\s*(?:import|export)\s*(?:[^;'"]*?\bfrom\s*)?['"]([^'"]+)['"]/gm;
const modules = new Set(['recorder.js']);
for (const script of modules) {
 const code = source(script);
 for (const [, path] of code.matchAll(imports)) {
  const url = new URL(path, new URL(script, root));
  assert.ok(/^\.\.?\//.test(path) && url.href.startsWith(root.href), script + ': invalid import ' + path);
  modules.add(url.href.slice(root.href.length));
 }
 if (script === 'asr/core.js' || script === 'i18n/locales.generated.js') continue;
 for (const [, key] of code.matchAll(/['"]([a-z]+\.[\w.]+)['"]/g)) {
  if (key !== 'tabrecorder.locale') used.add(key);
 }
}
// tools/check.py 提供打包白名单。单独运行此脚本也能检查全部可达模块中的文案。
const expected = process.argv.slice(2);
if (expected.length) assert.deepEqual([...modules].sort(), expected.sort(), 'Recorder module list');
checkKeys(used, 'Recorder / referenced keys');

// 模拟偏好和不可用的本地存储，不需要在 CI 启动浏览器。
const navigator = {languages: ['zh-Hans-SG', 'en-US']};
const copy = {dataset:{i18n:'asr.copy'}};
const player = {
 dataset:{}, textContent:'demo.wav',
 setAttribute(key, value) { this[key] = value; }
};
const document = {
 documentElement: {},
 getElementById: id => id === 'copy' ? copy : null,
 querySelectorAll(selector) {
  if (selector === '[data-i18n]') return [copy];
  if (selector === '[data-localized]') return [copy, player].filter(node => 'localized' in node.dataset);
  return [];
 }
};
function Option(text, value) {
 this.text = text;
 this.value = value;
}
const menu = {replaceChildren(...options) { this.options = options; }};
let saved = 'removed-locale';
const localStorage = {
 getItem: () => saved,
 setItem: (key, value) => { saved = value; }
};
for (const [name, value] of Object.entries({navigator, document, Option, localStorage})) {
 Object.defineProperty(globalThis, name, {configurable:true, value});
}
i18n.init(menu);
assert.equal(i18n.getLocale(), 'zh-CN');
assert.equal(saved, 'removed-locale');
assert.equal(menu.value, 'zh-CN');
assert.deepEqual(menu.options.map(({text, value, lang}) => [text, value, lang]),
 localePacks.map(({meta}) => [meta.name, meta.locale, meta.locale]));

// 切换后保留按钮的动态状态，播放器只改无障碍标签，通知页面时文字已更新。
assert.equal(copy.textContent, base['asr.copy']);
i18n.show('copy', 'asr.copied');
i18n.show(player, i18n.message('results.preview', {name:'demo.wav'}), true);
assert.equal(copy.textContent, base['asr.copied']);
let copied;
i18n.onChange(() => { copied = copy.textContent; });
menu.value = 'en';
menu.onchange();
const english = localePacks.find(pack => pack.meta.locale === 'en').messages;
assert.equal(copied, english['asr.copied']);
assert.equal(player['aria-label'], english['results.preview'].replace('{name}', 'demo.wav'));
assert.equal(player.textContent, 'demo.wav');
assert.equal(saved, 'en');
i18n.init();
assert.equal(document.documentElement.lang, 'en');
assert.equal(i18n.t('output.files', {count:0}), '0 files');
assert.equal(i18n.t('output.files', {count:1}), '1 file');
assert.equal(i18n.t('output.files', {count:2}), '2 files');
const ready = english['status.ready'];
delete english['status.ready'];
assert.equal(i18n.t('status.ready'), base['status.ready']);
english['status.ready'] = ready;
localStorage.getItem = localStorage.setItem = () => { throw Error('storage unavailable'); };
navigator.languages = ['und', 'zh-CN'];
i18n.init();
assert.equal(i18n.getLocale(), 'zh-CN');
navigator.languages = [];
i18n.init();
assert.equal(i18n.getLocale(), 'en');
for (const {meta} of localePacks) {
 i18n.setLocale(meta.locale);
 assert.equal(menu.value, meta.locale);
 assert.equal(document.documentElement.dir, meta.direction);
 assert.equal(i18n.getLocale(), meta.locale);
 assert.ok(i18n.t('timer.remaining', {time:'12:34:56'}).includes('12:34:56'));
}
console.log(localePacks.length + ' locales, ' + keys.length + ' translation keys checked.');

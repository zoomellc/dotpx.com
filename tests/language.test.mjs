import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import { chooseLanguage } from '../assets/language.js';

test('a saved supported choice overrides browser preferences', () => {
  assert.equal(chooseLanguage('en', ['ja-JP']), 'en');
  assert.equal(chooseLanguage('ja', ['en-US']), 'ja');
});

test('regional browser tags resolve to a supported language in preference order', () => {
  assert.equal(chooseLanguage(null, ['fr-FR', 'ja-JP', 'en-US']), 'ja');
  assert.equal(chooseLanguage(undefined, ['en-GB', 'ja']), 'en');
  assert.equal(chooseLanguage(null, ['JA-jp']), 'ja');
});

test('an invalid saved choice falls back to browser preferences', () => {
  assert.equal(chooseLanguage('fr', ['ja']), 'ja');
  assert.equal(chooseLanguage('null', ['ja-JP']), 'ja');
});

test('unsupported or absent preferences fall back to English', () => {
  assert.equal(chooseLanguage(null, ['fr', 'de-DE']), 'en');
  assert.equal(chooseLanguage(null, []), 'en');
  assert.equal(chooseLanguage(), 'en');
});

const browserSource = (await readFile(new URL('../assets/language.js', import.meta.url), 'utf8')).replace(/^export /gm, '');

function browser({ saved, preferred = ['en-US'], auto = true, blocked = false, pathname = '/', search = '', hash = '' } = {}) {
  const redirects = [];
  const writes = [];
  const listeners = {};
  const link = {
    dataset: { language: 'ja' },
    hash: '',
    addEventListener(name, callback) { listeners[name] = callback; }
  };
  const context = {
    document: {
      documentElement: { dataset: { languageRoutes: JSON.stringify({ ja: '/ja/', en: '/en/' }), ...(auto ? { autoLanguage: 'true' } : {}) } },
      querySelectorAll() { return [link]; }
    },
    navigator: { languages: preferred, language: 'ja-JP' },
    localStorage: {
      getItem() { if (blocked) throw new Error('Storage denied'); return saved; },
      setItem(key, value) { if (blocked) throw new Error('Storage denied'); writes.push([key, value]); }
    },
    location: { pathname, search, hash, replace(target) { redirects.push(target); } }
  };
  vm.runInNewContext(browserSource, context, { filename: 'assets/language.js' });
  return { redirects, writes, listeners, link };
}

test('automatic entry preserves the query and section while choosing a language', () => {
  const result = browser({ preferred: ['ja-JP'], search: '?from=app', hash: '#marutosen' });
  assert.deepEqual(result.redirects, ['/ja/?from=app#marutosen']);
});

test('an explicit localized URL keeps its language despite a saved choice', () => {
  const result = browser({ saved: 'ja', preferred: ['ja-JP'], auto: false, pathname: '/en/' });
  assert.deepEqual(result.redirects, []);
});

test('blocked storage does not prevent browser language selection or manual switching', () => {
  const result = browser({ blocked: true, preferred: ['ja-JP'], hash: '#marutosen' });
  assert.deepEqual(result.redirects, ['/ja/#marutosen']);
  assert.doesNotThrow(() => result.listeners.click());
  assert.equal(result.link.hash, '#marutosen');
});

test('manual language selection persists the choice and keeps the selected section', () => {
  const result = browser({ auto: false, hash: '#marutosen' });
  result.listeners.click();
  assert.deepEqual(result.writes, [['dotpx.language', 'ja']]);
  assert.equal(result.link.hash, '#marutosen');
});

test('the single browser language is used when the language list is unavailable', () => {
  const result = browser({ preferred: null });
  assert.deepEqual(result.redirects, ['/ja/']);
});

test('automatic entry does not redirect to its current path', () => {
  const result = browser({ saved: 'ja', pathname: '/ja/' });
  assert.deepEqual(result.redirects, []);
});

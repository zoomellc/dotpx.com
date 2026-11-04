import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { extname, join, relative, resolve, sep } from 'node:path';
import { build, content, languages, origin, output, pages } from './build.mjs';

const errors = [];
const check = (condition, message) => { if (!condition) errors.push(message); };
const decode = value => value.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt);/gi, (_, entity) => {
  if (entity.startsWith('#')) return String.fromCodePoint(Number(entity[1].toLowerCase() === 'x' ? '0x' + entity.slice(2) : entity.slice(1)));
  return { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' }[entity.toLowerCase()];
});

function structure(value) {
  if (Array.isArray(value)) return value.map(structure);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, structure(value[key])]));
  return typeof value;
}

function inspectContent(value, label) {
  if (typeof value === 'string') {
    if (!/^(?:https?:\/\/|mailto:)/i.test(value)) check(!/[—;:、：]/u.test(value), `${label} contains prohibited punctuation`);
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    inspectContent(child, `${label}.${key}`);
  }
}

for (const page of ['shared', ...pages]) {
  const translations = await Promise.all(languages.map(language => content(page, language)));
  for (let index = 0; index < translations.length; index++) {
    inspectContent(translations[index], `${page}/${languages[index]}.json`);
    const updated = translations[index].updated;
    if (page !== 'shared' && updated !== undefined) {
      const date = new Date(updated + 'T00:00:00Z');
      check(/^\d{4}-\d{2}-\d{2}$/.test(updated) && !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === updated, `${page}/${languages[index]}.json.updated is not a valid ISO date`);
    }
    try { assert.deepEqual(structure(translations[index]), structure(translations[0])); }
    catch { errors.push(`${page}/${languages[index]}.json has a different structure from ${languages[0]}.json`); }
  }
  if (translations[0].sections) {
    const ids = translations[0].sections.map(section => section.id);
    check(new Set(ids).size === ids.length, `${page} has duplicate section IDs`);
    for (let index = 1; index < translations.length; index++) {
      check(JSON.stringify(translations[index].sections.map(section => section.id)) === JSON.stringify(ids), `${page} section IDs differ between languages`);
    }
  }
}

await build();

async function filesIn(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  return (await Promise.all(entries.map(entry => entry.isDirectory() ? filesIn(join(directory, entry.name)) : join(directory, entry.name)))).flat();
}

function parse(html, file) {
  const tags = [...html.matchAll(/<([a-z][\w:-]*)\b([^<>]*)>/gi)].map(match => {
    const attributes = Object.fromEntries([...match[2].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g)].map(attribute => [attribute[1].toLowerCase(), decode(attribute[2] ?? attribute[3] ?? attribute[4])]));
    return { name: match[1].toLowerCase(), attributes };
  });
  const ids = tags.flatMap(tag => tag.attributes.id ? [tag.attributes.id] : []);
  check(new Set(ids).size === ids.length, `${file} has duplicate HTML IDs`);
  const root = tags.find(tag => tag.name === 'html')?.attributes || {};
  const metas = tags.filter(tag => tag.name === 'meta').map(tag => tag.attributes);
  const meta = key => metas.find(tag => tag.name === key || tag.property === key)?.content;
  const links = tags.filter(tag => tag.name === 'link').map(tag => tag.attributes);
  return { file, html, tags, ids: new Set(ids), root, meta, links, canonical: links.filter(link => link.rel === 'canonical'), alternates: links.filter(link => link.rel === 'alternate' && link.hreflang), redirect: metas.some(tag => tag['http-equiv']?.toLowerCase() === 'refresh'), noindex: meta('robots')?.includes('noindex') };
}

const files = await filesIn(output);
const htmlFiles = files.filter(file => extname(file) === '.html');
const documents = new Map(await Promise.all(htmlFiles.map(async file => [file, parse(await readFile(file, 'utf8'), relative(output, file))])));
const paths = new Map(htmlFiles.map(file => [file, '/' + relative(output, file).split(sep).join('/').replace(/index\.html$/, '')]));
const pngs = new Set();
const canonicals = new Set();

async function localTarget(reference, source) {
  let url;
  try { url = new URL(reference, new URL(paths.get(source) || '/', origin)); }
  catch { errors.push(`${relative(output, source)} has an invalid URL ${reference}`); return null; }
  if (url.origin !== origin) return null;
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); }
  catch { errors.push(`${relative(output, source)} has invalid URL encoding ${reference}`); return null; }
  let file = resolve(output, '.' + pathname);
  if (file !== output && !file.startsWith(output + sep)) {
    errors.push(`${reference} escapes the output directory`);
    return null;
  }
  try {
    const info = await stat(file);
    if (info.isDirectory()) file = join(file, 'index.html');
    check((await stat(file)).isFile(), `${reference} is not a file`);
  } catch { errors.push(`${relative(output, source)} references missing ${reference}`); return null; }
  if (url.hash && documents.has(file)) {
    let fragment;
    try { fragment = decodeURIComponent(url.hash.slice(1)); }
    catch { errors.push(`${reference} has an invalid fragment`); return file; }
    check(documents.get(file).ids.has(fragment), `${relative(output, source)} references missing anchor ${reference}`);
  }
  return file;
}

for (const [file, document] of documents) {
  const { tags, meta, links, canonical, alternates } = document;
  const label = document.file;
  check(languages.includes(document.root.lang), `${label} has an unsupported or missing HTML language`);
  check((document.html.match(/<title\b[^>]*>[^<]+<\/title>/gi) || []).length === 1, `${label} needs one nonempty title`);
  check(Boolean(meta('viewport')), `${label} is missing its viewport`);
  check(canonical.length === 1, `${label} needs one canonical URL`);

  for (const tag of tags) {
    for (const key of ['href', 'src', 'poster']) {
      if (tag.attributes[key]) await localTarget(tag.attributes[key], file);
    }
    if (tag.name === 'img') check(Object.hasOwn(tag.attributes, 'alt'), `${label} has an image without alt text`);
    if (tag.attributes.srcset) {
      for (const candidate of tag.attributes.srcset.split(',')) await localTarget(candidate.trim().split(/\s+/)[0], file);
    }
  }

  for (const match of document.html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { JSON.parse(match[1]); } catch { errors.push(`${label} has invalid JSON-LD`); }
  }
  if (document.redirect) continue;

  check(Boolean(meta('description')?.trim()), `${label} needs a description`);
  check(meta('og:url') === canonical[0]?.href, `${label} has conflicting canonical and og:url`);
  check(Boolean(meta('og:title') && meta('og:description') && meta('og:image:alt')), `${label} has incomplete Open Graph text`);
  check(meta('twitter:card') === 'summary_large_image', `${label} is missing its large image card`);
  check(meta('og:locale') === (document.root.lang === 'ja' ? 'ja_JP' : 'en_US'), `${label} has the wrong Open Graph locale`);
  check(meta('og:image:type') === 'image/png' && meta('og:image:width') === '1200' && meta('og:image:height') === '630', `${label} has incorrect Open Graph image metadata`);

  const canonicalURL = canonical[0]?.href;
  if (canonicalURL) {
    check(canonicalURL.startsWith(origin + '/') && !/[?#]/.test(canonicalURL), `${label} has an invalid canonical URL`);
    const target = await localTarget(canonicalURL, file);
    check(documents.get(target)?.canonical[0]?.href === canonicalURL, `${label} canonical target does not point to itself`);
    if (!document.noindex && document.root['data-auto-language'] !== 'true') {
      check(canonicalURL === origin + paths.get(file), `${label} canonical points away from its localized page`);
      canonicals.add(canonicalURL);
    }
  }

  const alternateMap = Object.fromEntries(alternates.map(link => [link.hreflang, link.href]));
  check(alternates.length === languages.length + 1 && [...languages, 'x-default'].every(language => alternateMap[language]), `${label} has incomplete or duplicate hreflang links`);
  for (const alternate of alternates) {
    const target = await localTarget(alternate.href, file);
    const sibling = documents.get(target);
    if (!sibling) { errors.push(`${label} alternate is not a local HTML page`); continue; }
    if (alternate.hreflang !== 'x-default') check(sibling.root.lang === alternate.hreflang, `${label} alternate language does not match its target`);
    const siblingMap = Object.fromEntries(sibling.alternates.map(link => [link.hreflang, link.href]));
    for (const language of [...languages, 'x-default']) check(siblingMap[language] === alternateMap[language], `${label} hreflang links are not reciprocal with ${sibling.file}`);
  }

  const image = meta('og:image');
  check(Boolean(image?.startsWith(origin + '/')), `${label} needs an absolute local Open Graph image URL`);
  if (image) {
    const target = await localTarget(image, file);
    if (target) pngs.add(target);
  }
}

for (const file of pngs) {
  const bytes = await readFile(file);
  const valid = bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) && bytes.toString('ascii', 12, 16) === 'IHDR';
  check(valid, `${relative(output, file)} is not a PNG`);
  if (valid) check(bytes.readUInt32BE(16) === 1200 && bytes.readUInt32BE(20) === 630, `${relative(output, file)} must be 1200 by 630 pixels`);
}
check(pngs.size === pages.length * languages.length, 'Each localized page needs its own Open Graph image');

for (const file of files.filter(file => extname(file) === '.css')) {
  const css = await readFile(file, 'utf8');
  paths.set(file, '/' + relative(output, file).split(sep).join('/'));
  for (const match of css.matchAll(/url\(\s*['"]?([^)'"\s]+)['"]?\s*\)/g)) await localTarget(match[1], file);
}

const sitemap = await readFile(join(output, 'sitemap.xml'), 'utf8');
const sitemapURLs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => decode(match[1]));
check(sitemapURLs.length === new Set(sitemapURLs).size, 'Sitemap contains duplicate URLs');
check(sitemapURLs.length === canonicals.size && sitemapURLs.every(url => canonicals.has(url)), 'Sitemap does not match the canonical localized pages');
const robots = await readFile(join(output, 'robots.txt'), 'utf8');
check(robots.includes(`Sitemap: ${origin}/sitemap.xml`), 'robots.txt does not advertise the sitemap');

if (errors.length) {
  console.error([...new Set(errors)].map(error => `- ${error}`).join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Checked ${documents.size} HTML pages and ${pngs.size} Open Graph images`);
  console.log('Locale structure, links, anchors, resources, metadata and sitemap passed');
}

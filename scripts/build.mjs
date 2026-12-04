import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const output = join(root, 'dist');
export const origin = 'https://dotpx.com';
export const languages = ['ja', 'en'];
export const projects = ['plantdiary', 'birdcarediary', 'issho', 'ambient', 'qrnow', 'marutosen', 'chemicalmemo'];
export const legalPages = ['privacy', 'terms', 'ambient-data-deletion'];
export const pages = ['home', ...projects, ...legalPages];
const legalNames = { privacy: 'privacy_policy.html', terms: 'terms_of_service.html', 'ambient-data-deletion': 'ambient-data-deletion.html' };

export function route(page, language) {
  if (page === 'home') return language ? `/${language}/` : '/';
  if (legalNames[page]) return language ? `/${language}/${legalNames[page]}` : `/${page}/`;
  return language ? `/${page}/${language}/` : `/${page}/`;
}

export const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export const content = async (page, language) => JSON.parse(await readFile(join(root, 'src/content', page, `${language}.json`), 'utf8'));
const paragraphs = values => (values || []).map(text => `<p>${escape(text)}</p>`).join('\n');
const absolute = path => origin + path;
const routes = page => Object.fromEntries(languages.map(language => [language, route(page, language)]));
const icons = {};
const documents = {};
const storeBadges = {
  'App Store': { src: '/assets/badges/app-store.webp', width: 299, height: 100 },
  'Google Play': { src: '/assets/badges/google-play.webp', width: 336, height: 100 },
  'Microsoft Store': { src: '/assets/badges/microsoft-store.svg', width: 161, height: 44 },
  'Snap Store': { src: '/assets/badges/snap-store.svg', width: 182, height: 56 }
};

function header(page, language, common) {
  return `<a class="skip-link" href="#main">${escape(common.skip)}</a>
<header class="site-header shell">
  <a class="brand" href="/${language}/" aria-label="dotpx ${escape(common.home)}">dotpx</a>
  <nav class="languages" aria-label="${escape(common.language)}">
    ${languages.map(code => `<a href="${route(page, code)}" hreflang="${code}" lang="${code}" data-language="${code}"${code === language ? ' aria-current="true"' : ''}>${code === 'ja' ? '日本語' : 'English'}</a>`).join('\n    ')}
  </nav>
</header>`;
}

function footer(language, common) {
  return `<footer class="site-footer shell">
  <nav class="footer-links" aria-label="${escape(common.siteInformation)}">
    <a href="${route('privacy', language)}">${escape(common.privacy)}</a>
    <a href="${route('terms', language)}">${escape(common.terms)}</a>
    <a href="https://zoome.co.jp/">${escape(common.company)}</a>
  </nav>
  <span class="copyright">© zoome LLC</span>
</footer>`;
}

function render(page, language, body, options = {}) {
  const data = options.data || documents[page][language];
  const common = documents.shared[language];
  const canonical = absolute(route(page, language));
  const title = page === 'home' ? `dotpx | ${data.title.replaceAll('\n', ' ')}` : `${data.title} | dotpx`;
  const imagePage = options.imagePage || page;
  const image = absolute(`/assets/og/${imagePage}-${language}.png`);
  const schema = page === 'home' ? {
    '@context': 'https://schema.org', '@type': 'WebSite', name: 'dotpx', url: canonical,
    description: data.description, inLanguage: language,
    publisher: { '@type': 'Organization', name: 'zoome LLC', url: 'https://zoome.co.jp/' }
  } : projects.includes(page) ? {
    '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: data.title,
    description: data.description, url: canonical, inLanguage: data.appLanguages || language,
    image: absolute(icons[page]), operatingSystem: data.platforms.join(', '),
    publisher: { '@type': 'Organization', name: 'zoome LLC', url: 'https://zoome.co.jp/' }
  } : null;
  return `<!doctype html>
<html lang="${language}" data-language-routes="${escape(JSON.stringify(routes(page)))}"${options.auto ? ' data-auto-language="true"' : ''}>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escape(title)}</title>
  <meta name="description" content="${escape(data.description)}">
  ${options.noindex ? '<meta name="robots" content="noindex">' : ''}
  <link rel="canonical" href="${canonical}">
  ${languages.map(code => `<link rel="alternate" hreflang="${code}" href="${absolute(route(page, code))}">`).join('\n  ')}
  <link rel="alternate" hreflang="x-default" href="${absolute(route(page))}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="dotpx">
  <meta property="og:title" content="${escape(title)}">
  <meta property="og:description" content="${escape(data.description)}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:locale" content="${language === 'ja' ? 'ja_JP' : 'en_US'}">
  <meta property="og:locale:alternate" content="${language === 'ja' ? 'en_US' : 'ja_JP'}">
  <meta property="og:image" content="${image}">
  <meta property="og:image:type" content="image/png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${escape(data.title.replaceAll('\n', ' '))}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" type="image/svg+xml" href="/assets/favicon.svg">
  <link rel="stylesheet" href="/assets/site.css">
  <script type="module" src="/assets/language.js"></script>
  ${schema ? `<script type="application/ld+json">${JSON.stringify(schema).replaceAll('<', '\\u003c')}</script>` : ''}
</head>
<body>
${header(page, language, common)}
${body}
${footer(language, common)}
</body>
</html>\n`;
}

function home(language) {
  const data = documents.home[language];
  const common = documents.shared[language];
  const list = projects.map(page => {
    const app = documents[page][language];
    return `<li><a class="project-link" href="${route(page, language)}">
      <img class="project-icon" src="${icons[page]}" width="56" height="56" alt="">
      <div><h3 class="project-name">${escape(app.title)}</h3><p class="project-description">${escape(app.tagline)}</p><p class="project-platforms">${escape(app.platforms.join(' / '))}${app.status ? ` · ${escape(app.status)}` : ''}</p></div>
      <span class="arrow" aria-hidden="true">↗</span>
    </a></li>`;
  });
  return `<main id="main" class="shell">
  <section class="intro" aria-labelledby="intro-title"><h1 id="intro-title">${data.title.split('\n').map(escape).join('<br>')}</h1><p class="lead">${escape(data.lead)}</p></section>
  <section id="apps" aria-labelledby="apps-title"><h2 class="section-heading" id="apps-title">${escape(common.projects)}</h2><ul class="project-list">${list.join('\n')}</ul></section>
  <p class="about">${escape(data.about)}</p>
</main>`;
}

function storeLink(store) {
  if (!store.href) return `<button class="store-unavailable" type="button" disabled>${escape(store.label)}</button>`;
  const badge = storeBadges[store.label];
  if (!badge) throw new Error(`Missing official store badge for ${store.label}`);
  return `<a class="store-badge" href="${escape(store.href)}"><img src="${badge.src}" width="${badge.width}" height="${badge.height}" alt="${escape(store.label)}"></a>`;
}

function product(page, language) {
  const data = documents[page][language];
  const common = documents.shared[language];
  return `<main id="main" class="shell">
  <a class="back-link" href="/${language}/#apps">← ${escape(common.back)}</a>
  <header class="product-header"><img class="project-icon" src="${icons[page]}" width="96" height="96" alt=""><div><h1>${escape(data.title)}</h1><p class="platforms">${escape(data.platforms.join(' / '))}</p></div></header>
  <div class="product-copy"><p class="product-tagline">${escape(data.tagline)}</p><p class="lead">${escape(data.lead)}</p></div>
  ${data.status ? `<p>${escape(data.status)}</p>` : ''}
  <div class="downloads" role="group" aria-label="${escape(common.download)}">${data.stores.map(storeLink).join('\n')}${data.web ? `<a class="web-link" href="${escape(data.web.href)}">${escape(data.web.label)}</a>` : ''}</div>
  ${data.features.length ? `<section class="features" aria-labelledby="features-title"><h2 id="features-title" class="section-heading">${escape(common.features)}</h2><div class="features-list">${data.features.map(feature => `<div class="feature"><h3>${escape(feature.title)}</h3><p>${escape(feature.text)}</p></div>`).join('\n')}</div></section>` : ''}
</main>`;
}

function isshoDownload() {
  const { stores, title } = documents.issho.en;
  const appStore = stores.find(store => store.label === 'App Store')?.href;
  const googlePlay = stores.find(store => store.label === 'Google Play')?.href;
  if (!appStore || !googlePlay) throw new Error('Missing issho store URLs');

  const productPath = route('issho');
  const destinations = JSON.stringify({ appStore, googlePlay, productPath }).replaceAll('<', '\\u003c');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escape(title)}</title>
  <meta name="robots" content="noindex">
  <link rel="canonical" href="${absolute(productPath)}">
  <noscript><meta http-equiv="refresh" content="0; url=${productPath}"></noscript>
  <script>
    const destinations = ${destinations};
    const userAgent = navigator.userAgent;
    // Safari on iPad can identify itself as a Mac in desktop browsing mode.
    const isDesktopModeIPad = /Macintosh/i.test(userAgent) && navigator.maxTouchPoints > 1;
    let destination = destinations.productPath;
    if (navigator.userAgentData?.platform === 'Android' || /Android/i.test(userAgent)) {
      destination = destinations.googlePlay;
    } else if (/iPhone|iPad/i.test(userAgent) || isDesktopModeIPad) {
      destination = destinations.appStore;
    }
    location.replace(destination);
  </script>
</head>
<body>
  <a href="${productPath}">${escape(title)}</a>
</body>
</html>\n`;
}

function legal(page, language) {
  const data = documents[page][language];
  const common = documents.shared[language];
  return `<main id="main" class="shell"><article class="legal">
  <h1>${escape(data.title)}</h1>
  <p class="updated">${escape(common.updated)} <time datetime="${data.updated}">${escape(data.updated)}</time></p>
  <p class="lead">${escape(data.lead)}</p>
  <details class="legal-toc"><summary>${escape(common.contents)}</summary><ul>${data.sections.map(section => `<li><a href="#${section.id}">${escape(section.title)}</a></li>`).join('')}</ul></details>
  ${data.sections.map(section => `<section class="legal-section" id="${section.id}">${(section.aliases || []).map(id => `<span id="${escape(id)}"></span>`).join('')}<h2>${escape(section.title)}</h2>${paragraphs(section.paragraphs)}${section.items?.length ? `<${section.ordered ? 'ol' : 'ul'}>${section.items.map(item => `<li>${escape(item)}</li>`).join('')}</${section.ordered ? 'ol' : 'ul'}>` : ''}${section.links?.length ? `<ul class="legal-links">${section.links.map(link => `<li><a href="${escape(link.href)}">${escape(link.label)}</a></li>`).join('')}</ul>` : ''}</section>`).join('\n')}
  </article></main>`;
}

async function emit(path, html) {
  const destination = join(output, path.endsWith('/') ? path + 'index.html' : path);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, html);
}

export async function build() {
  for (const page of ['shared', ...pages]) {
    documents[page] = {};
    for (const language of languages) documents[page][language] = await content(page, language);
  }
  const assetNames = await readdir(join(root, 'assets/projects'));
  for (const page of projects) {
    const filename = assetNames.find(name => name.startsWith(page + '.'));
    if (!filename) throw new Error(`Missing project icon for ${page}`);
    icons[page] = '/assets/projects/' + filename;
  }
  await rm(output, { recursive: true, force: true });
  await mkdir(output, { recursive: true });
  await cp(join(root, 'assets'), join(output, 'assets'), { recursive: true });
  for (const name of ['CNAME', 'app-ads.txt']) await cp(join(root, name), join(output, name));
  await writeFile(join(output, '.nojekyll'), '');
  // Preserve old asset URLs for shared links and previously cached HTML.
  for (const directory of ['chemicalmemo', 'plantdiary', 'birdcarediary']) {
    await cp(join(root, directory), join(output, directory), { recursive: true, filter: path => !/\.(html|css)$/.test(path) });
  }
  for (const page of pages) {
    const body = language => page === 'home' ? home(language) : projects.includes(page) ? product(page, language) : legal(page, language);
    for (const language of languages) await emit(route(page, language), render(page, language, body(language)));
    await emit(route(page), render(page, 'en', body('en'), { auto: true }));
  }
  await emit('/issho/dl/', isshoDownload());
  const common = documents.shared.en;
  await emit('/404.html', render('home', 'en', `<main id="main" class="shell simple-page"><h1>${escape(common.notFoundTitle)}</h1><p>${escape(common.notFoundDescription)}</p><a href="/">${escape(common.home)}</a></main>`, { noindex: true, imagePage: 'home', data: { title: common.notFoundTitle, description: common.notFoundDescription } }));
  const urls = pages.flatMap(page => languages.map(language => `<url><loc>${absolute(route(page, language))}</loc>${languages.map(code => `<xhtml:link rel="alternate" hreflang="${code}" href="${absolute(route(page, code))}"/>`).join('')}<xhtml:link rel="alternate" hreflang="x-default" href="${absolute(route(page))}"/></url>`));
  await writeFile(join(output, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`);
  await writeFile(join(output, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`);
  console.log(`Built ${pages.length * 3 + 2} pages in dist`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await build();

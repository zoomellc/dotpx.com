export const supportedLanguages = ['ja', 'en'];

export function chooseLanguage(saved, preferred = []) {
  if (supportedLanguages.includes(saved)) return saved;
  for (const candidate of preferred) {
    const base = String(candidate).toLowerCase().split('-')[0];
    if (supportedLanguages.includes(base)) return base;
  }
  return 'en';
}

if (typeof document !== 'undefined') {
  const storageKey = 'dotpx.language';
  let saved;
  try { saved = localStorage.getItem(storageKey); } catch {}
  const routes = JSON.parse(document.documentElement.dataset.languageRoutes || '{}');

  document.querySelectorAll('[data-language]').forEach(link => {
    link.addEventListener('click', () => {
      try { localStorage.setItem(storageKey, link.dataset.language); } catch {}
      // Keep a legal section selected while changing languages.
      if (location.hash) link.hash = location.hash;
    });
  });

  if (document.documentElement.dataset.autoLanguage === 'true') {
    const language = chooseLanguage(saved, navigator.languages || [navigator.language]);
    const target = routes[language];
    if (target && location.pathname !== target) {
      location.replace(target + location.search + location.hash);
    }
  }
}

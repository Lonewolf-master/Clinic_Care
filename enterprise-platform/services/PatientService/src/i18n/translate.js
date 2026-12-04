// WHAT: Selects a supported language and interpolates translated messages.
// COVERS: English/French page and API localization
// USES: message dictionaries
import en from './messages.en.js';
import fr from './messages.fr.js';

export const messages = { en, fr };
export function translate(language, key, values = {}) {
  let text = messages[language]?.[key] ?? messages.en[key] ?? key;
  for (const [name, value] of Object.entries(values)) text = text.replaceAll(`{${name}}`, String(value));
  return text;
}
export function chooseLanguage({ query, cookie, preferredLanguage, acceptLanguage, fallback = 'en' } = {}) {
  if (['en', 'fr'].includes(query)) return query;
  if (['en', 'fr'].includes(cookie)) return cookie;
  if (['en', 'fr'].includes(preferredLanguage)) return preferredLanguage;
  const choices = String(acceptLanguage ?? '').split(',').map((part) => {
    const [tag, q = 'q=1'] = part.trim().split(';');
    return { language: tag.toLowerCase().split('-')[0], quality: Number(q.replace('q=', '')) || 0 };
  }).sort((a, b) => b.quality - a.quality);
  return choices.find((item) => ['en', 'fr'].includes(item.language))?.language ?? fallback;
}

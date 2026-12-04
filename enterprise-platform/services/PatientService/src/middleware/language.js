// WHAT: Chooses and exposes the current language to views and controllers.
// COVERS: bilingual pages and Accept-Language API selection
// USES: cookies and i18n translations
import { parseCookies } from '../lib/cookies.js';
import { chooseLanguage, translate } from '../i18n/translate.js';

export function language(config) {
  return (req, res, next) => {
    const cookies = parseCookies(req.headers.cookie);
    const lang = chooseLanguage({ query: req.query.lang, cookie: cookies.cc_lang, acceptLanguage: req.get('accept-language'), fallback: config.defaultLanguage });
    if (req.query.lang && ['en', 'fr'].includes(req.query.lang)) {
      res.append('Set-Cookie', `cc_lang=${req.query.lang}; Path=/; Max-Age=31536000; SameSite=Strict`);
    }
    req.language = lang;
    res.locals.language = lang;
    res.locals.t = (key, values) => translate(lang, key, values);
    res.locals.formatDate = (date) => date ? new Intl.DateTimeFormat(lang, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Africa/Douala' }).format(new Date(date)) : '';
    next();
  };
}

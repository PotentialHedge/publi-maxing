/**
 * Languages: English, Hochdeutsch and Schweizerdeutsch ("CH", Züritüütsch-ish). The choice is
 * a cookie (LOCALE_COOKIE), set by the language switch in the footer; without one, a browser
 * that asks for German gets German.
 */
export const LOCALES = ['en', 'de', 'ch'] as const;
export type Locale = (typeof LOCALES)[number];
export const LOCALE_COOKIE = 'pm_lang';
/** The year of the last "year on Publi" the rider watched; until then the front page shows it off. */
export const WRAPPED_SEEN_COOKIE = 'pm_wrapped_seen';
export const LOCALE_LABEL: Record<Locale, string> = { en: 'EN', de: 'DE', ch: 'CH' };
export const LOCALE_NAME: Record<Locale, string> = { en: 'English', de: 'Deutsch', ch: 'Schwiizerdütsch' };

export function parseLocale(v: unknown): Locale | null {
  return LOCALES.includes(v as Locale) ? (v as Locale) : null;
}

/** From an Accept-Language header: German (any region) → de, else en. */
export function localeFromAcceptLanguage(h: string | null | undefined): Locale {
  if (!h) return 'en';
  for (const part of h.split(',')) {
    const tag = part.split(';')[0].trim().toLowerCase();
    if (tag === 'gsw' || tag.startsWith('gsw-')) return 'ch';
    if (tag === 'de' || tag.startsWith('de-')) return 'de';
    if (tag === 'en' || tag.startsWith('en-')) return 'en';
  }
  return 'en';
}

/** The BCP 47 tag for Intl and <html lang>. */
export const INTL_TAG: Record<Locale, string> = { en: 'en-CH', de: 'de-CH', ch: 'de-CH' };
export const HTML_LANG: Record<Locale, string> = { en: 'en', de: 'de', ch: 'gsw' };

/** The site chrome (header and footer). Page bodies are still English except /wrapped. */
export const CHROME = {
  en: {
    leaderboard: 'Leaderboard',
    map: 'Map',
    me: 'My stats',
    login: 'Log in',
    wrapped: 'My year',
    language: 'Language',
  },
  de: {
    leaderboard: 'Rangliste',
    map: 'Karte',
    me: 'Meine Stats',
    login: 'Anmelden',
    wrapped: 'Mein Jahr',
    language: 'Sprache',
  },
  ch: {
    leaderboard: 'Ranglischte',
    map: 'Charte',
    me: 'Mini Stats',
    login: 'Iilogge',
    wrapped: 'Mis Johr',
    language: 'Sprooch',
  },
} satisfies Record<Locale, Record<string, string>>;

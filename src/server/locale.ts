import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import { LOCALE_COOKIE, localeFromAcceptLanguage, parseLocale, type Locale } from '@/lib/i18n';

/** The visitor's language: their choice (cookie), else what their browser asks for. */
export const currentLocale = cache(async (): Promise<Locale> => {
  const chosen = parseLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  if (chosen) return chosen;
  return localeFromAcceptLanguage((await headers()).get('accept-language'));
});

import { describe, expect, it } from 'vitest';
import { localeFromAcceptLanguage, parseLocale } from '@/lib/i18n';
import { WRAPPED_STRINGS } from '@/lib/wrapped-strings';

describe('locale', () => {
  it('reads the browser language', () => {
    expect(localeFromAcceptLanguage('de-CH,de;q=0.9,en;q=0.8')).toBe('de');
    expect(localeFromAcceptLanguage('gsw-CH,de;q=0.9')).toBe('ch');
    expect(localeFromAcceptLanguage('fr-CH,en;q=0.5')).toBe('en');
    expect(localeFromAcceptLanguage(null)).toBe('en');
  });
  it('only accepts known cookie values', () => {
    expect(parseLocale('ch')).toBe('ch');
    expect(parseLocale('fr')).toBeNull();
  });
  it('formats wrapped durations per language', () => {
    expect(WRAPPED_STRINGS.en.duration(171_300)).toBe('47h 35 min');
    expect(WRAPPED_STRINGS.en.duration(2_640)).toBe('44 min');
    expect(WRAPPED_STRINGS.de.duration(171_300)).toBe('47 h 35 min');
    expect(WRAPPED_STRINGS.ch.months[7]).toBe('Auguscht');
  });
});

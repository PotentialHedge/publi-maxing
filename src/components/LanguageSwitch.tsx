'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { LOCALE_COOKIE, LOCALE_LABEL, LOCALE_NAME, LOCALES, type Locale } from '@/lib/i18n';
import { Segmented } from './ui/Segmented';

/** EN / DE / CH. Remembered in a cookie for a year; the server renders the page in it. */
export function LanguageSwitch({ value, label }: { value: Locale; label: string }) {
  const router = useRouter();
  const [current, setCurrent] = useState(value);
  const [, start] = useTransition();
  return (
    <Segmented
      label={label}
      value={current}
      options={LOCALES.map((l) => ({ value: l, label: LOCALE_LABEL[l], title: LOCALE_NAME[l] }))}
      onChange={(v) => {
        setCurrent(v as Locale);
        document.cookie = `${LOCALE_COOKIE}=${v}; path=/; max-age=${365 * 86400}; samesite=lax`;
        start(() => router.refresh());
      }}
    />
  );
}

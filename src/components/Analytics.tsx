'use client';

import { useEffect } from 'react';
import { analyticsUrl, UMAMI_DOMAIN, UMAMI_SCRIPT, UMAMI_WEBSITE_ID } from '@/lib/analytics';

const BEFORE_SEND = 'publimaxxingBeforeSend';

type Payload = { url?: string; referrer?: string; [key: string]: unknown };

/**
 * The Umami tracker: cookieless page views, client-side navigations included. Every hit passes through
 * `analyticsUrl` first, and that hook has to exist before the tracker's first page view, so the script is
 * added here, after the hook, never as a plain <script> in the layout.
 */
export function Analytics() {
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    w[BEFORE_SEND] = (_type: string, payload: Payload) => {
      const origin = window.location.origin;
      return {
        ...payload,
        url: payload.url && analyticsUrl(payload.url, origin),
        referrer: payload.referrer && analyticsUrl(payload.referrer, origin),
      };
    };
    if (document.querySelector('script[data-website-id]')) return;
    const script = document.createElement('script');
    script.defer = true;
    // CORS mode: the site is cross-origin isolated (COEP require-corp, for the sync's WASM).
    script.crossOrigin = 'anonymous';
    script.src = UMAMI_SCRIPT;
    script.dataset.websiteId = UMAMI_WEBSITE_ID;
    script.dataset.beforeSend = BEFORE_SEND;
    script.dataset.domains = UMAMI_DOMAIN;
    script.dataset.excludeHash = 'true';
    document.head.appendChild(script);
  }, []);
  return null;
}

'use client';
import { useEffect } from 'react';
import { Seenlab } from './browser.js';

/** Put it in app/layout or pages/_app: <SeenlabScript projectKey="sl_…" />. Route changes are counted by themselves. */
export function SeenlabScript({ projectKey, debug, endpoint, pageviews }) {
  useEffect(() => {
    Seenlab.start(projectKey, { debug, endpoint, pageviews });
  }, [projectKey]);
  return null;
}

/** Put it on your pricing page, also inside a server component: counts the people who saw it. */
export function SeenlabPaywall() {
  useEffect(() => {
    Seenlab.paywall();
  }, []);
  return null;
}

export { Seenlab };

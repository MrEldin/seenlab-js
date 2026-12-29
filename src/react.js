'use client';
import { useEffect } from 'react';
import { Seenlab } from './browser.js';

/** Starts Seenlab once. Put it around your app: <SeenlabProvider projectKey="sl_…">. */
export function SeenlabProvider({ projectKey, debug, endpoint, pageviews, children }) {
  useEffect(() => {
    Seenlab.start(projectKey, { debug, endpoint, pageviews });
  }, [projectKey]);
  return children ?? null;
}

/** The Seenlab calls: const seenlab = useSeenlab(); seenlab.signup(). */
export function useSeenlab() {
  return Seenlab;
}

/** Put it in your pricing component: counts the people who saw it. */
export function useSeenlabPaywall() {
  useEffect(() => {
    Seenlab.paywall();
  }, []);
}

export { Seenlab };

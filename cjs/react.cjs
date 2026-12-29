'use client';
const { useEffect } = require('react');
const { Seenlab } = require('./browser.cjs');

/** Starts Seenlab once. Put it around your app: <SeenlabProvider projectKey="sl_…">. */
function SeenlabProvider({ projectKey, debug, endpoint, pageviews, children }) {
  useEffect(() => {
    Seenlab.start(projectKey, { debug, endpoint, pageviews });
  }, [projectKey]);
  return children ?? null;
}

/** The Seenlab calls: const seenlab = useSeenlab(); seenlab.signup(). */
function useSeenlab() {
  return Seenlab;
}

/** Put it in your pricing component: counts the people who saw it. */
function useSeenlabPaywall() {
  useEffect(() => {
    Seenlab.paywall();
  }, []);
}

exports.SeenlabProvider = SeenlabProvider;
exports.useSeenlab = useSeenlab;
exports.useSeenlabPaywall = useSeenlabPaywall;
exports.Seenlab = Seenlab;

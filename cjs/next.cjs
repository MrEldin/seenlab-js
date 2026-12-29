'use client';
const { useEffect } = require('react');
const { Seenlab } = require('./browser.cjs');

/** Put it in app/layout or pages/_app: <SeenlabScript projectKey="sl_…" />. Route changes are counted by themselves. */
function SeenlabScript({ projectKey, debug, endpoint, pageviews }) {
  useEffect(() => {
    Seenlab.start(projectKey, { debug, endpoint, pageviews });
  }, [projectKey]);
  return null;
}

/** Put it on your pricing page, also inside a server component: counts the people who saw it. */
function SeenlabPaywall() {
  useEffect(() => {
    Seenlab.paywall();
  }, []);
  return null;
}

exports.SeenlabScript = SeenlabScript;
exports.SeenlabPaywall = SeenlabPaywall;
exports.Seenlab = Seenlab;

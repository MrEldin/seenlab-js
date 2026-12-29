'use strict';
const { Seenlab } = require('./browser.cjs');

/** app.use(SeenlabPlugin, { projectKey: 'sl_…' }), then this.$seenlab or useSeenlab(). */
const SeenlabPlugin = {
  install(app, options = {}) {
    const { projectKey, ...rest } = typeof options === 'string' ? { projectKey: options } : options;
    Seenlab.start(projectKey, rest);
    app.config.globalProperties.$seenlab = Seenlab;
  },
};

function useSeenlab() {
  return Seenlab;
}

exports.SeenlabPlugin = SeenlabPlugin;
exports.useSeenlab = useSeenlab;
exports.Seenlab = Seenlab;

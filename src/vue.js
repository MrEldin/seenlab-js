import { Seenlab } from './browser.js';

/** app.use(SeenlabPlugin, { projectKey: 'sl_…' }), then this.$seenlab or useSeenlab(). */
export const SeenlabPlugin = {
  install(app, options = {}) {
    const { projectKey, ...rest } = typeof options === 'string' ? { projectKey: options } : options;
    Seenlab.start(projectKey, rest);
    app.config.globalProperties.$seenlab = Seenlab;
  },
};

export function useSeenlab() {
  return Seenlab;
}

export { Seenlab };

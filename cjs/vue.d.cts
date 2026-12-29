import type { Seenlab as SeenlabType, StartOptions } from './index.cjs';

/** app.use(SeenlabPlugin, { projectKey: 'sl_…' }) */
export declare const SeenlabPlugin: {
  install(app: any, options: string | (StartOptions & { projectKey: string })): void;
};
/** The Seenlab calls. */
export declare function useSeenlab(): typeof SeenlabType;
export { Seenlab } from './index.cjs';

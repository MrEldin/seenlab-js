import type { StartOptions } from './index.cjs';

/** Put it in app/layout or pages/_app. */
export declare function SeenlabScript(props: StartOptions & {
  /** Your project key. Copy it from Seenlab: Money, Connect. */
  projectKey: string;
}): null;
/** Put it on your pricing page: counts the people who saw it. */
export declare function SeenlabPaywall(): null;
export { Seenlab } from './index.cjs';

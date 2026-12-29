import type { ReactNode } from 'react';
import type { Seenlab as SeenlabType, StartOptions } from './index.cjs';

export interface SeenlabProps extends StartOptions {
  /** Your project key. Copy it from Seenlab: Money, Connect. */
  projectKey: string;
}
/** Starts Seenlab once. Put it around your app. */
export declare function SeenlabProvider(props: SeenlabProps & { children?: ReactNode }): any;
/** The Seenlab calls. */
export declare function useSeenlab(): typeof SeenlabType;
/** Put it in your pricing component: counts the people who saw it. */
export declare function useSeenlabPaywall(): void;
export { Seenlab } from './index.cjs';

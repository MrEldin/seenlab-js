export interface StartOptions {
  /** Prints one line in the console for everything that is sent, with the server's answer. */
  debug?: boolean;
  /** `false`: do not count page visits. */
  pageviews?: boolean;
  /** Where events go. Only useful for tests. */
  endpoint?: string;
}

export interface ServerOptions {
  /** Prints one line for everything that is sent, with the server's answer. */
  debug?: boolean;
  /** Milliseconds between two sends. Default: 10000. */
  flushInterval?: number;
  /** Where events go. Only useful for tests. */
  endpoint?: string;
}

export interface EventOptions {
  /** The customer's two-letter country code, if you know it. */
  country?: string;
}

export type CustomerId = string | number | bigint;

/** In the browser: `Seenlab.start('sl_…')`. On a server: `new Seenlab('sl_…')`. */
export declare class Seenlab {
  static readonly version: string;
  /** Browser: starts Seenlab. Page visits and where they came from are counted from here on. */
  static start(key: string, options?: StartOptions): void;
  /** Browser: the visitor made an account. Counted once per person. */
  static signup(): void;
  /** Browser: the visitor saw your prices. Counted once per person. */
  static paywall(): void;
  /** Browser: the visitor started a free trial. Counted once per person. */
  static trial(): void;
  /** Browser: the visitor paid. With a transaction id the same payment never counts twice. */
  static purchase(amount: number, currency?: string, transactionId?: string): void;
  /** Browser: anything else, under the name you give it (at most 40 characters). */
  static track(name: string): void;
  /** Browser: `true` stops Seenlab in this browser and deletes what it kept. `false` turns it on again. */
  static optOut(out?: boolean): void;

  /** Server: a client for your project. */
  constructor(key: string | undefined, options?: ServerOptions);
  /** Server: a customer made an account. Counted once per customer. */
  signup(customerId: CustomerId, options?: EventOptions): void;
  /** Server: a customer saw your prices. Counted once per customer. */
  paywall(customerId: CustomerId, options?: EventOptions): void;
  /** Server: a customer started a free trial. Counted once per customer. */
  trial(customerId: CustomerId, options?: EventOptions): void;
  /** Server: a customer paid. With a transaction id the same payment never counts twice. */
  purchase(customerId: CustomerId, amount: number, currency?: string, transactionId?: string, options?: EventOptions): void;
  /** Server: anything else, under the name you give it (at most 40 characters). */
  track(customerId: CustomerId, name: string, options?: EventOptions): void;
  /** Server: sends everything that waits. Await it in serverless functions. Never throws. */
  flush(): Promise<void>;
  /** Server: sends what is left and stops. */
  close(): Promise<void>;
}

export default Seenlab;

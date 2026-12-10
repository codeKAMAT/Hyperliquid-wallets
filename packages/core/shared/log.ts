declare const __DEV__: boolean | undefined;

/** Dev-only trace for lifecycle/sync events (visible in the Metro terminal). */
export function devLog(...args: unknown[]): void {
  if (typeof __DEV__ !== 'undefined' && __DEV__ && process.env.NODE_ENV !== 'test') console.log(...args);
}

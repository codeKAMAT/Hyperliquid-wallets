import AsyncStorage from '@react-native-async-storage/async-storage';

/** Small key-value seam so persistence can be unit-tested and swapped. */
export interface KV {
  getMany(keys: readonly string[]): Promise<Record<string, string | null>>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export const asyncStorageKV: KV = {
  async getMany(keys) {
    const pairs = await AsyncStorage.multiGet(keys as string[]);
    return Object.fromEntries(pairs);
  },
  set: (key, value) => AsyncStorage.setItem(key, value),
  remove: (key) => AsyncStorage.removeItem(key),
};

export function memoryKV(initial: Record<string, string> = {}): KV & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    async getMany(keys) {
      return Object.fromEntries(keys.map((k) => [k, data.get(k) ?? null]));
    },
    async set(key, value) {
      data.set(key, value);
    },
    async remove(key) {
      data.delete(key);
    },
  };
}

const NS = 'hlwm:v1';
/** Every per-user key is namespaced by profile id; wallet-scoped keys also by address. */
export const storageKeys = {
  session: `${NS}:session`,
  /** Device-wide appearance choice (system / light / dark); not tied to a profile. */
  appearance: `${NS}:appearance`,
  /** Device-wide: the "new UI" announcement was dismissed or followed. */
  newUiAnnouncement: `${NS}:announce:wake`,
  rules: (profileId: string) => `${NS}:p:${profileId}:rules`,
  inbox: (profileId: string) => `${NS}:p:${profileId}:inbox`,
  checkpoint: (profileId: string, address: string) => `${NS}:p:${profileId}:cp:${address}`,
  /** Offline cache of a wallet's newest fills (see FillCache). */
  fills: (profileId: string, address: string) => `${NS}:p:${profileId}:fills:${address}`,
};

export function safeJsonParse(text: string | null | undefined): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * Coalesces writes per key. Frequent updates (a checkpoint can advance several times a second
 * for an active wallet) become at most one write per key per `delayMs`.
 */
export class DebouncedWriter {
  private pending = new Map<string, () => string>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inflight: Promise<void> = Promise.resolve();

  constructor(
    private readonly kv: KV,
    private readonly delayMs: number,
  ) {}

  schedule(key: string, serialize: () => string): void {
    this.pending.set(key, serialize);
    if (!this.timer) this.timer = setTimeout(() => void this.flush(), this.delayMs);
  }

  async flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const batch = [...this.pending.entries()];
    this.pending.clear();
    const run = async () => {
      for (const [key, serialize] of batch) {
        try {
          await this.kv.set(key, serialize());
        } catch {
          // Storage failure (quota, private mode): keep running; settings just won't persist.
        }
      }
    };
    this.inflight = this.inflight.then(run);
    return this.inflight;
  }

  cancel(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.pending.clear();
  }
}

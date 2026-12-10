export type Listener = () => void;

export interface ReadableStore<T> {
  get(): T;
  subscribe(listener: Listener): () => void;
}

/** Tiny observable value for useSyncExternalStore. State objects are treated as immutable. */
export class Store<T> implements ReadableStore<T> {
  private listeners = new Set<Listener>();
  constructor(private value: T) {}

  get = (): T => this.value;

  set(next: T): void {
    if (Object.is(next, this.value)) return;
    this.value = next;
    this.listeners.forEach((l) => l());
  }

  update(fn: (prev: T) => T): void {
    this.set(fn(this.value));
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  listenerCount(): number {
    return this.listeners.size;
  }

  clearListeners(): void {
    this.listeners.clear();
  }
}

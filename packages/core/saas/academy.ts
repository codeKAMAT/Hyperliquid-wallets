import { useEffect, useSyncExternalStore } from 'react';
import { DebouncedWriter, asyncStorageKV, safeJsonParse } from '../data/local/storage';
import { Store } from '../shared/store';

/**
 * Academy progress: which lessons are finished and which quiz answers were right. Device-local
 * like the rest of the demo, loaded once on first use.
 */
export interface AcademyProgress {
  readonly completed: readonly string[];
  /** Lesson slug → whether the quiz was answered correctly on the first try. */
  readonly quiz: Readonly<Record<string, boolean>>;
  readonly lastLesson: string | null;
}

export const ACADEMY_STORAGE_KEY = 'wake:v1:academy';
const EMPTY: AcademyProgress = { completed: [], quiz: {}, lastLesson: null };

const store = new Store<AcademyProgress>(EMPTY);
const writer = new DebouncedWriter(asyncStorageKV, 300);
let loaded = false;

function load(): Promise<void> {
  if (loaded) return Promise.resolve();
  loaded = true;
  return asyncStorageKV
    .getMany([ACADEMY_STORAGE_KEY])
    .then((r) => {
      const p = safeJsonParse(r[ACADEMY_STORAGE_KEY]) as Partial<AcademyProgress> | undefined;
      if (!p || !Array.isArray(p.completed)) return;
      // Merge rather than replace, so nothing done before storage answered is lost. Saved quiz
      // answers win: they came first, and only the first answer counts.
      const now = store.get();
      store.set({
        completed: [...new Set([...p.completed, ...now.completed])],
        quiz: { ...now.quiz, ...(p.quiz ?? {}) },
        lastLesson: now.lastLesson ?? p.lastLesson ?? null,
      });
    })
    .catch(() => undefined);
}

/**
 * Deliberate actions (finishing a lesson, answering) are written at once, so closing the tab
 * straight after cannot lose them; only the "last visited" bookmark waits for the debounce.
 */
function save(next: AcademyProgress, now = true) {
  store.set(next);
  writer.schedule(ACADEMY_STORAGE_KEY, () => JSON.stringify(store.get()));
  if (now) void writer.flush();
}

export const academy = {
  get: store.get,
  /** Reads saved progress once; anything recorded before it answers is kept. */
  load,
  complete(slug: string) {
    const s = store.get();
    save({ ...s, completed: s.completed.includes(slug) ? s.completed : [...s.completed, slug], lastLesson: slug });
  },
  answer(slug: string, correct: boolean) {
    const s = store.get();
    if (slug in s.quiz) return;
    save({ ...s, quiz: { ...s.quiz, [slug]: correct } });
  },
  visit(slug: string) {
    if (store.get().lastLesson !== slug) save({ ...store.get(), lastLesson: slug }, false);
  },
  reset() {
    save(EMPTY);
  },
};

export function useAcademyProgress(): AcademyProgress {
  useEffect(() => {
    void load();
  }, []);
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

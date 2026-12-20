import AsyncStorage from '@react-native-async-storage/async-storage';
import { ACADEMY_STORAGE_KEY, academy } from '../academy';

describe('academy progress', () => {
  it('merges saved progress with work done before it loaded; the saved first answer wins', async () => {
    await AsyncStorage.setItem(ACADEMY_STORAGE_KEY, JSON.stringify({ completed: ['what-is-a-perp'], quiz: { 'what-is-a-perp': true, liquidation: true }, lastLesson: 'what-is-a-perp' }));
    academy.visit('liquidation');
    academy.answer('liquidation', false);
    academy.answer('margin-and-leverage', true);
    await academy.load();
    const p = academy.get();
    expect(p.completed).toEqual(['what-is-a-perp']);
    expect(p.quiz).toEqual({ 'what-is-a-perp': true, liquidation: true, 'margin-and-leverage': true });
    expect(p.lastLesson).toBe('liquidation');
  });

  it('counts only the first answer to a question', () => {
    academy.answer('funding-as-signal', false);
    academy.answer('funding-as-signal', true);
    expect(academy.get().quiz['funding-as-signal']).toBe(false);
  });

  it('records a completion once and remembers it as the last lesson', () => {
    academy.complete('sizing-and-stops');
    academy.complete('sizing-and-stops');
    expect(academy.get().completed.filter((s) => s === 'sizing-and-stops')).toHaveLength(1);
    expect(academy.get().lastLesson).toBe('sizing-and-stops');
  });

  it('resets to an empty course', () => {
    academy.reset();
    expect(academy.get()).toEqual({ completed: [], quiz: {}, lastLesson: null });
  });
});

describe('academy persistence', () => {
  it('writes a finished lesson straight away, without waiting for the debounce', async () => {
    academy.complete('why-funding');
    await Promise.resolve();
    await new Promise((r) => setImmediate(r));
    const saved = JSON.parse((await AsyncStorage.getItem(ACADEMY_STORAGE_KEY)) ?? '{}');
    expect(saved.completed).toContain('why-funding');
  });
});

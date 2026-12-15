import { peekQuery, runQuery } from '../query';

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('runQuery', () => {
  it('shares one in-flight request per key', async () => {
    const fetcher = jest.fn(async () => 42);
    runQuery('q:dedupe', fetcher);
    runQuery('q:dedupe', fetcher);
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(peekQuery<number>('q:dedupe')).toBe(42);
  });

  it('keeps the last good value when a refresh fails', async () => {
    runQuery('q:swr', async () => 'first');
    await flush();
    runQuery('q:swr', async () => {
      throw new Error('boom');
    });
    await flush();
    expect(peekQuery('q:swr')).toBe('first');
  });

  it('refetches once the previous request settles', async () => {
    const fetcher = jest.fn(async () => 1);
    runQuery('q:again', fetcher);
    await flush();
    runQuery('q:again', fetcher);
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});

import { ParsedBatch, parseFillBatch } from '../../domain/fills';
import { DOMExceptionLike, WeightLimiter, fillsRequestWeight, globalLimiter } from './rateLimiter';

export const INFO_URL = 'https://api.hyperliquid.xyz/info';
/** userFills and userFillsByTime both return at most this many entries per response. */
export const FILLS_PAGE_LIMIT = 2000;
const REQUEST_TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly kind: 'http' | 'rate-limited' | 'timeout' | 'network' | 'malformed',
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function isAbortError(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { name?: string }).name === 'AbortError';
}

export function describeError(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error) return e.message;
  return 'Unknown error';
}

export interface FillsResponse extends ParsedBatch {
  /** performance.now() marks: request sent, response body received (JSON.parse done), fills validated. */
  requestStartedAt: number;
  responseReceivedAt: number;
  responseParsedAt: number;
}

export interface InfoApi {
  userFills(user: string, signal: AbortSignal): Promise<FillsResponse>;
  userFillsByTime(user: string, startTime: number, endTime: number | undefined, signal: AbortSignal): Promise<FillsResponse>;
}

const perfNow = (): number => (globalThis.performance?.now ? globalThis.performance.now() : Date.now());

/** Fetch-based client for the public info endpoint with timeouts, abort and rate limiting. */
export class InfoClient implements InfoApi {
  constructor(
    private readonly limiter: WeightLimiter = globalLimiter,
    private readonly fetchImpl: typeof fetch = (...args) => fetch(...args),
  ) {}

  userFills(user: string, signal: AbortSignal): Promise<FillsResponse> {
    return this.postFills({ type: 'userFills', user, aggregateByTime: false }, signal);
  }

  userFillsByTime(user: string, startTime: number, endTime: number | undefined, signal: AbortSignal): Promise<FillsResponse> {
    const body: Record<string, unknown> = { type: 'userFillsByTime', user, startTime: Math.max(0, Math.floor(startTime)), aggregateByTime: false };
    if (endTime !== undefined) body.endTime = Math.floor(endTime);
    return this.postFills(body, signal);
  }

  private async postFills(body: Record<string, unknown>, outer: AbortSignal): Promise<FillsResponse> {
    await this.limiter.acquire(20, outer);
    const controller = new AbortController();
    const onOuterAbort = () => controller.abort();
    outer.addEventListener('abort', onOuterAbort, { once: true });
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, REQUEST_TIMEOUT_MS);
    const requestStartedAt = perfNow();
    try {
      let res: Response;
      try {
        res = await this.fetchImpl(INFO_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
      } catch {
        if (outer.aborted) throw new DOMExceptionLike('Aborted', 'AbortError');
        if (timedOut) throw new ApiError('Hyperliquid did not respond within 15s.', 'timeout');
        throw new ApiError('Network request failed. Check your connection.', 'network');
      }
      if (res.status === 429) {
        const wait = this.limiter.penalize();
        throw new ApiError(`Rate limited by Hyperliquid; pausing requests for ${Math.round(wait / 1000)}s.`, 'rate-limited', 429);
      }
      if (!res.ok) throw new ApiError(`Hyperliquid returned HTTP ${res.status}.`, 'http', res.status);
      let json: unknown;
      try {
        json = await res.json();
      } catch {
        if (outer.aborted) throw new DOMExceptionLike('Aborted', 'AbortError');
        throw new ApiError('Hyperliquid returned a response that is not valid JSON.', 'malformed');
      }
      const responseReceivedAt = perfNow();
      const parsed = parseFillBatch(json);
      if (!parsed) throw new ApiError('Hyperliquid returned an unexpected response shape.', 'malformed');
      // We reserved the base weight up-front; charge the per-item part now that we know it.
      this.limiter.record(fillsRequestWeight(parsed.rawCount) - 20);
      this.limiter.succeeded();
      return { ...parsed, requestStartedAt, responseReceivedAt, responseParsedAt: perfNow() };
    } finally {
      clearTimeout(timer);
      outer.removeEventListener('abort', onOuterAbort);
    }
  }
}

import { parseFillBatch } from '../domain/fills';
import type { FillsResponse, InfoApi } from '../data/remote/hyperliquidApi';

export interface ApiCall {
  type: 'userFills' | 'userFillsByTime';
  user: string;
  startTime?: number;
  endTime?: number;
  resolve(raw: unknown[]): void;
  reject(e: unknown): void;
  signal: AbortSignal;
}

export function toResponse(raw: unknown[]): FillsResponse {
  return { ...parseFillBatch(raw)!, requestStartedAt: 0, responseReceivedAt: 0, responseParsedAt: 0 };
}

/** Records calls; each returns a promise the test settles explicitly (models late responses). */
export class FakeApi implements InfoApi {
  calls: ApiCall[] = [];

  private push(c: Omit<ApiCall, 'resolve' | 'reject'>): Promise<FillsResponse> {
    return new Promise((resolve, reject) => {
      const call: ApiCall = { ...c, resolve: (raw) => resolve(toResponse(raw)), reject };
      c.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })), { once: true });
      this.calls.push(call);
    });
  }

  userFills(user: string, signal: AbortSignal) {
    return this.push({ type: 'userFills', user, signal });
  }

  userFillsByTime(user: string, startTime: number, endTime: number | undefined, signal: AbortSignal) {
    return this.push({ type: 'userFillsByTime', user, startTime, endTime, signal });
  }

  last(): ApiCall {
    const c = this.calls[this.calls.length - 1];
    if (!c) throw new Error('no API call made');
    return c;
  }
}

export const flush = () => new Promise<void>((r) => setImmediate(r));

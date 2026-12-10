import type { FlowBar, FlowView } from '@wallet-monitor/core/viewmodels/presenters';

/** The app's mark: the same buy/sell flow strip the watchlist draws for each wallet. */
export const BRAND_MARK: FlowView = {
  bars: [0.35, 0.55, 0.3, 0.8, 0.5, 0.25, 0.95, 0.45, 0.7, 0.3, 0.6, 1, 0.4, 0.75].map((level, i): FlowBar => ({
    key: String(i),
    side: [0, 1, 3, 4, 6, 8, 11, 13].includes(i) ? 'B' : 'A',
    level,
  })),
  buys: 8,
  sells: 6,
  accessibilityLabel: '',
};

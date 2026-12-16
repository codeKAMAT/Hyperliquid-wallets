import { WALLETS } from '@wallet-monitor/core/domain/config';
import { fmtPrice, fmtUsd } from '@wallet-monitor/core/saas/format';
import { displaySymbol } from '@wallet-monitor/core/trade/assets';
import { usePaperEngine } from '@wallet-monitor/core/trade/engine';
import type { TickEvent } from '@wallet-monitor/core/trade/paper';
import { useCallback } from 'react';
import { useToast } from '../../ds/Overlay';

const LEADER = WALLETS[0] ? { address: WALLETS[0].address, label: WALLETS[0].label } : undefined;

/**
 * Keeps the paper account's clock running on every signed-in page and announces what it did:
 * a resting limit filled, a take-profit or stop hit, a liquidation. Renders nothing.
 */
export function PaperEngineHost(): null {
  const toast = useToast();
  const onEvents = useCallback(
    (events: readonly TickEvent[]) => {
      for (const e of events) {
        const sym = displaySymbol(e.coin);
        if (e.kind === 'filled') toast.show({ title: `Limit ${e.side === 'long' ? 'buy' : 'sell'} ${sym} filled`, body: `At ${fmtPrice(e.px)}` });
        else if (e.kind === 'take-profit') toast.show({ title: `Take profit hit on ${sym}`, body: `Closed at ${fmtPrice(e.px)}: ${fmtUsd(e.pnl, { sign: true })}` });
        else if (e.kind === 'stop-loss') toast.show({ title: `Stop loss hit on ${sym}`, body: `Closed at ${fmtPrice(e.px)}: ${fmtUsd(e.pnl, { sign: true })}`, tone: 'idle' });
        else toast.show({ title: `${sym} ${e.side} liquidated`, body: `At ${fmtPrice(e.px)}: ${fmtUsd(e.pnl, { sign: true })}. A stop loss closes earlier.`, tone: 'bad' });
      }
    },
    [toast],
  );
  usePaperEngine(onEvents, LEADER);
  return null;
}

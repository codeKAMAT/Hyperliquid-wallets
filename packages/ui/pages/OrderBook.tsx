import { fmtCompact, fmtPct, fmtPrice } from '@wallet-monitor/core/saas/format';
import type { L2Book, L2Level } from '@wallet-monitor/core/saas/info';
import { displaySymbol } from '@wallet-monitor/core/trade/assets';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Badge } from '../ds/Badge';
import { EmptyState, SkeletonRows } from '../ds/Feedback';
import { Card } from '../ds/Surface';
import { wakeTag } from '../motion';
import { space } from '../theme';
import { useTheme } from '../ThemeProvider';

type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };

/**
 * Live L2 depth: asks above the spread, bids below, with cumulative-depth bars. With
 * `onPickPrice`, each level is a button that hands its price to the order ticket (the shortest
 * path from "that level" to "a limit there").
 */
export function OrderBookCard({
  coin,
  book,
  error,
  onRetry,
  depth = 7,
  onPickPrice,
  title = 'Order book depth (L2)',
}: {
  coin: string;
  book: L2Book | undefined;
  error: string | null;
  onRetry: () => void;
  depth?: number;
  onPickPrice?: (px: number) => void;
  title?: string;
}) {
  const t = useTheme();
  const symbol = displaySymbol(coin);
  const asks = (book?.asks ?? []).slice(0, depth).reverse();
  const bids = (book?.bids ?? []).slice(0, depth);
  const maxDepth = Math.max(asks[0]?.totalNotional ?? 0, bids.at(-1)?.totalNotional ?? 0, 1);

  const row = (l: L2Level, side: 'ask' | 'bid') => {
    const content = (hovered?: boolean) => (
      <>
        <View
          {...wakeTag('bar-fill')}
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            bottom: 0,
            width: `${Math.min(100, (l.totalNotional / maxDepth) * 100)}%`,
            backgroundColor: side === 'ask' ? t.palette.downTint : t.palette.upTint,
          }}
        />
        {hovered ? <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: t.palette.line }} /> : null}
        <Text style={[t.type.figureMeta, { flex: 1, color: side === 'ask' ? t.palette.downText : t.palette.upText }]}>{fmtPrice(l.px)}</Text>
        <Text style={[t.type.figureMeta, { flex: 1, textAlign: 'right', color: t.palette.fg }]}>{l.sz.toLocaleString('en-US', { maximumFractionDigits: 4 })}</Text>
        <Text style={[t.type.figureMeta, { flex: 1, textAlign: 'right' }]}>${fmtCompact(l.totalNotional)}</Text>
      </>
    );
    const style = { position: 'relative' as const, flexDirection: 'row' as const, alignItems: 'center' as const, paddingHorizontal: space.xl, paddingVertical: 5 };
    if (!onPickPrice) {
      return (
        <View key={`${side}${l.px}`} style={style}>
          {content()}
        </View>
      );
    }
    return (
      <Pressable
        key={`${side}${l.px}`}
        onPress={() => onPickPrice(l.px)}
        accessibilityRole="button"
        accessibilityLabel={`${side === 'ask' ? 'Ask' : 'Bid'} ${fmtPrice(l.px)}, ${l.sz} ${symbol}. Use as limit price`}
        style={({ focused }: PressState) => [style, focused && { outlineStyle: 'solid', outlineWidth: 2, outlineColor: t.palette.brand } as object]}
      >
        {({ hovered }: PressState) => content(hovered)}
      </Pressable>
    );
  };

  return (
    <Card
      title={title}
      subtitle={book ? `Mid ${fmtPrice(book.mid)} · spread ${fmtPrice(book.spread)} (${fmtPct(book.spreadPct, { dp: 3 })})` : `Live ${symbol} bids & asks (refreshes every 4s)`}
      action={<Badge label="Live · 4s" tone="brand" dot />}
      padded={false}
    >
      {error && !book ? (
        <EmptyState compact icon="warning" title="Couldn’t load order book" body={error} action={{ label: 'Retry', onPress: onRetry }} />
      ) : !book ? (
        <View style={{ padding: 20 }}>
          <SkeletonRows rows={8} height={24} />
        </View>
      ) : (
        <View style={{ paddingBottom: space.sm }}>
          <View style={{ flexDirection: 'row', paddingHorizontal: space.xl, paddingVertical: 8, backgroundColor: t.palette.board }}>
            <Text style={[t.type.section, { flex: 1 }]}>Price</Text>
            <Text style={[t.type.section, { flex: 1, textAlign: 'right' }]}>Size ({symbol})</Text>
            <Text style={[t.type.section, { flex: 1, textAlign: 'right' }]}>Cum. USD</Text>
          </View>
          {asks.map((l) => row(l, 'ask'))}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.xl, paddingVertical: 7, backgroundColor: t.palette.board, borderTopWidth: 1, borderBottomWidth: 1, borderColor: t.palette.line }}>
            <Text style={t.type.small}>Spread</Text>
            <Text style={[t.type.figureMeta, { color: t.palette.fg }]}>
              {fmtPrice(book.spread)} · {fmtPct(book.spreadPct, { dp: 3 })}
            </Text>
          </View>
          {bids.map((l) => row(l, 'bid'))}
        </View>
      )}
    </Card>
  );
}

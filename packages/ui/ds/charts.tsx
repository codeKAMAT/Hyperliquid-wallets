import React, { useCallback, useId, useMemo, useState } from 'react';
import { type LayoutChangeEvent, Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { fmtCompact, fmtDay, fmtHour, fmtPct, fmtUsd } from '@wallet-monitor/core/saas/format';
import { niceTicks } from '@wallet-monitor/core/saas/scale';
import { easing, wakeTag } from '../motion';
import { useTheme } from '../ThemeProvider';
import { font, space } from '../theme';

/**
 * Charts drawn with react-native-svg, so they render the same on web, iOS and Android. Each
 * chart sizes itself to its container, uses the theme's buy/sell and series colours, offers a
 * hover/drag readout and subtle compositor reveal, and carries a text summary for screen readers.
 */

export interface Point {
  readonly t: number;
  readonly v: number;
}

export function useLayoutWidth(initial = 0): [number, (e: LayoutChangeEvent) => void] {
  const [w, setW] = useState(initial);
  const onLayout = useCallback((e: LayoutChangeEvent) => setW(Math.round(e.nativeEvent.layout.width)), []);
  return [w, onLayout];
}

/**
 * Height for a chart that should take whatever room its card is given. In a row of cards (Grid,
 * Split) the tallest neighbour sets the row's height; the chart grows into it instead of leaving
 * a gap under its axis, and never drops below `min`. Spread `box` on the View that wraps the
 * chart, and pass `height` to the chart. The box has no basis of its own, so the chart's height
 * never feeds back into the row's.
 */
export function useFillHeight(min: number): { height: number; box: { style: ViewStyle; onLayout: (e: LayoutChangeEvent) => void } } {
  const [height, setHeight] = useState(min);
  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const next = Math.max(min, Math.floor(e.nativeEvent.layout.height));
      setHeight((prev) => (Math.abs(prev - next) > 1 ? next : prev));
    },
    [min],
  );
  return { height, box: { style: { flexGrow: 1, flexBasis: 0, minHeight: min, justifyContent: 'center' }, onLayout } };
}

function extent(values: readonly number[]): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (!Number.isFinite(lo)) return [0, 1];
  if (lo === hi) return [lo - 1, hi + 1];
  return [lo, hi];
}

function linePath(xs: readonly number[], ys: readonly number[]): string {
  return xs.map((x, i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${ys[i].toFixed(1)}`).join(' ');
}

/** Tiny trend line for tables and KPI tiles. Colour follows the net direction. */
export function Sparkline({
  values,
  width = 96,
  height = 28,
  color,
  fill = true,
  dot = true,
}: {
  values: readonly number[];
  width?: number;
  height?: number;
  color?: string;
  fill?: boolean;
  dot?: boolean;
}) {
  const t = useTheme();
  const id = useId().replace(/:/g, '');
  if (values.length < 2) return <View style={{ width, height }} />;
  const [lo, hi] = extent(values);
  const padR = dot ? 4 : 0;
  const plotW = Math.max(4, width - padR);
  const xs = values.map((_, i) => (i / (values.length - 1)) * plotW);
  const ys = values.map((v) => height - 3 - ((v - lo) / (hi - lo)) * (height - 6));
  const c = color ?? (values[values.length - 1] >= values[0] ? t.palette.up : t.palette.down);
  const d = linePath(xs, ys);
  const lx = xs[xs.length - 1];
  const ly = ys[ys.length - 1];
  return (
    <View aria-hidden {...wakeTag('chart-sweep')} style={{ width, height }}>
      <Svg width={width} height={height}>
        {fill ? (
          <>
            <Defs>
              <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={c} stopOpacity={0.28} />
                <Stop offset="1" stopColor={c} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={`${d} L${lx.toFixed(1)} ${height} L0 ${height} Z`} fill={`url(#${id})`} />
          </>
        ) : null}
        <Path d={d} stroke={c} strokeWidth={1.6} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        {dot ? <Circle cx={lx} cy={ly} r={2.4} fill={c} /> : null}
      </Svg>
    </View>
  );
}

type PointerLike = { nativeEvent: { locationX?: number; locationY?: number; offsetX?: number; offsetY?: number } };

/** Hover (web) and touch-drag (native) position along the x axis. */
function useScrub(width: number, count: number) {
  const [idx, setIdx] = useState<number | null>(null);
  const toIdx = useCallback(
    (x: number) => {
      if (count < 1 || width <= 0) return null;
      return Math.max(0, Math.min(count - 1, Math.round((x / width) * (count - 1))));
    },
    [count, width],
  );
  const xOf = (e: PointerLike) => e.nativeEvent.offsetX ?? e.nativeEvent.locationX ?? 0;
  const handlers =
    Platform.OS === 'web'
      ? {
          onPointerMove: (e: PointerLike) => setIdx(toIdx(xOf(e))),
          onPointerLeave: () => setIdx(null),
        }
      : {
          onStartShouldSetResponder: () => true,
          onMoveShouldSetResponder: () => true,
          onResponderGrant: (e: PointerLike) => setIdx(toIdx(xOf(e))),
          onResponderMove: (e: PointerLike) => setIdx(toIdx(xOf(e))),
          onResponderRelease: () => setIdx(null),
          onResponderTerminate: () => setIdx(null),
        };
  return { idx, handlers };
}

/**
 * Area/line chart for equity and cumulative PnL. Signed mode colours the area above zero green
 * and below red, with a zero baseline. Y labels sit on the right, out of the data's way.
 */
export function AreaChart({
  data,
  height = 220,
  signed,
  color,
  format = (v) => fmtUsd(v, { compact: true }),
  timeFormat = 'day',
  label,
}: {
  data: readonly Point[];
  height?: number;
  signed?: boolean;
  color?: string;
  format?: (v: number) => string;
  timeFormat?: 'day' | 'hour';
  label: string;
}) {
  const t = useTheme();
  const id = useId().replace(/:/g, '');
  const [width, onLayout] = useLayoutWidth();
  const axisW = 56;
  const plotW = Math.max(0, width - axisW);
  const padT = 10;
  const padB = 24;
  const plotH = height - padT - padB;
  const { idx, handlers } = useScrub(plotW, data.length);

  const geo = useMemo(() => {
    if (data.length < 2 || plotW <= 0) return null;
    const vals = data.map((d) => d.v);
    let [lo, hi] = extent(vals);
    if (signed) {
      lo = Math.min(lo, 0);
      hi = Math.max(hi, 0);
    }
    const pad = (hi - lo) * 0.08;
    lo -= pad;
    hi += pad;
    const t0 = data[0].t;
    const t1 = data[data.length - 1].t;
    const x = (tt: number) => ((tt - t0) / Math.max(1, t1 - t0)) * plotW;
    const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * plotH;
    const xs = data.map((d) => x(d.t));
    const ys = data.map((d) => y(d.v));
    const ticks = niceTicks(lo, hi, 4);
    return { xs, ys, y, ticks, zeroY: y(0), d: linePath(xs, ys) };
  }, [data, plotW, plotH, signed]);

  const last = data[data.length - 1];
  const first = data[0];
  const up = last && first ? last.v >= (signed ? 0 : first.v) : true;
  const stroke = color ?? (signed ? (up ? t.palette.up : t.palette.down) : t.palette.brand);
  const fmtT = (ms: number) => (timeFormat === 'hour' ? fmtHour(ms) : fmtDay(ms));
  const summary = last && first ? `${label}: from ${format(first.v)} to ${format(last.v)} between ${fmtDay(first.t)} and ${fmtDay(last.t)}.` : `${label}: no data.`;
  const hover = idx !== null && geo ? { x: geo.xs[idx], y: geo.ys[idx], p: data[idx] } : null;
  const tipX = geo ? geo.xs[geo.xs.length - 1] : 0;
  const tipY = geo ? geo.ys[geo.ys.length - 1] : 0;
  const floatShadow = t.scheme === 'dark' ? '0 10px 24px rgba(0, 0, 0, 0.55)' : '0 8px 20px rgba(42, 29, 23, 0.12)';

  return (
    <View onLayout={onLayout} style={{ height }} accessible accessibilityRole="image" accessibilityLabel={summary}>
      {geo ? (
        <>
          <Svg width={width} height={height}>
            {geo.ticks.map((v, i) => (
              <G key={i}>
                <Line x1={0} x2={plotW} y1={geo.y(v)} y2={geo.y(v)} stroke={t.palette.line} strokeWidth={1} />
              </G>
            ))}
            {signed ? <Line x1={0} x2={plotW} y1={geo.zeroY} y2={geo.zeroY} stroke={t.palette.faint} strokeWidth={1} strokeDasharray="3 4" /> : null}
          </Svg>
          <View pointerEvents="none" {...wakeTag('chart-sweep')} style={StyleSheet.absoluteFill}>
            <View {...wakeTag('svg-flow')} style={StyleSheet.absoluteFill}>
              <Svg width={width} height={height}>
                <Defs>
                  <LinearGradient id={`${id}a`} x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={stroke} stopOpacity={0.3} />
                    <Stop offset="1" stopColor={stroke} stopOpacity={0.01} />
                  </LinearGradient>
                </Defs>
                <Path d={`${geo.d} L${tipX} ${signed ? geo.zeroY : padT + plotH} L0 ${signed ? geo.zeroY : padT + plotH} Z`} fill={`url(#${id}a)`} />
                <Path d={geo.d} stroke={stroke} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
                {!hover ? (
                  <G>
                    <Circle id={`${id}-pulse`} cx={tipX} cy={tipY} r={4} fill={stroke} opacity={0.45} />
                    <Circle cx={tipX} cy={tipY} r={3.5} fill={t.palette.surface} stroke={stroke} strokeWidth={2} />
                  </G>
                ) : null}
              </Svg>
            </View>
          </View>
          {hover ? (
            <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
              <Line x1={hover.x} x2={hover.x} y1={padT} y2={padT + plotH} stroke={t.palette.faint} strokeWidth={1} strokeDasharray="2 3" />
              <Circle cx={hover.x} cy={hover.y} r={8} fill={stroke} opacity={0.18} />
              <Circle cx={hover.x} cy={hover.y} r={4.5} fill={t.palette.surface} stroke={stroke} strokeWidth={2} />
            </Svg>
          ) : null}
          {geo.ticks.map((v, i) => (
            <Text key={i} style={{ position: 'absolute', right: 0, top: geo.y(v) - 8, width: axisW - 6, textAlign: 'right', fontFamily: font.mono, fontSize: 10.5, color: t.palette.muted }} numberOfLines={1}>
              {format(v)}
            </Text>
          ))}
          <View style={{ position: 'absolute', left: 0, right: axisW, bottom: 2, flexDirection: 'row', justifyContent: 'space-between' }} pointerEvents="none">
            {[0, 0.5, 1].map((f) => {
              const tt = data[0].t + (data[data.length - 1].t - data[0].t) * f;
              return (
                <Text key={f} style={{ fontFamily: font.mono, fontSize: 10.5, color: t.palette.muted }}>
                  {fmtT(tt)}
                </Text>
              );
            })}
          </View>
          <View style={{ position: 'absolute', left: 0, top: 0, width: plotW, height: padT + plotH }} {...(handlers as object)} />
          {hover ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 4,
                left: Math.min(Math.max(0, hover.x - 70), plotW - 140),
                width: 140,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 8,
                backgroundColor: t.palette.raised,
                borderWidth: 1,
                borderColor: t.palette.border,
                ...(Platform.OS === 'web' ? ({ boxShadow: floatShadow } as unknown as ViewStyle) : null),
              }}
            >
              <Text style={{ fontFamily: font.mono, fontSize: 13, color: t.palette.fg, fontWeight: '500' }}>{format(hover.p.v)}</Text>
              <Text style={{ fontFamily: font.mono, fontSize: 10.5, color: t.palette.muted }}>
                {fmtDay(hover.p.t)} {fmtHour(hover.p.t)}
              </Text>
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

/** Signed bars (daily PnL, net flow) around a zero line with smooth baseline rise and scrub readout. */
export function BarChart({ data, height = 160, format = (v) => fmtUsd(v, { compact: true }), label }: { data: readonly Point[]; height?: number; format?: (v: number) => string; label: string }) {
  const t = useTheme();
  const [width, onLayout] = useLayoutWidth();
  const { idx, handlers } = useScrub(width, data.length);
  const padT = 8;
  const padB = 20;
  const plotH = height - padT - padB;
  const vals = data.map((d) => d.v);
  const lo = Math.min(0, ...vals);
  const hi = Math.max(0, ...vals);
  const span = hi - lo || 1;
  const y = (v: number) => padT + (1 - (v - lo) / span) * plotH;
  const slot = data.length ? width / data.length : 0;
  const bw = Math.max(2, Math.min(24, slot * 0.7));
  const total = vals.reduce((s, v) => s + v, 0);
  const hover = idx !== null ? data[idx] : null;
  return (
    <View onLayout={onLayout} style={{ height }} accessible accessibilityRole="image" accessibilityLabel={`${label}: ${data.length} bars, total ${format(total)}.`}>
      {width > 0 && data.length > 0 ? (
        <>
          <Svg width={width} height={height}>
            <Line x1={0} x2={width} y1={y(0)} y2={y(0)} stroke={t.palette.border} strokeWidth={1} />
          </Svg>
          <View pointerEvents="none" {...wakeTag('chart-sweep')} style={StyleSheet.absoluteFill}>
            <Svg width={width} height={height}>
              {data.map((d, i) => {
                const top = Math.min(y(d.v), y(0));
                const h = Math.max(1, Math.abs(y(d.v) - y(0)));
                const active = idx === i;
                return (
                  <Rect
                    key={d.t}
                    x={i * slot + (slot - bw) / 2}
                    y={top}
                    width={bw}
                    height={h}
                    rx={Math.min(3, bw / 3)}
                    fill={d.v >= 0 ? t.palette.up : t.palette.down}
                    opacity={idx === null || active ? 1 : 0.35}
                  />
                );
              })}
            </Svg>
          </View>
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-between' }} pointerEvents="none">
            <Text style={{ fontFamily: font.mono, fontSize: 10.5, color: t.palette.muted }}>{fmtDay(data[0].t)}</Text>
            <Text style={{ fontFamily: font.mono, fontSize: 10.5, color: t.palette.muted }}>{fmtDay(data[data.length - 1].t)}</Text>
          </View>
          <View style={{ position: 'absolute', left: 0, top: 0, right: 0, height: padT + plotH }} {...(handlers as object)} />
          {hover ? (
            <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: t.palette.raised, borderWidth: 1, borderColor: t.palette.border }}>
              <Text style={{ fontFamily: font.mono, fontSize: 12, color: hover.v >= 0 ? t.palette.upText : t.palette.downText }}>
                {fmtDay(hover.t)} · {format(hover.v)}
              </Text>
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

export interface Slice {
  readonly label: string;
  readonly value: number;
  readonly color: string;
}

/**
 * Interactive composition ring (exposure by market / portfolio allocation). Hovering the ring
 * or a legend row highlights that slice and swaps the center readout live.
 */
export function Donut({ slices, size = 160, thickness = 18, center, centerLabel, legend = true }: { slices: readonly Slice[]; size?: number; thickness?: number; center?: string; centerLabel?: string; legend?: boolean }) {
  const t = useTheme();
  const [active, setActive] = useState<number | null>(null);
  const total = slices.reduce((s, x) => s + Math.max(0, x.value), 0) || 1;
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const arcs = slices.reduce<{ s: Slice; len: number; off: number; startFrac: number; endFrac: number }[]>((acc, s) => {
    const prev = acc[acc.length - 1];
    const frac = Math.max(0, s.value) / total;
    const prevFrac = prev ? prev.endFrac : 0;
    acc.push({ s, len: frac * c, off: prev ? prev.off + prev.len : 0, startFrac: prevFrac, endFrac: prevFrac + frac });
    return acc;
  }, []);
  const summary = slices.map((s) => `${s.label} ${Math.round((s.value / total) * 100)}%`).join(', ');
  const hitAt = (e: PointerLike) => {
    const x = (e.nativeEvent.offsetX ?? e.nativeEvent.locationX ?? 0) - size / 2;
    const y = (e.nativeEvent.offsetY ?? e.nativeEvent.locationY ?? 0) - size / 2;
    const dist = Math.hypot(x, y);
    if (dist < r - thickness || dist > r + thickness) {
      setActive(null);
      return;
    }
    // Arcs start at 12 o'clock (-90deg) and go clockwise.
    const deg = (Math.atan2(y, x) * 180) / Math.PI + 90;
    const frac = ((deg % 360) + 360) % 360 / 360;
    const idx = arcs.findIndex((a) => frac >= a.startFrac && frac <= a.endFrac);
    setActive(idx >= 0 ? idx : null);
  };
  const webRing = Platform.OS === 'web' ? { onPointerMove: hitAt, onPointerLeave: () => setActive(null) } : {};
  const focusedSlice = active !== null ? slices[active] : null;
  const shownCenter = focusedSlice ? fmtPct(focusedSlice.value / total, { dp: 0 }) : center;
  const shownLabel = focusedSlice ? focusedSlice.label : centerLabel;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xl, flexWrap: 'wrap' }} accessible accessibilityRole="image" accessibilityLabel={summary}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={t.palette.board} strokeWidth={thickness} fill="none" />
          <G transform={`rotate(-90 ${size / 2} ${size / 2})`}>
            {arcs.map(({ s, len, off }, i) => {
              const isAct = active === i;
              return (
                <Circle
                  key={s.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  stroke={s.color}
                  strokeWidth={isAct ? thickness + 3 : thickness}
                  opacity={active === null || isAct ? 1 : 0.32}
                  fill="none"
                  strokeDasharray={`${Math.max(0, len - 2)} ${c}`}
                  strokeDashoffset={-off}
                />
              );
            })}
          </G>
        </Svg>
        <View style={StyleSheet.absoluteFill} {...(webRing as object)} />
        {shownCenter ? (
          <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }} pointerEvents="none">
            <Text style={{ fontFamily: font.mono, fontSize: 17, color: focusedSlice ? focusedSlice.color : t.palette.fg, fontWeight: '500' }}>{shownCenter}</Text>
            {shownLabel ? <Text style={t.type.small}>{shownLabel}</Text> : null}
          </View>
        ) : null}
      </View>
      {legend ? (
        <View style={{ gap: 4, flex: 1, minWidth: 140 }}>
          {slices.map((s, i) => {
            const isAct = active === i;
            return (
              <Pressable
                key={s.label}
                onHoverIn={() => setActive(i)}
                onHoverOut={() => setActive((cur) => (cur === i ? null : cur))}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  paddingHorizontal: 6,
                  paddingVertical: 3,
                  marginHorizontal: -6,
                  borderRadius: 6,
                  backgroundColor: isAct ? t.palette.board : 'transparent',
                  opacity: active === null || isAct ? 1 : 0.55,
                  ...(Platform.OS === 'web' ? ({ transitionProperty: 'background-color, opacity', transitionDuration: '150ms', transitionTimingFunction: easing.standard } as unknown as ViewStyle) : null),
                }}
              >
                <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: s.color }} />
                <Text style={[t.type.label, { flex: 1, color: isAct ? t.palette.fg : t.palette.fg2 }]} numberOfLines={1}>
                  {s.label}
                </Text>
                <Text style={t.type.figureMeta}>{Math.round((s.value / total) * 100)}%</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

export interface CandleDatum {
  readonly t: number;
  readonly o: number;
  readonly h: number;
  readonly l: number;
  readonly c: number;
  readonly v: number;
}

/** Black or white, whichever reads better on a solid `hex` fill (WCAG relative luminance). */
function inkOn(hex: string): string {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (lum + 0.05) / 0.05 > 1.05 / (lum + 0.05) ? '#000000' : '#ffffff';
}

/**
 * Lay level labels out left to right when they share a band (two levels pinned to the same edge,
 * or a stop just above liquidation), wrapping onto a neighbouring row before reaching the Y axis.
 */
function placeLabels<T extends { ly: number; text: string }>(items: readonly T[], plotW: number, minY: number, maxY: number): (T & { x: number; ly: number })[] {
  const sorted = [...items].sort((a, b) => a.ly - b.ly);
  const out: (T & { x: number; ly: number })[] = [];
  const step = 19;
  const maxX = Math.max(0, plotW - 12);
  for (const it of sorted) {
    const estW = it.text.length * 6.5 + 12;
    const goUp = it.ly > (minY + maxY) / 2;
    let ly = it.ly;
    let x = 0;
    for (let attempt = 0; attempt < 6; attempt++) {
      const band = out.filter((o) => Math.abs(o.ly - ly) < step - 1);
      const nextX = band.reduce((max, o) => Math.max(max, o.x + o.text.length * 6.5 + 16), 0);
      if (nextX === 0 || nextX + estW <= maxX) {
        x = nextX;
        break;
      }
      const shifted = goUp ? ly - step : ly + step;
      if (shifted < minY || shifted > maxY) {
        x = 0;
        break;
      }
      ly = shifted;
    }
    out.push({ ...it, x, ly });
  }
  return out;
}

/** A labelled horizontal level drawn across the candles (entry, liquidation, a resting limit). */
export interface PriceLine {
  readonly price: number;
  readonly label: string;
  readonly color: string;
}

/**
 * OHLC candles with a volume strip and a crosshair readout. `lines` draws price levels across
 * the plot; a level outside the visible range is pinned to the nearer edge with an arrow, so it
 * is never silently dropped and never squashes the candles.
 */
export function CandleChart({
  candles,
  height = 340,
  format = (v) => fmtCompact(v),
  label,
  lines = [],
}: {
  candles: readonly CandleDatum[];
  height?: number;
  format?: (v: number) => string;
  label: string;
  lines?: readonly PriceLine[];
}) {
  const t = useTheme();
  const id = useId().replace(/:/g, '');
  const [width, onLayout] = useLayoutWidth();
  const axisW = 64;
  const plotW = Math.max(0, width - axisW);
  const volH = 56;
  const padT = 8;
  const priceH = height - volH - 28 - padT;
  const { idx, handlers } = useScrub(plotW, candles.length);
  if (candles.length === 0) return <View onLayout={onLayout} style={{ height }} />;
  const lo = Math.min(...candles.map((k) => k.l));
  const hi = Math.max(...candles.map((k) => k.h));
  const pad = (hi - lo) * 0.06 || 1;
  const y = (v: number) => padT + (1 - (v - (lo - pad)) / (hi - lo + 2 * pad)) * priceH;
  const vmax = Math.max(...candles.map((k) => k.v)) || 1;
  const slot = plotW / candles.length;
  const bw = Math.max(1.5, Math.min(12, slot * 0.68));
  const ticks = niceTicks(lo - pad, hi + pad, 5);
  const hover = idx !== null ? candles[idx] : candles[candles.length - 1];
  const first = candles[0];
  const last = candles[candles.length - 1];
  const lastCol = last.c >= first.o ? t.palette.up : t.palette.down;
  return (
    <View
      onLayout={onLayout}
      style={{ minHeight: height }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${label}: ${candles.length} candles. Opened at ${format(first.o)}, now ${format(last.c)}, high ${format(hi)}, low ${format(lo)}.${lines.map((l) => ` ${l.label} at ${format(l.price)}.`).join('')}`}
    >
      {width > 0 ? (
        <>
          <View style={{ flexDirection: 'row', gap: space.md, marginBottom: 4, flexWrap: 'wrap' }} pointerEvents="none">
            {(['o', 'h', 'l', 'c'] as const).map((k) => (
              <Text key={k} style={{ fontFamily: font.mono, fontSize: 11, color: t.palette.muted }}>
                {k.toUpperCase()} <Text style={{ color: hover.c >= hover.o ? t.palette.upText : t.palette.downText }}>{format(hover[k])}</Text>
              </Text>
            ))}
            <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.palette.muted }}>
              {fmtDay(hover.t)} {fmtHour(hover.t)}
            </Text>
          </View>
          <View style={{ position: 'relative' }}>
            <View {...wakeTag('svg-flow')}>
              <Svg width={width} height={height - 20}>
                {ticks.map((v, i) => (
                  <Line key={i} x1={0} x2={plotW} y1={y(v)} y2={y(v)} stroke={t.palette.line} strokeWidth={1} />
                ))}
                {candles.map((k, i) => {
                  const cx = i * slot + slot / 2;
                  const upC = k.c >= k.o;
                  const col = upC ? t.palette.up : t.palette.down;
                  const top = y(Math.max(k.o, k.c));
                  const bh = Math.max(1, Math.abs(y(k.o) - y(k.c)));
                  const vh = (k.v / vmax) * (volH - 6);
                  return (
                    <G key={k.t} opacity={idx === null || idx === i ? 1 : 0.45}>
                      <Line x1={cx} x2={cx} y1={y(k.h)} y2={y(k.l)} stroke={col} strokeWidth={1} />
                      <Rect x={cx - bw / 2} y={top} width={bw} height={bh} fill={col} rx={1} />
                      <Rect x={cx - bw / 2} y={padT + priceH + 8 + (volH - 6 - vh)} width={bw} height={vh} fill={col} opacity={0.35} />
                    </G>
                  );
                })}
                {idx !== null ? <Line x1={idx * slot + slot / 2} x2={idx * slot + slot / 2} y1={padT} y2={padT + priceH + volH} stroke={t.palette.faint} strokeDasharray="3 3" /> : null}
                <Line x1={0} x2={plotW} y1={y(last.c)} y2={y(last.c)} stroke={lastCol} strokeDasharray="2 3" strokeWidth={1} />
                <Circle id={`${id}-pulse`} cx={plotW - 2} cy={y(last.c)} r={3.5} fill={lastCol} opacity={0.45} />
                <Circle cx={plotW - 2} cy={y(last.c)} r={2.5} fill={lastCol} />
                {lines.map((l) => {
                  const ly = Math.min(padT + priceH, Math.max(padT, y(l.price)));
                  return <Line key={`${l.label}${l.price}`} x1={0} x2={plotW} y1={ly} y2={ly} stroke={l.color} strokeDasharray="6 4" strokeWidth={1.25} opacity={0.9} />;
                })}
              </Svg>
            </View>
            {placeLabels(
              lines.map((l) => {
                const raw = y(l.price);
                const arrow = raw < padT ? ' ↑' : raw > padT + priceH ? ' ↓' : '';
                return { l, ly: Math.min(padT + priceH, Math.max(padT, raw)), text: `${l.label} ${format(l.price)}${arrow}` };
              }),
              plotW,
              padT,
              padT + priceH,
            ).map(({ l, ly, x, text }) => {
              return (
                <View key={`t${l.label}${l.price}`} pointerEvents="none" style={{ position: 'absolute', left: 6 + x, top: ly - 9, maxWidth: Math.max(60, plotW - 12 - x), flexDirection: 'row' }}>
                  <Text style={{ fontFamily: font.mono, fontSize: 10.5, lineHeight: 16, paddingHorizontal: 5, borderRadius: 4, overflow: 'hidden', color: inkOn(l.color), backgroundColor: l.color }} numberOfLines={1}>
                    {text}
                  </Text>
                </View>
              );
            })}
            {ticks.map((v, i) => (
              <Text key={i} style={{ position: 'absolute', right: 0, top: y(v) - 8, width: axisW - 6, textAlign: 'right', fontFamily: font.mono, fontSize: 10.5, color: t.palette.muted }} numberOfLines={1}>
                {format(v)}
              </Text>
            ))}
            <View style={{ position: 'absolute', left: 0, top: 0, width: plotW, height: padT + priceH + volH }} {...(handlers as object)} />
          </View>
        </>
      ) : null}
    </View>
  );
}

/**
 * Day-of-week × hour-of-day intensity grid (when a wallet trades). Interactive cell hover
 * reveals the exact weekday, hour and count without cluttering the grid.
 */
export function Heatmap({ grid, label }: { grid: readonly (readonly number[])[]; label: string }) {
  const t = useTheme();
  const [width, onLayout] = useLayoutWidth();
  const [hover, setHover] = useState<{ d: number; h: number } | null>(null);
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const labelW = 34;
  const gap = 3;
  const cell = width > 0 ? Math.max(6, (width - labelW - gap * 23) / 24) : 0;
  const cellH = Math.min(cell, 18);
  let max = 0;
  let best = { d: 0, h: 0 };
  grid.forEach((row, d) =>
    row.forEach((v, h) => {
      if (v > max) {
        max = v;
        best = { d, h };
      }
    }),
  );
  const onPointerMove = (e: PointerLike) => {
    if (cell <= 0) return;
    const x = (e.nativeEvent.offsetX ?? e.nativeEvent.locationX ?? 0) - labelW;
    const y = e.nativeEvent.offsetY ?? e.nativeEvent.locationY ?? 0;
    const h = Math.floor(x / (cell + gap));
    const d = Math.floor(y / (cellH + gap));
    if (d >= 0 && d < grid.length && h >= 0 && h < 24) setHover({ d, h });
    else setHover(null);
  };
  const hoveredVal = hover ? grid[hover.d]?.[hover.h] ?? 0 : null;
  return (
    <View onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={`${label}. Busiest: ${days[best.d]} around ${String(best.h).padStart(2, '0')}:00.`}>
      <View style={{ position: 'relative' }}>
        {cell > 0
          ? grid.map((row, d) => (
              <View key={d} style={{ flexDirection: 'row', alignItems: 'center', gap, marginBottom: gap }}>
                <Text style={{ width: labelW - gap, fontFamily: font.mono, fontSize: 10, color: hover?.d === d ? t.palette.fg : t.palette.muted }}>{days[d]}</Text>
                {row.map((v, h) => {
                  const isAct = hover?.d === d && hover?.h === h;
                  return (
                    <View
                      key={h}
                      style={{
                        width: cell,
                        height: cellH,
                        borderRadius: 3,
                        backgroundColor: v > 0 ? t.palette.brand : t.palette.board,
                        opacity: v > 0 ? 0.18 + 0.82 * (v / (max || 1)) : 1,
                        borderWidth: isAct ? 1.5 : 0,
                        borderColor: t.palette.fg,
                        transform: isAct ? [{ scale: 1.15 }] : undefined,
                      }}
                    />
                  );
                })}
              </View>
            ))
          : null}
        {Platform.OS === 'web' && cell > 0 ? (
          <View
            style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}
            {...({ onPointerMove, onPointerLeave: () => setHover(null) } as object)}
          />
        ) : null}
      </View>
      {cell > 0 ? (
        <View style={{ flexDirection: 'row', marginLeft: labelW, justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
          {['00', '06', '12', '18', '23'].map((h) => (
            <Text key={h} style={{ fontFamily: font.mono, fontSize: 10, color: t.palette.muted }}>
              {h}h
            </Text>
          ))}
        </View>
      ) : null}
      {hover && hoveredVal !== null ? (
        <Text style={[t.type.figureMeta, { marginLeft: labelW, marginTop: 6, color: t.palette.accentText }]}>
          {`${days[hover.d]} · ${String(hover.h).padStart(2, '0')}:00 · ${hoveredVal} fill${hoveredVal === 1 ? '' : 's'}`}
        </Text>
      ) : null}
    </View>
  );
}

export interface LineSeries {
  readonly label: string;
  readonly color: string;
  readonly data: readonly Point[];
}

/** Hover (web) and touch-drag (native) normalized position [0..1] along the x axis. */
function useScrubFraction(width: number) {
  const [frac, setFrac] = useState<number | null>(null);
  const toFrac = useCallback(
    (x: number) => (width <= 0 ? null : Math.max(0, Math.min(1, x / width))),
    [width],
  );
  const xOf = (e: PointerLike) => e.nativeEvent.offsetX ?? e.nativeEvent.locationX ?? 0;
  const handlers =
    Platform.OS === 'web'
      ? {
          onPointerMove: (e: PointerLike) => setFrac(toFrac(xOf(e))),
          onPointerLeave: () => setFrac(null),
        }
      : {
          onStartShouldSetResponder: () => true,
          onMoveShouldSetResponder: () => true,
          onResponderGrant: (e: PointerLike) => setFrac(toFrac(xOf(e))),
          onResponderMove: (e: PointerLike) => setFrac(toFrac(xOf(e))),
          onResponderRelease: () => setFrac(null),
          onResponderTerminate: () => setFrac(null),
        };
  return { frac, handlers };
}

function nearestAt(pts: readonly Point[], targetT: number): Point | null {
  if (pts.length === 0) return null;
  let lo = 0;
  let hi = pts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].t < targetT) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(pts[lo - 1].t - targetT) <= Math.abs(pts[lo].t - targetT)) return pts[lo - 1];
  return pts[lo];
}

/**
 * Several series on one time axis (compare wallets). Values are drawn as given, so callers
 * normalise first (e.g. % change from the window start) when units differ.
 */
export function LinesChart({ series, height = 260, format = (v) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`, label }: { series: readonly LineSeries[]; height?: number; format?: (v: number) => string; label: string }) {
  const t = useTheme();
  const [width, onLayout] = useLayoutWidth();
  const axisW = 56;
  const plotW = Math.max(0, width - axisW);
  const padT = 10;
  const padB = 24;
  const plotH = height - padT - padB;
  const { frac, handlers } = useScrubFraction(plotW);
  const all = series.flatMap((s) => s.data);
  const usable = all.length > 1 && plotW > 0;
  const [lo0, hi0] = extent(all.map((p) => p.v));
  const pad = (hi0 - lo0) * 0.08;
  const lo = lo0 - pad;
  const hi = hi0 + pad;
  const t0 = usable ? Math.min(...all.map((p) => p.t)) : 0;
  const t1 = usable ? Math.max(...all.map((p) => p.t)) : 1;
  const x = (tt: number) => ((tt - t0) / Math.max(1, t1 - t0)) * plotW;
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo || 1)) * plotH;
  const ticks = niceTicks(lo, hi, 4);
  const summary = `${label}: ${series.map((s) => `${s.label} ${s.data.length ? format(s.data[s.data.length - 1].v) : 'no data'}`).join(', ')}.`;
  const hoverT = frac !== null && usable ? t0 + frac * (t1 - t0) : null;
  const hoverX = hoverT !== null ? x(hoverT) : null;
  const hoverPoints = hoverT !== null ? series.map((s) => ({ s, pt: nearestAt(s.data, hoverT) })) : null;
  const floatShadow = t.scheme === 'dark' ? '0 10px 24px rgba(0, 0, 0, 0.55)' : '0 8px 20px rgba(42, 29, 23, 0.12)';

  return (
    <View style={{ gap: space.md }}>
      <View onLayout={onLayout} style={{ height }} accessible accessibilityRole="image" accessibilityLabel={summary}>
        {usable ? (
          <>
            <Svg width={width} height={height}>
              {ticks.map((v, i) => (
                <Line key={i} x1={0} x2={plotW} y1={y(v)} y2={y(v)} stroke={t.palette.line} strokeWidth={1} />
              ))}
              {lo < 0 && hi > 0 ? <Line x1={0} x2={plotW} y1={y(0)} y2={y(0)} stroke={t.palette.faint} strokeDasharray="3 4" /> : null}
            </Svg>
            <View pointerEvents="none" {...wakeTag('chart-sweep')} style={StyleSheet.absoluteFill}>
              <Svg width={width} height={height}>
                {series.map((s) =>
                  s.data.length > 1 ? (
                    <Path key={s.label} d={linePath(s.data.map((p) => x(p.t)), s.data.map((p) => y(p.v)))} stroke={s.color} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
                  ) : null,
                )}
              </Svg>
            </View>
            {hoverX !== null ? (
              <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
                <Line x1={hoverX} x2={hoverX} y1={padT} y2={padT + plotH} stroke={t.palette.faint} strokeWidth={1} strokeDasharray="2 3" />
                {hoverPoints?.map(({ s, pt }) =>
                  pt ? <Circle key={s.label} cx={x(pt.t)} cy={y(pt.v)} r={4} fill={t.palette.surface} stroke={s.color} strokeWidth={2} /> : null,
                )}
              </Svg>
            ) : null}
            {ticks.map((v, i) => (
              <Text key={i} style={{ position: 'absolute', right: 0, top: y(v) - 8, width: axisW - 6, textAlign: 'right', fontFamily: font.mono, fontSize: 10.5, color: t.palette.muted }} numberOfLines={1}>
                {format(v)}
              </Text>
            ))}
            <View style={{ position: 'absolute', left: 0, right: axisW, bottom: 2, flexDirection: 'row', justifyContent: 'space-between' }} pointerEvents="none">
              {[0, 0.5, 1].map((f) => (
                <Text key={f} style={{ fontFamily: font.mono, fontSize: 10.5, color: t.palette.muted }}>
                  {fmtDay(t0 + (t1 - t0) * f)}
                </Text>
              ))}
            </View>
            <View style={{ position: 'absolute', left: 0, top: 0, width: plotW, height: padT + plotH }} {...(handlers as object)} />
            {hoverX !== null && hoverT !== null && hoverPoints ? (
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  top: 4,
                  left: Math.min(Math.max(0, hoverX + 10), Math.max(0, plotW - 176)),
                  width: 170,
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                  borderRadius: 8,
                  backgroundColor: t.palette.raised,
                  borderWidth: 1,
                  borderColor: t.palette.border,
                  gap: 4,
                  ...(Platform.OS === 'web' ? ({ boxShadow: floatShadow } as unknown as ViewStyle) : null),
                }}
              >
                <Text style={{ fontFamily: font.mono, fontSize: 10.5, color: t.palette.muted }}>
                  {fmtDay(hoverT)} {fmtHour(hoverT)}
                </Text>
                {hoverPoints.map(({ s, pt }) => (
                  <View key={s.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: s.color }} />
                    <Text style={{ fontFamily: font.sans, fontSize: 11.5, color: t.palette.fg2, flex: 1 }} numberOfLines={1}>
                      {s.label}
                    </Text>
                    <Text style={{ fontFamily: font.mono, fontSize: 11.5, color: t.palette.fg, fontWeight: '500' }}>
                      {pt ? format(pt.v) : '—'}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.lg }}>
        {series.map((s) => {
          const shown = hoverT !== null ? nearestAt(s.data, hoverT) : s.data[s.data.length - 1];
          return (
            <View key={s.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ width: 14, height: 3, borderRadius: 2, backgroundColor: s.color }} />
              <Text style={t.type.label}>{s.label}</Text>
              <Text style={[t.type.figureMeta, { color: t.palette.fg }]}>{shown ? format(shown.v) : '—'}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

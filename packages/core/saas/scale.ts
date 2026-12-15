/**
 * Axis ticks for the chart kit. Gridlines sit on round values ($0, $50K, $100K) rather than at
 * thirds of the data's range ($31.61K, $73.81K): labels stay short and comparable at a glance,
 * and a signed chart's zero lands on a gridline. The domain itself is left alone (ticks fall
 * inside it), so the data still fills the plot. The step is 1, 2 or 5 times a power of ten,
 * picked the way d3's `ticks` does.
 */

const E10 = Math.sqrt(50);
const E5 = Math.sqrt(10);
const E2 = Math.sqrt(2);

/** Drops the binary noise that repeated float steps leave behind (0.30000000000000004). */
function clean(v: number): number {
  const r = Number(v.toPrecision(12));
  return Object.is(r, -0) ? 0 : r;
}

/** The 1-2-5 step that splits `span` into about `count` intervals. */
export function niceStep(span: number, count = 4): number {
  if (!(span > 0) || !Number.isFinite(span)) return 1;
  const raw = span / Math.max(1, count);
  const power = Math.floor(Math.log10(raw));
  const error = raw / 10 ** power;
  const factor = error >= E10 ? 10 : error >= E5 ? 5 : error >= E2 ? 2 : 1;
  return clean(factor * 10 ** power);
}

/**
 * Round gridline values inside [min, max], ascending: about `count` intervals' worth, never
 * fewer than two values. Bounds may come in either order.
 */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  const a = Math.min(min, max);
  const b = Math.max(min, max);
  if (a === b) return [clean(a)];
  const step = niceStep(b - a, count);
  const first = Math.ceil(a / step - 1e-9);
  const last = Math.floor(b / step + 1e-9);
  const ticks: number[] = [];
  for (let i = first; i <= last; i++) ticks.push(clean(i * step));
  // A very tight range can hold a single round value; fall back to the bounds themselves.
  return ticks.length >= 2 ? ticks : [clean(a), clean(b)];
}

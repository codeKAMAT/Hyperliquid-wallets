const timeFmt = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const dateFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

export function formatTime(ms: number): string {
  return timeFmt.format(ms);
}

/** "14:03:22" for today, "Dec 8 14:03:22" otherwise. */
export function formatDateTime(ms: number, now = Date.now()): string {
  const d = new Date(ms);
  const n = new Date(now);
  const sameDay = d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
  return sameDay ? timeFmt.format(ms) : `${dateFmt.format(ms)} ${timeFmt.format(ms)}`;
}

export function formatAgo(ms: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 5) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export function sideLabel(side: 'B' | 'A'): 'Buy' | 'Sell' {
  return side === 'B' ? 'Buy' : 'Sell';
}

/** "bought" / "sold", for sentences like "Trader 1 sold $228.53 of SOL". */
export function sideVerb(side: 'B' | 'A'): 'bought' | 'sold' {
  return side === 'B' ? 'bought' : 'sold';
}

/** "$50.00" → "$50"; anything else unchanged (for already-formatted dollar strings). */
export function trimCents(usd: string): string {
  return usd.endsWith('.00') ? usd.slice(0, -3) : usd;
}

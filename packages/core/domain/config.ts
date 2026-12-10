import rawConfig from '../config/wallets.json';

export interface WalletConfig {
  readonly label: string;
  /** Lowercased 0x-prefixed 40-hex address. */
  readonly address: string;
}

export const MAX_WALLETS = 5;
const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

export function isAddress(value: unknown): value is string {
  return typeof value === 'string' && ADDRESS_RE.test(value);
}

export function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

/** Validates the editable wallet list. Bad entries are dropped with a visible warning, never crash. */
export function parseWalletConfig(input: unknown): { wallets: WalletConfig[]; warnings: string[] } {
  const warnings: string[] = [];
  const list =
    typeof input === 'object' && input !== null && Array.isArray((input as { wallets?: unknown }).wallets)
      ? ((input as { wallets: unknown[] }).wallets)
      : null;
  if (!list) return { wallets: [], warnings: ['config/wallets.json must contain a "wallets" array.'] };
  const wallets: WalletConfig[] = [];
  const seen = new Set<string>();
  list.forEach((entry, i) => {
    const e = entry as { label?: unknown; address?: unknown } | null;
    if (!e || !isAddress(e.address)) {
      warnings.push(`Entry ${i + 1} skipped: address must be 0x followed by 40 hex characters.`);
      return;
    }
    const address = e.address.toLowerCase();
    if (seen.has(address)) {
      warnings.push(`Entry ${i + 1} skipped: duplicate address.`);
      return;
    }
    const label =
      typeof e.label === 'string' && e.label.trim() ? e.label.trim().slice(0, 40) : shortAddress(address);
    seen.add(address);
    wallets.push({ label, address });
  });
  if (wallets.length > MAX_WALLETS) {
    warnings.push(`Only the first ${MAX_WALLETS} wallets are monitored (${wallets.length} configured).`);
    wallets.length = MAX_WALLETS;
  }
  return { wallets, warnings };
}

const parsed = parseWalletConfig(rawConfig);
export const WALLETS: readonly WalletConfig[] = parsed.wallets;
export const CONFIG_WARNINGS: readonly string[] = parsed.warnings;

export function findWallet(address: string | undefined | null): WalletConfig | undefined {
  if (!isAddress(address)) return undefined;
  const lower = address.toLowerCase();
  return WALLETS.find((w) => w.address === lower);
}

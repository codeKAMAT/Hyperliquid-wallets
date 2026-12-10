import { findWallet, shortAddress } from '@wallet-monitor/core/domain/config';

/** The wallet a desktop route is showing, if any (drives the sidebar's selected row). */
export function selectedAddress(pathname: string): string | null {
  const m = pathname.match(/^\/wallets\/([^/]+)/);
  return m ? (findWallet(decodeURIComponent(m[1]))?.address ?? null) : null;
}

/** Title and subtitle for the top bar, derived from the route alone. */
export function pageInfo(pathname: string): { title: string; subtitle?: string } {
  if (pathname === '/') return { title: 'Overview', subtitle: 'Live trades from the wallets you follow' };
  if (pathname === '/alerts') return { title: 'Alerts', subtitle: 'Large trades that matched your rules' };
  if (pathname === '/account') return { title: 'Account', subtitle: 'Profile, appearance and diagnostics' };
  const m = pathname.match(/^\/wallets\/([^/]+)(\/alert)?/);
  if (m) {
    const wallet = findWallet(decodeURIComponent(m[1]));
    if (!wallet) return { title: 'Unknown wallet' };
    return m[2]
      ? { title: `Alert for ${wallet.label}`, subtitle: shortAddress(wallet.address) }
      : { title: wallet.label, subtitle: 'Trade history, newest first' };
  }
  return { title: 'Wallet monitor' };
}

/**
 * Deep-link / navigation-target validation.
 *
 * External links may only target a wallet screen (`/wallets/<address>`) or the watchlist.
 * Query strings and fragments are dropped, so a link can never pick a profile, smuggle a
 * redirect target, or point outside the app.
 */
const WALLET_PATH_RE = /^\/wallets\/(0x[0-9a-fA-F]{40})\/?$/;
const SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//;

/** Returns the lowercased address for a valid `/wallets/<address>` path, else null. */
export function parseWalletPath(path: string): string | null {
  const m = WALLET_PATH_RE.exec(path);
  return m ? m[1].toLowerCase() : null;
}

export function walletHref(address: string): string {
  return `/wallets/${address.toLowerCase()}`;
}

/** Strip scheme/host-ish prefix, query and fragment: "walletdemo://wallets/0xAB?x=1" -> "/wallets/0xAB". */
export function extractPath(url: string): string {
  let rest = url.trim();
  if (SCHEME_RE.test(rest)) {
    rest = rest.replace(SCHEME_RE, '');
    // For custom schemes the first segment is parsed as a host ("wallets"); for http(s)
    // it is a real host we must drop.
    if (/^https?:\/\//i.test(url.trim())) {
      const slash = rest.indexOf('/');
      rest = slash === -1 ? '' : rest.slice(slash);
    }
  }
  rest = rest.split(/[?#]/, 1)[0] ?? '';
  if (!rest.startsWith('/')) rest = '/' + rest;
  return rest.replace(/\/{2,}/g, '/');
}

export const UNSUPPORTED_LINK_PATH = '/unsupported-link';

/**
 * Map an incoming OS link to an in-app path.
 * - wallet links -> `/wallets/<lowercase address>` (unknown-but-valid addresses are handled by the screen)
 * - `/wallets/<garbage>` -> `/wallets/invalid` so the wallet screen shows its error + route back
 * - root -> `/`
 * - anything else -> a path with no route, which renders the not-found screen
 */
export function mapIncomingLink(url: string): string {
  const path = extractPath(url);
  if (path === '/' || path === '') return '/';
  const address = parseWalletPath(path);
  if (address) return walletHref(address);
  if (/^\/wallets\/[^/]*\/?$/.test(path)) return '/wallets/invalid';
  return UNSUPPORTED_LINK_PATH;
}

/** In-app pages other than wallets: up to four lowercase segments, nothing that could leave the app. */
const APP_PAGE_RE = /^(?:\/[a-z0-9][a-z0-9-]{0,40}){1,4}\/?$/;
const AUTH_PAGES = new Set(['sign-in', 'sign-up', 'unsupported-link']);

/**
 * Validate a post-sign-in destination, given as an app-relative path (no `/app` base). Wallet
 * paths are canonicalised; other in-app pages pass if they are plain lowercase segments. Anything
 * with a scheme, host, `//`, dots or a query is rejected.
 */
export function sanitizeNextParam(next: unknown): string | null {
  if (typeof next !== 'string' || next.length > 128) return null;
  const address = parseWalletPath(next);
  if (address) return walletHref(address);
  if (next.startsWith('/wallets/')) return null;
  if (!APP_PAGE_RE.test(next)) return null;
  const first = next.split('/')[1] ?? '';
  return AUTH_PAGES.has(first) ? null : next.replace(/\/$/, '');
}

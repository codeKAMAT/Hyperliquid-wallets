import { mapIncomingLink } from '@wallet-monitor/core/domain/links';

/**
 * Native entry point for OS links (walletdemo://...), for cold start and while running.
 * Only wallet destinations survive; query strings are dropped so a link can't pick a profile
 * or carry a redirect. Sign-in gating happens in the protected layout, not here (no auth
 * state is available at this point).
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    return mapIncomingLink(path);
  } catch {
    return '/';
  }
}

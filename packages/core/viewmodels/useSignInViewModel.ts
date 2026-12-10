import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { PROFILES } from '../data/profiles';
import { findWallet, shortAddress } from '../domain/config';
import { parseWalletPath, sanitizeNextParam } from '../domain/links';
import { useAuth } from '../state/SessionProvider';

export interface SignInViewModel {
  /** Signed in: go here (the pending wallet link, or the watchlist). */
  readonly redirectTo: string | null;
  readonly loading: boolean;
  readonly busy: boolean;
  readonly notice: string | null;
  readonly ignoredLink: boolean;
  /** A wallet link waiting for sign-in, re-validated here; it never selects a profile by itself. */
  readonly pendingLink: { readonly text: string } | null;
  readonly profiles: readonly { readonly id: string; readonly name: string; readonly title: string }[];
  readonly choose: (id: string) => void;
  readonly cancelLink: () => void;
}

export function useSignInViewModel(): SignInViewModel {
  const { auth, signIn, allowLinkCarry } = useAuth();
  const router = useRouter();
  const params = useLocalSearchParams<{ next?: string; ignored?: string }>();
  const next = sanitizeNextParam(params.next);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    allowLinkCarry();
  }, [allowLinkCarry]);

  let pendingLink: SignInViewModel['pendingLink'] = null;
  if (next) {
    const raw = parseWalletPath(next);
    const wallet = findWallet(raw);
    pendingLink = { text: wallet ? `${wallet.label}, ${shortAddress(wallet.address)}` : `${shortAddress(raw ?? '')} (not in watchlist)` };
  }

  return {
    redirectTo: auth.status === 'signedIn' ? (next ?? '/') : null,
    loading: auth.status === 'loading',
    busy,
    notice: auth.status === 'signedOut' ? auth.notice : null,
    ignoredLink: !!params.ignored,
    pendingLink,
    profiles: PROFILES.map((p) => ({ id: p.id, name: p.name, title: `Continue as ${p.name}` })),
    choose: (id) => {
      setBusy(true);
      void signIn(id).finally(() => setBusy(false));
    },
    cancelLink: () => router.replace('/sign-in'),
  };
}

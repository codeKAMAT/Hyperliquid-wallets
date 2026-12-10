import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Profile, findProfile } from '../data/profiles';
import { Session } from '../data/session';
import { asyncStorageKV, safeJsonParse, storageKeys } from '../data/local/storage';

export type AuthState =
  | { status: 'loading' }
  /** carryLink: false right after a user-initiated sign-out, so the protected-route guard does not
   *  turn the screen we were on into a "continue after sign-in" destination. The sign-in screen
   *  re-enables it on mount, so links opened later while signed out are kept. */
  | { status: 'signedOut'; notice: string | null; carryLink: boolean }
  | { status: 'signedIn'; session: Session };

interface AuthContextValue {
  auth: AuthState;
  signIn(profileId: string): Promise<boolean>;
  signOut(reason?: 'signout' | 'reset'): void;
  allowLinkCarry(): void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [auth, setAuth] = useState<AuthState>({ status: 'loading' });
  const sessionRef = useRef<Session | null>(null);

  const startSession = useCallback((profile: Profile) => {
    const session = new Session(profile);
    sessionRef.current = session;
    setAuth({ status: 'signedIn', session });
    session.start().catch(() => {
      // start() only awaits storage reads, which already degrade to defaults.
    });
  }, []);

  const endSession = useCallback(() => {
    const s = sessionRef.current;
    sessionRef.current = null;
    s?.dispose();
  }, []);

  // Restore the last selected profile after relaunch.
  useEffect(() => {
    let cancelled = false;
    asyncStorageKV
      .getMany([storageKeys.session])
      .then((v) => {
        if (cancelled) return;
        const saved = safeJsonParse(v[storageKeys.session]) as { profileId?: unknown } | undefined;
        const profile = findProfile(saved?.profileId);
        if (profile) startSession(profile);
        else setAuth({ status: 'signedOut', notice: null, carryLink: true });
      })
      .catch(() => {
        if (!cancelled) setAuth({ status: 'signedOut', notice: null, carryLink: true });
      });
    return () => {
      cancelled = true;
      endSession();
    };
  }, [startSession, endSession]);

  const signIn = useCallback(
    async (profileId: string) => {
      const profile = findProfile(profileId);
      if (!profile) return false;
      endSession();
      try {
        await asyncStorageKV.set(storageKeys.session, JSON.stringify({ profileId: profile.id }));
      } catch {
        // Not persisted; the session still works until relaunch.
      }
      startSession(profile);
      return true;
    },
    [endSession, startSession],
  );

  const signOut = useCallback(
    (reason: 'signout' | 'reset' = 'signout') => {
      // Clear visible state synchronously, then tear down subscriptions.
      setAuth({
        status: 'signedOut',
        notice: reason === 'reset' ? 'Your session was reset. Choose a profile to continue.' : null,
        carryLink: false,
      });
      endSession();
      asyncStorageKV.remove(storageKeys.session).catch(() => undefined);
    },
    [endSession],
  );

  const allowLinkCarry = useCallback(() => {
    setAuth((a) => (a.status === 'signedOut' && !a.carryLink ? { ...a, carryLink: true } : a));
  }, []);

  const value = useMemo(() => ({ auth, signIn, signOut, allowLinkCarry }), [auth, signIn, signOut, allowLinkCarry]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside SessionProvider');
  return ctx;
}

/**
 * Provided by the protected (app) layout only while signed in. Screens read the session from
 * here, so they can never observe another profile's session: when the session changes, the
 * layout unmounts the whole protected stack.
 */
export const ActiveSessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const s = useContext(ActiveSessionContext);
  if (!s) throw new Error('useSession must be used inside the protected layout');
  return s;
}

export function useMaybeSession(): Session | null {
  const { auth } = useAuth();
  return auth.status === 'signedIn' ? auth.session : null;
}

import NetInfo from '@react-native-community/netinfo';
import { AppState, Platform } from 'react-native';

export interface LifecycleHandlers {
  onBackground(): void;
  onForeground(): void;
  onConnectivity(online: boolean): void;
}

export interface LifecycleSource {
  isForeground(): boolean;
  subscribe(h: LifecycleHandlers): () => void;
  /** Connectivity right now, if the platform can tell (null = unknown). Asked once before connecting. */
  currentConnectivity?(): Promise<boolean | null>;
}

/** Web tabs aren't suspended; avoid reconnect churn on quick tab switches. */
const WEB_BACKGROUND_GRACE_MS = 15_000;

/**
 * Native: pause as soon as the app reaches `background` (iOS `inactive` - control centre,
 * app switcher - is ignored). Web: pause after the tab has been hidden for a grace period.
 */
export const systemLifecycle: LifecycleSource = {
  isForeground: () => AppState.currentState === 'active' || AppState.currentState == null,
  currentConnectivity: () => NetInfo.fetch().then((s) => s.isConnected, () => null),
  subscribe(h) {
    let graceTimer: ReturnType<typeof setTimeout> | null = null;
    let backgrounded = false;
    const clearGrace = () => {
      if (graceTimer) clearTimeout(graceTimer);
      graceTimer = null;
    };
    const appSub = AppState.addEventListener('change', (next) => {
      if (next === 'background') {
        if (backgrounded || graceTimer) return;
        if (Platform.OS === 'web') {
          graceTimer = setTimeout(() => {
            graceTimer = null;
            backgrounded = true;
            h.onBackground();
          }, WEB_BACKGROUND_GRACE_MS);
        } else {
          backgrounded = true;
          h.onBackground();
        }
      } else if (next === 'active') {
        clearGrace();
        if (backgrounded) {
          backgrounded = false;
          h.onForeground();
        }
      }
    });
    let lastOnline: boolean | null = null;
    const netUnsub = NetInfo.addEventListener((s) => {
      // isConnected is null while unknown; only act on definite answers.
      if (s.isConnected === null || s.isConnected === lastOnline) return;
      lastOnline = s.isConnected;
      h.onConnectivity(s.isConnected);
    });
    return () => {
      clearGrace();
      appSub.remove();
      netUnsub();
    };
  },
};

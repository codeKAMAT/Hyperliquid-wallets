import { useEffect } from 'react';
import { Platform } from 'react-native';

/**
 * Registers the Workbox service worker generated at build time (dist/sw.js). It precaches the
 * app shell (HTML, JS, fonts, icons), so the installed PWA opens and reloads with no network;
 * trade data then comes from the app's own offline cache until the connection returns.
 * Skipped in development so the dev server's bundles are never cached.
 */
export function useServiceWorker() {
  useEffect(() => {
    if (__DEV__ || Platform.OS !== 'web' || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const register = () => {
      navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('[pwa] service worker registration failed', e));
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }, []);
}

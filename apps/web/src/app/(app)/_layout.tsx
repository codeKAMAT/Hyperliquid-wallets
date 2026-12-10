import { AppStack, AuthGate } from '@wallet-monitor/ui/navigation/AppLayout';
import { useLayoutMode } from '@wallet-monitor/ui/responsive';
import { Slot } from 'expo-router';
import React from 'react';
import { DesktopShell } from '../../desktop/DesktopShell';

export { unstable_settings } from '@wallet-monitor/ui/navigation/AppLayout';

/**
 * Wide windows get the desktop shell (sidebar + top bar, routes rendered in the main pane).
 * Phones and narrow windows get exactly the mobile app's stack navigator and screens.
 */
export default function WebAppLayout() {
  const mode = useLayoutMode();
  return (
    <AuthGate>
      {mode === 'desktop' ? (
        <DesktopShell>
          <Slot />
        </DesktopShell>
      ) : (
        <AppStack />
      )}
    </AuthGate>
  );
}

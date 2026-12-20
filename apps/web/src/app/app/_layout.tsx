import { useWorkspace } from '@wallet-monitor/core/saas/workspace';
import { PaperProvider } from '@wallet-monitor/core/trade/store';
import { AuthGate } from '@wallet-monitor/ui/navigation/AppLayout';
import { Redirect, Slot } from 'expo-router';
import React from 'react';
import { AppShell } from '../../shell/AppShell';

/** Signed-in product: auth guard, first-run redirect, the paper account, then the shell around every page. */
export default function AppLayout() {
  return (
    <AuthGate>
      <FirstRun>
        <PaperProvider>
          <AppShell>
            <Slot />
          </AppShell>
        </PaperProvider>
      </FirstRun>
    </AuthGate>
  );
}

function FirstRun({ children }: { children: React.ReactNode }) {
  const { state } = useWorkspace();
  if (!state.onboarded) return <Redirect href="/onboarding" />;
  return <>{children}</>;
}

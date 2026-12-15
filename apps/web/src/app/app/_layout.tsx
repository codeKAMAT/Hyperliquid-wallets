import { useWorkspace } from '@wallet-monitor/core/saas/workspace';
import { AuthGate } from '@wallet-monitor/ui/navigation/AppLayout';
import { Redirect, Slot } from 'expo-router';
import React from 'react';
import { AppShell } from '../../shell/AppShell';

/** Signed-in product: auth guard, first-run redirect, then the shell around every page. */
export default function AppLayout() {
  return (
    <AuthGate>
      <FirstRun>
        <AppShell>
          <Slot />
        </AppShell>
      </FirstRun>
    </AuthGate>
  );
}

function FirstRun({ children }: { children: React.ReactNode }) {
  const { state } = useWorkspace();
  if (!state.onboarded) return <Redirect href="/onboarding" />;
  return <>{children}</>;
}

import { AuthGate } from '@wallet-monitor/ui/navigation/AppLayout';
import Onboarding from '@wallet-monitor/ui/pages/Onboarding';
import React from 'react';

export default function OnboardingRoute() {
  return (
    <AuthGate>
      <Onboarding />
    </AuthGate>
  );
}

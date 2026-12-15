import { AuthFrame } from '@wallet-monitor/ui/pages/auth/AuthFrame';
import { Slot } from 'expo-router';
import React from 'react';

export default function AuthLayout() {
  return (
    <AuthFrame>
      <Slot />
    </AuthFrame>
  );
}

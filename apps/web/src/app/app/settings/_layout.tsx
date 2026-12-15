import { Slot } from 'expo-router';
import React from 'react';
import { SettingsLayout } from '../../../shell/SettingsLayout';

export default function SettingsRoutes() {
  return (
    <SettingsLayout>
      <Slot />
    </SettingsLayout>
  );
}

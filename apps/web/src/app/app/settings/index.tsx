import { Redirect } from 'expo-router';
import React from 'react';

export default function SettingsIndex() {
  return <Redirect href="/app/settings/profile" />;
}

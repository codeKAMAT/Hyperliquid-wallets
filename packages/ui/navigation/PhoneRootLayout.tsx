import React from 'react';
import { NewUiAnnouncement } from '../NewUiAnnouncement';
import { AppProviders, RootStack } from './RootLayout';

export { unstable_settings } from './RootLayout';

/**
 * The iOS and Android root. The phone apps still run the v1 screens, so they announce the new
 * web UI once. It lives in its own module so the web app, which imports AppProviders from
 * RootLayout, never bundles the announcement.
 */
export default function PhoneRootLayout() {
  return (
    <AppProviders>
      <RootStack />
      <NewUiAnnouncement />
    </AppProviders>
  );
}

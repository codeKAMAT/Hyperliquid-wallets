import { Slot } from 'expo-router';
import React from 'react';
import { SiteLayout } from '../../site/SiteLayout';

/** Public marketing site: header, page, footer. */
export default function SiteRoutes() {
  return (
    <SiteLayout>
      <Slot />
    </SiteLayout>
  );
}

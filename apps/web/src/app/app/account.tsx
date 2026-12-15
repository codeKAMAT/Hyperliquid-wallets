import { Redirect } from 'expo-router';
import React from 'react';

/** The phone apps' Account screen lives under Settings on web. */
export default function AccountRedirect() {
  return <Redirect href="/app/settings/profile" />;
}

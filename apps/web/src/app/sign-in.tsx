import { useLayoutMode } from '@wallet-monitor/ui/responsive';
import SignInScreen from '@wallet-monitor/ui/screens/SignInScreen';
import React from 'react';
import { DesktopSignIn } from '../desktop/DesktopSignIn';

/** Wide windows get the desktop front page; phones and narrow windows the mobile sign-in. */
export default function SignIn() {
  return useLayoutMode() === 'desktop' ? <DesktopSignIn /> : <SignInScreen />;
}

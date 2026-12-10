import { makeStyles } from '@wallet-monitor/ui/ThemeProvider';
import React from 'react';
import { View } from 'react-native';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

/**
 * Desktop web layout: a persistent watchlist sidebar, a top bar with the page title and
 * account actions, and the current route in the main pane. Phones never see this; they get
 * the mobile app's stack navigator instead (see app/(app)/_layout.tsx).
 */
export function DesktopShell({ children }: { children: React.ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.shell}>
      <Sidebar />
      <View style={styles.main}>
        <TopBar />
        <View style={styles.content}>{children}</View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  shell: { flex: 1, flexDirection: 'row', backgroundColor: t.palette.bg },
  main: { flex: 1, minWidth: 0 },
  content: { flex: 1, minHeight: 0 },
}));

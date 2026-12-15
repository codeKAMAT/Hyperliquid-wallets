import React, { useEffect, useState } from 'react';
import { Animated, Easing, Linking, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNewUiAnnouncementViewModel } from '@wallet-monitor/core/viewmodels/newUiAnnouncement';
import { Icon } from './components';
import { useReducedMotion } from './motion';
import { useLayoutMode } from './responsive';
import { makeStyles, useTheme } from './ThemeProvider';
import { font, radius } from './theme';

type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };

/**
 * "A new UI is here": a one-time card pointing at Wake, the product this monitor grew into.
 * Mounted only by the phone apps' root, which still run the v1 screens; Wake's web app never
 * shows it. Bottom-right in a desktop layout, along the bottom edge on phones. It stays
 * until the user acts (a timed toast would vanish before anyone reads four features), and either
 * choice is remembered on the device. The alert banner moves up while it is on screen.
 */
export function NewUiAnnouncement() {
  const t = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const desktop = useLayoutMode() === 'desktop';
  const reduced = useReducedMotion();
  const { visible, content, url, dismiss, setInset } = useNewUiAnnouncementViewModel();
  const [enter] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!visible) return;
    if (reduced) {
      enter.setValue(1);
      return;
    }
    enter.setValue(0);
    Animated.timing(enter, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start();
  }, [visible, reduced, enter]);

  if (!visible) return null;

  const switchNow = () => {
    dismiss();
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.assign(url);
    else Linking.openURL(url).catch(() => undefined);
  };

  return (
    <View pointerEvents="box-none" style={[styles.wrap, desktop ? styles.wrapDesktop : { bottom: insets.bottom + 12 }]}>
      <Animated.View
        onLayout={(e) => setInset(e.nativeEvent.layout.height + 12)}
        accessibilityLiveRegion="polite"
        style={[
          styles.card,
          desktop && styles.cardDesktop,
          { opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] },
        ]}
      >
        <View style={styles.head}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{content.badge}</Text>
          </View>
          <Text style={styles.title} accessibilityRole="header">
            {content.title}
          </Text>
        </View>
        <Text style={styles.body}>{content.body}</Text>
        <View style={styles.features}>
          {content.features.map((f) => (
            <View key={f} style={styles.feature}>
              <Icon name="check" size={15} color={t.palette.accentText} />
              <Text style={styles.featureText}>{f}</Text>
            </View>
          ))}
        </View>
        <View style={styles.actions}>
          <Pressable
            onPress={dismiss}
            accessibilityRole="button"
            style={({ hovered, focused }: PressState) => [styles.secondary, hovered && { backgroundColor: t.palette.board }, focused && styles.focus]}
          >
            <Text style={styles.secondaryText}>{content.dismiss}</Text>
          </Pressable>
          <Pressable
            onPress={switchNow}
            accessibilityRole="link"
            style={({ pressed, hovered, focused }: PressState) => [styles.primary, (hovered || pressed) && { opacity: 0.9 }, focused && styles.focus]}
          >
            <Text style={styles.primaryText}>{content.cta}</Text>
          </Pressable>
        </View>
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    wrap: { position: 'absolute', left: 12, right: 12, alignItems: 'center' },
    wrapDesktop: { left: undefined, right: 24, bottom: 24, alignItems: 'flex-end' },
    card: {
      width: '100%',
      maxWidth: 560,
      backgroundColor: p.surface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: p.border,
      borderTopWidth: 3,
      borderTopColor: p.brand,
      padding: 16,
      gap: 10,
      shadowColor: p.shadow,
      shadowOpacity: t.scheme === 'dark' ? 0.65 : 0.18,
      shadowRadius: 20,
      shadowOffset: { width: 0, height: 8 },
      elevation: 12,
    },
    cardDesktop: { width: 400 },
    head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    badge: { backgroundColor: p.accentTint, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
    badgeText: { fontFamily: font.sans, fontSize: 11, fontWeight: '600', letterSpacing: 0.4, color: p.accentText },
    title: { fontFamily: font.sans, fontSize: 16, fontWeight: '600', color: p.fg },
    body: { fontFamily: font.sans, fontSize: 13.5, lineHeight: 19, color: p.muted },
    features: { gap: 6 },
    feature: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    featureText: { flex: 1, fontFamily: font.sans, fontSize: 13.5, lineHeight: 18, color: p.fg2 },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8, marginTop: 4 },
    secondary: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.pill },
    secondaryText: { fontFamily: font.sans, fontSize: 14, fontWeight: '500', color: p.fg2 },
    primary: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: p.brandSolid },
    primaryText: { fontFamily: font.sans, fontSize: 14, fontWeight: '600', color: p.onBrand },
    focus: { outlineColor: p.brand, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: 2 },
  };
});

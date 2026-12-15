import React from 'react';
import { type StyleProp, Text, type TextStyle, View, type ViewStyle } from 'react-native';

/**
 * Text for assistive tech only (the "sr-only" pattern): part of the surrounding control's
 * accessible name, never drawn. Prefer it to an `accessibilityLabel` that replaces the visible
 * text, so the spoken name always starts with what sighted users read and voice-control users
 * can say what they see (WCAG 2.5.3, Label in Name).
 *
 *   <Text>Notifications</Text><CountBadge count={8} /><VisuallyHidden> unread</VisuallyHidden>
 *   → "Notifications 8 unread"
 */
export function VisuallyHidden({ children }: { children: React.ReactNode }) {
  return <Text style={HIDDEN}>{children}</Text>;
}

/**
 * A dense visual block (side tag, ticker, size, price, time) that should be announced as one
 * sentence rather than cell by cell. The sentence becomes the control's name; the visual block is
 * hidden from assistive tech. Never wrap focusable children: they would be unreachable.
 */
export function Spoken({ text, style, children }: { text: string; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  return (
    <>
      <VisuallyHidden>{text}</VisuallyHidden>
      <View aria-hidden style={style}>
        {children}
      </View>
    </>
  );
}

const HIDDEN: TextStyle = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 };

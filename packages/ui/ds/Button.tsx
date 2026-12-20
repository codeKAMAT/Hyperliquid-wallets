import { Link, type Href } from 'expo-router';
import React from 'react';
import { ActivityIndicator, Pressable, type StyleProp, StyleSheet, Text, type ViewStyle } from 'react-native';
import { PressableLink } from './PressableLink';
import { Icon, type IconName } from '../components';
import { useTheme } from '../ThemeProvider';
import { font, radius } from '../theme';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps {
  readonly label: string;
  readonly onPress?: () => void;
  /** Renders a real link (an <a> on web) instead of a button. */
  readonly href?: Href;
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly icon?: IconName;
  readonly iconRight?: IconName;
  readonly loading?: boolean;
  readonly disabled?: boolean;
  readonly full?: boolean;
  /** Icon-only: the label becomes the accessible name. */
  readonly iconOnly?: boolean;
  /**
   * For a ghost button at the edge of a card or row: pulls its padding out on that side so the
   * label, not the invisible box, lines up with the content around it.
   */
  readonly flush?: 'start' | 'end';
  readonly accessibilityHint?: string;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

const HEIGHT: Record<ButtonSize, number> = { sm: 32, md: 40, lg: 48 };
const PAD: Record<ButtonSize, number> = { sm: 12, md: 16, lg: 22 };
const TEXT: Record<ButtonSize, number> = { sm: 13, md: 14, lg: 16 };

type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };

/**
 * The one button. Variants: primary (one per view), secondary, ghost, subtle, danger. Sizes keep
 * a 32/40/48 rhythm; on phones forms use lg so the target is at least 44pt (Fitts's law).
 */
export function Button({
  label,
  onPress,
  href,
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  loading,
  disabled,
  full,
  iconOnly,
  flush,
  accessibilityHint,
  style,
  testID,
}: ButtonProps) {
  const t = useTheme();
  const p = t.palette;
  const look = {
    primary: { bg: p.brandSolid, hover: p.brandSolidHover, fg: p.onBrand, border: p.brandSolid },
    secondary: { bg: p.surface, hover: p.board, fg: p.fg, border: p.border },
    ghost: { bg: 'transparent', hover: p.board, fg: p.fg2, border: 'transparent' },
    subtle: { bg: p.board, hover: p.raised, fg: p.fg, border: 'transparent' },
    danger: { bg: p.downSolid, hover: p.downSolidHover, fg: '#ffffff', border: p.downSolid },
  }[variant];
  const off = disabled || loading;
  const h = HEIGHT[size];
  const pull = iconOnly ? 0 : -(PAD[size] + 1);

  const styleFn = ({ pressed, hovered, focused }: PressState): StyleProp<ViewStyle> => [
    styles.base,
    {
      minHeight: h,
      maxWidth: '100%',
      paddingHorizontal: iconOnly ? 0 : PAD[size],
      paddingVertical: iconOnly ? 0 : size === 'lg' ? 6 : 4,
      width: iconOnly ? h : undefined,
      backgroundColor: (hovered || pressed) && !off ? look.hover : look.bg,
      borderColor: hovered && !off && variant === 'secondary' ? p.faint : look.border,
      opacity: off ? 0.5 : 1,
      boxShadow:
        !off && variant === 'primary'
          ? hovered && !pressed
            ? `inset 0 1px 0 rgba(255,255,255,0.28), 0 8px 20px -8px ${p.brand}99`
            : `inset 0 1px 0 rgba(255,255,255,0.22), 0 1px 2px rgba(0,0,0,0.16)`
          : !off && variant === 'secondary' && t.scheme === 'dark'
            ? `inset 0 1px 0 rgba(241,240,239,0.05)`
            : undefined,
      // A press sinks the button 2% (eased by the web shell's transition); hover lifts primary slightly.
      transform: pressed && !off ? [{ scale: 0.98 }] : hovered && !off && variant === 'primary' ? [{ translateY: -1 }] : undefined,
      alignSelf: full ? 'stretch' : 'flex-start',
    },
    flush === 'start' && { marginLeft: pull },
    flush === 'end' && { marginRight: pull },
    focused && { outlineColor: p.brand, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: 2 },
    style,
  ];
  const content = (
    <>
      {loading ? <ActivityIndicator size="small" color={look.fg} /> : icon ? <Icon name={icon} size={TEXT[size] + 3} color={look.fg} /> : null}
      {iconOnly ? null : (
        <Text style={[styles.text, { color: look.fg, fontSize: TEXT[size], lineHeight: TEXT[size] + 4 }]}>
          {label}
        </Text>
      )}
      {iconRight && !iconOnly ? <Icon name={iconRight} size={TEXT[size] + 2} color={look.fg} /> : null}
    </>
  );
  const a11y = { accessibilityLabel: label, accessibilityHint, testID };

  if (href && !off) {
    return (
      <PressableLink href={href} onPress={onPress} style={styleFn} {...a11y}>
        {content}
      </PressableLink>
    );
  }
  return (
    <Pressable onPress={onPress} disabled={off} accessibilityRole="button" accessibilityState={{ disabled: !!off, busy: !!loading }} style={styleFn} {...a11y}>
      {content}
    </Pressable>
  );
}

/** Inline text link in body copy. */
export function TextLink({ label, href, onPress, size = 14 }: { label: string; href?: Href; onPress?: () => void; size?: number }) {
  const t = useTheme();
  const text = (
    <Text
      onPress={href ? undefined : onPress}
      accessibilityRole="link"
      style={{ fontFamily: font.sans, fontSize: size, fontWeight: '500', color: t.palette.accentText }}
    >
      {label}
    </Text>
  );
  if (!href) return text;
  return (
    <Link href={href} asChild>
      {text}
    </Link>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  text: { fontFamily: font.sans, fontWeight: '600', letterSpacing: -0.1, flexShrink: 1, textAlign: 'center' },
});

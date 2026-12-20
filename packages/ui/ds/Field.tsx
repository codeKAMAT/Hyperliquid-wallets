import React, { useId, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, type StyleProp, StyleSheet, Text, TextInput, type TextInputProps, View, type ViewStyle, useWindowDimensions } from 'react-native';
import { Icon, type IconName } from '../components';
import { makeStyles, useTheme } from '../ThemeProvider';
import { font, radius, space } from '../theme';
import { VisuallyHidden } from './VisuallyHidden';

type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };

export interface TextFieldProps extends Pick<
  TextInputProps,
  'value' | 'onChangeText' | 'placeholder' | 'autoComplete' | 'keyboardType' | 'onSubmitEditing' | 'autoFocus' | 'autoCapitalize' | 'inputMode' | 'maxLength' | 'returnKeyType' | 'onBlur' | 'editable'
> {
  readonly label?: string;
  /** Shown under the field until there is an error (what is expected, before the user types). */
  readonly hint?: string;
  /** Inline validation message; replaces the hint and turns the border red. */
  readonly error?: string | null;
  readonly secure?: boolean;
  readonly icon?: IconName;
  readonly suffix?: React.ReactNode;
  readonly multiline?: boolean;
  readonly rows?: number;
  readonly mono?: boolean;
  readonly optional?: boolean;
  /**
   * md (44, the default) for forms: a comfortable touch target. sm (32) for a filter in a
   * toolbar, where it lines up with sm Pills and sm Buttons.
   */
  readonly size?: 'sm' | 'md';
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

/**
 * Labelled text input with hint and inline error (shown on blur or submit, not on every
 * keystroke). Passwords get a show/hide toggle instead of a "confirm password" field.
 */
export function TextField({ label, hint, error, secure, icon, suffix, multiline, rows = 4, mono, optional, size = 'md', style, testID, onBlur, ...input }: TextFieldProps) {
  const t = useTheme();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  const [reveal, setReveal] = useState(false);
  const id = useId();
  const border = error ? t.palette.down : focused ? t.palette.brand : t.palette.border;
  return (
    <View style={[styles.field, style]}>
      {label ? (
        <View style={styles.labelRow}>
          <Text style={styles.label} nativeID={`${id}-label`}>
            {label}
          </Text>
          {optional ? <Text style={t.type.small}>Optional</Text> : null}
        </View>
      ) : null}
      <View style={[styles.inputWrap, { borderColor: border, minHeight: multiline ? rows * 22 + 20 : size === 'sm' ? 32 : 44 }, size === 'sm' && styles.inputWrapSm, focused && { boxShadow: `0 0 0 3px ${t.palette.accentTint}` }]}>
        {icon ? <Icon name={icon} size={size === 'sm' ? 15 : 18} color={t.palette.muted} /> : null}
        <TextInput
          {...input}
          testID={testID}
          accessibilityLabel={label}
          aria-labelledby={label ? `${id}-label` : undefined}
          aria-invalid={!!error}
          secureTextEntry={secure && !reveal}
          multiline={multiline}
          numberOfLines={multiline ? rows : undefined}
          placeholderTextColor={t.palette.faint}
          selectionColor={t.palette.brand}
          onFocus={() => setFocused(true)}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, size === 'sm' && styles.inputSm, mono && styles.mono, multiline && { textAlignVertical: 'top', paddingTop: 10 }]}
        />
        {secure ? (
          <Pressable onPress={() => setReveal((r) => !r)} accessibilityRole="button" accessibilityLabel={reveal ? 'Hide password' : 'Show password'} hitSlop={8}>
            <Icon name={reveal ? 'eyeOff' : 'eye'} size={18} color={t.palette.muted} />
          </Pressable>
        ) : null}
        {suffix ? <View style={{ alignSelf: 'center' }}>{suffix}</View> : null}
      </View>
      {error ? (
        <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text style={t.type.small}>{hint}</Text>
      ) : null}
    </View>
  );
}

/** Checkbox with label and optional description; the whole row is the target. */
export function Checkbox({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean }) {
  const t = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      onPress={() => onChange(!checked)}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      aria-checked={checked}
      style={({ focused }: PressState) => [styles.choice, disabled && { opacity: 0.5 }, focused && styles.focusRing]}
    >
      <View style={[styles.box, checked && { backgroundColor: t.palette.brand, borderColor: t.palette.brand }]}>{checked ? <Icon name="check" size={14} color={t.palette.onBrand} /> : null}</View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.choiceLabel}>{label}</Text>
        {description ? <Text style={t.type.meta}>{description}</Text> : null}
      </View>
    </Pressable>
  );
}

/** On/off toggle drawn the same on every platform. Changes apply immediately (no Save button). */
export function Switch({
  value,
  onChange,
  label,
  description,
  disabled,
  accessibilityLabel,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  /** Required when there is no visible `label` (a toggle in a table row). */
  accessibilityLabel?: string;
}) {
  const t = useTheme();
  const styles = useStyles();
  const track = (
    <View style={[styles.track, { backgroundColor: value ? t.palette.brand : t.palette.raised }]}>
      <View style={[styles.thumb, { transform: [{ translateX: value ? 16 : 0 }] }]} />
    </View>
  );
  return (
    <Pressable
      onPress={() => onChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      aria-checked={value}
      accessibilityLabel={label ? undefined : accessibilityLabel}
      style={({ focused }: PressState) => [label ? styles.switchRow : styles.switchBare, disabled && { opacity: 0.5 }, focused && styles.focusRing]}
    >
      {label ? (
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.choiceLabel}>{label}</Text>
          {description ? <Text style={t.type.meta}>{description}</Text> : null}
        </View>
      ) : null}
      {track}
    </Pressable>
  );
}

export interface ChoiceOption<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly description?: string;
  readonly icon?: IconName;
  readonly badge?: string;
  readonly disabled?: boolean;
}

/** Radio choices as cards: every option and its consequence visible at once (recognition over recall). */
export function RadioCards<T extends string>({
  options,
  value,
  onChange,
  columns = 1,
  accessibilityLabel,
}: {
  options: readonly ChoiceOption<T>[];
  value: T;
  onChange: (v: T) => void;
  columns?: number;
  accessibilityLabel?: string;
}) {
  const t = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.radioGrid, columns > 1 && { flexDirection: 'row', flexWrap: 'wrap' }]} accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            disabled={o.disabled}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected, disabled: o.disabled }}
            aria-checked={selected}
            style={({ hovered, focused }: PressState) => [
              styles.radioCard,
              columns > 1 && { flexBasis: `${100 / columns - 2}%`, flexGrow: 1 },
              selected && { borderColor: t.palette.brand, backgroundColor: t.palette.accentTint },
              hovered && !selected && { borderColor: t.palette.faint },
              o.disabled && { opacity: 0.5 },
              focused && styles.focusRing,
            ]}
          >
            <View style={[styles.radio, selected && { borderColor: t.palette.brand }]}>{selected ? <View style={styles.radioDot} /> : null}</View>
            {o.icon ? <Icon name={o.icon} size={20} color={selected ? t.palette.accentText : t.palette.muted} /> : null}
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={styles.choiceLabel}>{o.label}</Text>
                {o.badge ? <Text style={styles.miniBadge}>{o.badge}</Text> : null}
              </View>
              {o.description ? <Text style={t.type.meta}>{o.description}</Text> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Dropdown select. Opens a list anchored under the trigger (a sheet on narrow screens), so
 * every option is visible rather than typed from memory.
 */
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder = 'Select…',
  size = 'md',
  style,
}: {
  label?: string;
  value: T | null;
  options: readonly { value: T; label: string; description?: string }[];
  onChange: (v: T) => void;
  placeholder?: string;
  /** sm (32) inside a table row; md (44) in a form. */
  size?: 'sm' | 'md';
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const styles = useStyles();
  const { width: winW, height: winH } = useWindowDimensions();
  const anchor = useRef<React.ComponentRef<typeof View>>(null);
  const [open, setOpen] = useState<{ x: number; y: number; w: number } | null>(null);
  const current = options.find((o) => o.value === value);
  const show = () =>
    anchor.current?.measureInWindow((x, y, w, h) => {
      const menuW = Math.min(Math.max(w, 200), Math.max(180, winW - 16));
      const clampedX = Math.max(8, Math.min(x, Math.max(8, winW - menuW - 8)));
      const clampedY = Math.max(8, Math.min(y + h + 4, Math.max(8, winH - 160)));
      setOpen({ x: clampedX, y: clampedY, w: menuW });
    });
  return (
    <View style={[styles.field, style]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <Pressable
        ref={anchor}
        onPress={show}
        accessibilityRole="button"
        style={({ hovered, focused }: PressState) => [styles.inputWrap, { minHeight: size === 'sm' ? 32 : 44 }, size === 'sm' && styles.inputWrapSm, hovered && { borderColor: t.palette.faint }, focused && styles.focusRing]}
      >
        {/* Spoken "Team size: 11–50"; the visible value stays the tail of the name (Label in Name). */}
        <VisuallyHidden>{`${label ?? 'Select'}: `}</VisuallyHidden>
        <Text style={[styles.input, size === 'sm' ? styles.inputSm : { paddingVertical: 11 }, !current && { color: t.palette.muted }]} numberOfLines={1}>
          {current?.label ?? placeholder}
        </Text>
        <Icon name="chevronDown" size={size === 'sm' ? 15 : 18} color={t.palette.muted} />
      </Pressable>
      <Modal visible={!!open} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(null)} accessibilityLabel="Close" />
        {open ? (
          <View style={[styles.menu, { left: open.x, top: open.y, width: open.w, maxHeight: Math.min(360, Math.max(140, winH - open.y - 12)) }]} accessibilityRole="menu">
            <ScrollView bounces={false}>
              {options.map((o) => {
                const selected = o.value === value;
                return (
                  <Pressable
                    key={o.value}
                    onPress={() => {
                      onChange(o.value);
                      setOpen(null);
                    }}
                    accessibilityRole="menuitem"
                    accessibilityState={{ selected }}
                    style={({ hovered }: PressState) => [styles.menuItem, hovered && { backgroundColor: t.palette.board }]}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.choiceLabel} numberOfLines={1}>{o.label}</Text>
                      {o.description ? <Text style={t.type.small}>{o.description}</Text> : null}
                    </View>
                    {selected ? <Icon name="check" size={16} color={t.palette.accentText} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}
      </Modal>
    </View>
  );
}

/** Six single-digit boxes for one-time codes (2FA, email verification). Paste fills all six. */
export function CodeInput({ value, onChange, length = 6, error }: { value: string; onChange: (v: string) => void; length?: number; error?: boolean }) {
  const t = useTheme();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  const digits = value.padEnd(length).slice(0, length).split('');
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: space.sm }} aria-hidden>
        {digits.map((d, i) => {
          const active = focused && i === Math.min(value.length, length - 1);
          return (
            <View key={i} style={[styles.codeBox, { borderColor: error ? t.palette.down : active ? t.palette.brand : t.palette.border }]}>
              <Text style={styles.codeDigit}>{d.trim()}</Text>
            </View>
          );
        })}
      </View>
      <TextInput
        value={value}
        onChangeText={(v) => onChange(v.replace(/\D/g, '').slice(0, length))}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={length}
        autoFocus
        accessibilityLabel={`${length}-digit code`}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.codeHidden}
        caretHidden
      />
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    field: { gap: 6 },
    labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
    label: { fontFamily: font.sans, fontSize: 13, lineHeight: 18, fontWeight: '500', color: p.fg2 },
    inputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      borderWidth: 1,
      borderRadius: radius.md,
      paddingHorizontal: space.md,
      backgroundColor: t.scheme === 'dark' ? p.bg : p.surface,
      borderColor: p.border,
    },
    input: { flex: 1, minWidth: 0, fontFamily: font.sans, fontSize: 15, color: p.fg, paddingVertical: 10, outlineStyle: 'none' } as never,
    inputWrapSm: { paddingHorizontal: 10, gap: 6, borderRadius: radius.md - 2 },
    inputSm: { fontSize: 13.5, lineHeight: 18, paddingVertical: 6 },
    mono: { fontFamily: font.mono, fontSize: 14 },
    error: { fontFamily: font.sans, fontSize: 12, lineHeight: 16, color: p.downText },
    choice: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingVertical: 4, borderRadius: radius.sm },
    choiceLabel: { fontFamily: font.sans, fontSize: 14, lineHeight: 20, fontWeight: '500', color: p.fg },
    box: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: p.faint, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
    switchRow: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingVertical: 4, borderRadius: radius.sm },
    track: { width: 38, height: 22, borderRadius: 11, padding: 3 },
    // A bare toggle still gets a 24px-tall target (WCAG 2.5.8).
    switchBare: { minHeight: 24, justifyContent: 'center' },
    thumb: { width: 16, height: 16, borderRadius: 8, backgroundColor: '#ffffff', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } },
    radioGrid: { gap: space.sm },
    radioCard: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, padding: space.lg, borderRadius: radius.md, borderWidth: 1, borderColor: p.border, backgroundColor: p.surface },
    radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: p.faint, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
    radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: p.brand },
    miniBadge: { fontFamily: font.mono, fontSize: 10, color: p.accentText, backgroundColor: p.accentTint, paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.sm, overflow: 'hidden' },
    focusRing: { outlineColor: p.brand, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: 2 },
    menu: {
      position: 'absolute',
      backgroundColor: p.surface,
      borderRadius: radius.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      paddingVertical: 4,
      shadowColor: '#000',
      shadowOpacity: 0.25,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 8 },
      elevation: 8,
      maxHeight: 360,
    },
    menuItem: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: 9, marginHorizontal: 4, borderRadius: radius.sm },
    codeBox: { width: 46, height: 54, borderRadius: radius.md, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', backgroundColor: p.surface },
    codeDigit: { fontFamily: font.mono, fontSize: 22, color: p.fg },
    codeHidden: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, opacity: 0.01, color: 'transparent' },
  };
});

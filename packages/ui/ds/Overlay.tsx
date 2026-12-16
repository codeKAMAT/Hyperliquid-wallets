import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '../components';
import { enter, useReducedMotion } from '../motion';
import { makeStyles, useTheme } from '../ThemeProvider';
import { useBreakpoint } from '../responsive';
import { font, radius, space } from '../theme';

type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };

/**
 * Modal dialog: centred on wide screens, a bottom sheet on phones. Escape (web) and the Android
 * back button close it; the backdrop does too unless `dismissable` is false (destructive flows).
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = 480,
  dismissable = true,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  width?: number;
  dismissable?: boolean;
}) {
  const t = useTheme();
  const styles = useStyles();
  const { atLeast } = useBreakpoint();
  const sheet = !atLeast('sm');
  return (
    <Modal visible={open} transparent animationType={sheet ? 'slide' : 'fade'} onRequestClose={onClose}>
      <View style={[styles.backdrop, sheet && { justifyContent: 'flex-end', padding: 0 }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={dismissable ? onClose : undefined} accessibilityLabel="Close dialog" />
        <View style={[styles.dialog, sheet ? styles.sheet : [{ width, maxWidth: '100%' }, enter.pop]]} accessibilityViewIsModal aria-modal role="dialog" aria-label={title}>
          <View style={styles.header}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={t.type.h3} accessibilityRole="header">
                {title}
              </Text>
              {description ? <Text style={t.type.meta}>{description}</Text> : null}
            </View>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} style={({ hovered }: PressState) => [styles.close, hovered && { backgroundColor: t.palette.board }]}>
              <Icon name="close" size={18} color={t.palette.muted} />
            </Pressable>
          </View>
          <ScrollView style={{ maxHeight: 560 }} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

export interface MenuItem {
  readonly label: string;
  readonly icon?: IconName;
  readonly onPress: () => void;
  readonly danger?: boolean;
  readonly hint?: string;
}

/**
 * Overflow / action menu anchored to its trigger. `trigger` receives the open function, so any
 * button can open it.
 */
export function Menu({ trigger, items, align = 'right', width = 220 }: { trigger: (open: () => void) => React.ReactNode; items: readonly (MenuItem | 'divider')[]; align?: 'left' | 'right'; width?: number }) {
  const t = useTheme();
  const styles = useStyles();
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [requested, setRequested] = useState(0);
  // Measure after the press (in an effect), so the trigger never reads the ref during render.
  const open = useCallback(() => setRequested((n) => n + 1), []);
  useEffect(() => {
    if (!requested) return;
    ref.current?.measureInWindow((x, y, w, h) => {
      setPos({ x: align === 'right' ? x + w - width : x, y: y + h + 6 });
    });
  }, [requested, align, width]);
  return (
    <View ref={ref} collapsable={false}>
      {trigger(open)}
      <Modal visible={!!pos} transparent animationType="fade" onRequestClose={() => setPos(null)}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setPos(null)} accessibilityLabel="Close menu" />
        {pos ? (
          <View style={[styles.menu, { left: Math.max(8, pos.x), top: pos.y, width }, enter.drop]} accessibilityRole="menu">
            {items.map((it, i) =>
              it === 'divider' ? (
                <View key={`d${i}`} style={styles.menuDivider} />
              ) : (
                <Pressable
                  key={it.label}
                  onPress={() => {
                    setPos(null);
                    it.onPress();
                  }}
                  accessibilityRole="menuitem"
                  style={({ hovered, focused }: PressState) => [styles.menuItem, (hovered || focused) && { backgroundColor: it.danger ? t.palette.downTint : t.palette.board }]}
                >
                  {it.icon ? <Icon name={it.icon} size={16} color={it.danger ? t.palette.downText : t.palette.muted} /> : null}
                  <Text style={[styles.menuText, it.danger && { color: t.palette.downText }]}>{it.label}</Text>
                  {it.hint ? <Text style={[t.type.figureMeta, { marginLeft: 'auto' }]}>{it.hint}</Text> : null}
                </Pressable>
              ),
            )}
          </View>
        ) : null}
      </Modal>
    </View>
  );
}

// ------------------------------------------------------------------ toasts

type ToastTone = 'ok' | 'bad' | 'idle';
interface Toast {
  readonly id: number;
  readonly title: string;
  readonly body?: string;
  readonly tone: ToastTone;
  readonly action?: { readonly label: string; readonly onPress: () => void };
}

interface ToastApi {
  show(t: Omit<Toast, 'id' | 'tone'> & { tone?: ToastTone }): void;
}

const ToastContext = createContext<ToastApi>({ show: () => undefined });

/** Confirms that an action happened, without stealing focus. Auto-dismisses after 4.5s. */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);
  const dismiss = useCallback((id: number) => setToasts((ts) => ts.filter((x) => x.id !== id)), []);
  const api = useMemo<ToastApi>(
    () => ({
      show: (t) => {
        const id = ++seq.current;
        setToasts((ts) => [...ts.slice(-2), { id, tone: 'ok', ...t }]);
        setTimeout(() => dismiss(id), 4500);
      },
    }),
    [dismiss],
  );
  return (
    <ToastContext.Provider value={api}>
      {children}
      <ToastStack toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

function ToastStack({ toasts, onDismiss }: { toasts: readonly Toast[]; onDismiss: (id: number) => void }) {
  const styles = useStyles();
  const { atLeast } = useBreakpoint();
  if (toasts.length === 0) return null;
  return (
    <View pointerEvents="box-none" style={[styles.toastStack, !atLeast('sm') && { left: space.md, right: space.md, alignItems: 'stretch' }]}>
      {toasts.map((t) => (
        <ToastView key={t.id} toast={t} onDismiss={() => onDismiss(t.id)} />
      ))}
    </View>
  );
}

function ToastView({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  const reduced = useReducedMotion();
  const [y] = useState(() => new Animated.Value(reduced ? 0 : 16));
  useEffect(() => {
    Animated.spring(y, { toValue: 0, useNativeDriver: true, speed: 18, bounciness: 4 }).start();
  }, [y]);
  const icon: IconName = toast.tone === 'bad' ? 'warning' : toast.tone === 'idle' ? 'info' : 'checkCircle';
  const color = toast.tone === 'bad' ? t.palette.downText : toast.tone === 'idle' ? t.palette.accentText : t.palette.upText;
  return (
    <Animated.View style={[styles.toast, { transform: [{ translateY: y }] }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Icon name={icon} size={18} color={color} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.toastTitle}>{toast.title}</Text>
        {toast.body ? <Text style={t.type.meta}>{toast.body}</Text> : null}
      </View>
      {toast.action ? (
        <Pressable
          onPress={() => {
            toast.action?.onPress();
            onDismiss();
          }}
          accessibilityRole="button"
        >
          <Text style={styles.toastAction}>{toast.action.label}</Text>
        </Pressable>
      ) : null}
      <Pressable onPress={onDismiss} accessibilityRole="button" accessibilityLabel="Dismiss" hitSlop={8}>
        <Icon name="close" size={16} color={t.palette.muted} />
      </Pressable>
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  const float = { shadowColor: '#000', shadowOpacity: t.scheme === 'dark' ? 0.5 : 0.16, shadowRadius: 28, shadowOffset: { width: 0, height: 12 }, elevation: 12 };
  return {
    backdrop: { flex: 1, backgroundColor: '#05070bb3', alignItems: 'center', justifyContent: 'center', padding: space.xl },
    dialog: { backgroundColor: p.surface, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, borderColor: p.border, overflow: 'hidden', ...float },
    sheet: { width: '100%', borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingBottom: space.lg },
    header: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, padding: space.xl, paddingBottom: space.md },
    close: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    body: { paddingHorizontal: space.xl, paddingBottom: space.xl, gap: space.lg },
    footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm, paddingHorizontal: space.xl, paddingVertical: space.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border, backgroundColor: p.board },
    menu: { position: 'absolute', backgroundColor: p.surface, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, borderColor: p.border, paddingVertical: 4, ...float },
    menuItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: space.md, paddingVertical: 9, marginHorizontal: 4, borderRadius: radius.sm },
    menuText: { fontFamily: font.sans, fontSize: 14, color: p.fg },
    menuDivider: { height: StyleSheet.hairlineWidth, backgroundColor: p.border, marginVertical: 4 },
    toastStack: { position: 'absolute', right: space.xl, bottom: space.xl, gap: space.sm, alignItems: 'flex-end', zIndex: 1000 },
    toast: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: space.md,
      width: 380,
      maxWidth: '100%',
      padding: space.lg,
      borderRadius: radius.lg,
      backgroundColor: p.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      ...float,
    },
    toastTitle: { fontFamily: font.sans, fontSize: 14, fontWeight: '600', color: p.fg },
    toastAction: { fontFamily: font.sans, fontSize: 13, fontWeight: '600', color: p.accentText },
  };
});

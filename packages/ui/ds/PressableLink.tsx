import { type Href, Link } from 'expo-router';
import React, { createContext, forwardRef, useContext } from 'react';
import { type GestureResponderEvent, Platform, Pressable, type PressableProps, type PressableStateCallbackType, type StyleProp, type ViewStyle } from 'react-native';

/** Pressable state as react-native-web reports it (hover and focus included). */
export type LinkPressState = PressableStateCallbackType & { hovered?: boolean; focused?: boolean };

type SlotTargetProps = Omit<PressableProps, 'style'> & {
  readonly pressStyle: (state: LinkPressState) => StyleProp<ViewStyle>;
  readonly style?: StyleProp<ViewStyle>;
  /** Set by Link on the web: its navigation handler, which also calls our `onPress`. */
  readonly onClick?: (e: GestureResponderEvent) => void;
};

/**
 * The child `Link asChild` clones. Link's Slot merges `style` as a plain object, which would
 * erase a Pressable's style *function* (hover, press, focus states). Taking the function as
 * `pressStyle` keeps it out of the merge; the Slot's own style is layered on top.
 *
 * On the web, Link hands its handler over as `onClick`, but a Pressable's own click handler
 * replaces any `onClick` it is given. Left alone, the click falls through to the <a href> and
 * the browser reloads the whole app on every navigation. Routing Link's handler through
 * `onPress` keeps navigation in the router; modified clicks (new tab, download) still reach
 * the browser, because Link only prevents the default for a plain left click.
 */
const SlotTarget = forwardRef<React.ComponentRef<typeof Pressable>, SlotTargetProps>(function SlotTarget({ pressStyle, style, onClick, onPress, ...rest }, ref) {
  const handle = Platform.OS === 'web' && onClick ? onClick : onPress;
  return <Pressable ref={ref} {...rest} onPress={handle} style={(s) => [pressStyle(s as LinkPressState), style]} />;
});

/**
 * Called with a link's href when the pointer rests on it or it takes focus, so the app can start
 * loading the destination before the click. The web shell provides it; elsewhere it is unset.
 */
export const LinkIntent = createContext<((href: string) => void) | null>(null);

/**
 * A pressable surface that is a real link: an <a href> on the web (middle-click, copy link and
 * open-in-new-tab work), router navigation on native, with full hover/press/focus styling.
 */
export function PressableLink({
  href,
  style,
  onPress,
  replace,
  children,
  onHoverIn,
  onFocus,
  ...rest
}: Omit<PressableProps, 'style' | 'onPress'> & {
  readonly href: Href;
  readonly style: (state: LinkPressState) => StyleProp<ViewStyle>;
  readonly onPress?: () => void;
  readonly replace?: boolean;
}) {
  const intent = useContext(LinkIntent);
  const target = typeof href === 'string' ? href : href.pathname;
  return (
    <Link href={href} replace={replace} asChild onPress={onPress}>
      <SlotTarget
        accessibilityRole="link"
        pressStyle={style}
        onHoverIn={(e) => {
          intent?.(target);
          onHoverIn?.(e);
        }}
        onFocus={(e) => {
          intent?.(target);
          onFocus?.(e);
        }}
        {...rest}
      >
        {children}
      </SlotTarget>
    </Link>
  );
}

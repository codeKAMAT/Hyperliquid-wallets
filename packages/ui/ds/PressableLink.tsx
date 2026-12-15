import { type Href, Link } from 'expo-router';
import React, { forwardRef } from 'react';
import { Pressable, type PressableProps, type PressableStateCallbackType, type StyleProp, type ViewStyle } from 'react-native';

/** Pressable state as react-native-web reports it (hover and focus included). */
export type LinkPressState = PressableStateCallbackType & { hovered?: boolean; focused?: boolean };

type SlotTargetProps = Omit<PressableProps, 'style'> & {
  readonly pressStyle: (state: LinkPressState) => StyleProp<ViewStyle>;
  readonly style?: StyleProp<ViewStyle>;
};

/**
 * The child `Link asChild` clones. Link's Slot merges `style` as a plain object, which would
 * erase a Pressable's style *function* (hover, press, focus states). Taking the function as
 * `pressStyle` keeps it out of the merge; the Slot's own style is layered on top.
 */
const SlotTarget = forwardRef<React.ComponentRef<typeof Pressable>, SlotTargetProps>(function SlotTarget({ pressStyle, style, ...rest }, ref) {
  return <Pressable ref={ref} {...rest} style={(s) => [pressStyle(s as LinkPressState), style]} />;
});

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
  ...rest
}: Omit<PressableProps, 'style' | 'onPress'> & {
  readonly href: Href;
  readonly style: (state: LinkPressState) => StyleProp<ViewStyle>;
  readonly onPress?: () => void;
  readonly replace?: boolean;
}) {
  return (
    <Link href={href} replace={replace} asChild onPress={onPress}>
      <SlotTarget accessibilityRole="link" pressStyle={style} {...rest}>
        {children}
      </SlotTarget>
    </Link>
  );
}

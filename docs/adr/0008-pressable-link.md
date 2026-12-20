# 0008. `PressableLink` instead of `Link asChild` around pressables

**Status:** Accepted · December 2026

## Context

Links should be real `<a href>` elements on the web, so that middle-click, "open in new tab", status-bar previews and crawlers work, while keeping `Pressable` hover, focus and press styling. Expo Router's `Link asChild` passes props through a Slot that merges `style` as an object. A `Pressable` whose `style` is a function of `{ hovered, pressed, focused }` lost that function: buttons rendered without backgrounds, and sidebar icons stacked above their labels.

## Decision

[`PressableLink`](../../packages/ui/ds/PressableLink.tsx) renders `<Link asChild>` around an internal `SlotTarget` that receives the style function under a different prop (`pressStyle`), and composes it with whatever the Slot merges in. `Button` uses it whenever it has an `href`. Shell navigation, settings navigation, cards and feed rows use it too.

## Consequences

- Every navigational control is a real link with press-state styling, on the web and on native.
- On the web the slot must also route Link's `onClick` through `onPress`: react-native-web's `Pressable` drops an `onClick` prop, and without it every link reloaded the page. See [0012](0012-motion-and-loading-states.md).
- New code must not use `Link asChild` around a `Pressable` with a style function. The design-system page and this record are the guardrail. A lint rule would be the next step if the team grows.

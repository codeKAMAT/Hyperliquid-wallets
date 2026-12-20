# 0012. Motion and loading states as design-system primitives

**Status:** Accepted · December 2026

## Context

Design review found that the app felt abrupt: pages appeared with no transition, dialogs popped in, and a click briefly showed an empty screen. Three causes:

1. **Every in-app link reloaded the page.** Expo Router's `Link` passes its click handler as `onClick`. react-native-web's `Pressable` spreads its own `onClick` after the rest of its props, which drops Link's handler. `preventDefault` never ran, so the browser followed the `<a href>`. A screencast showed about 350ms of black, then the WebSocket reconnecting.
2. **Lazy routes render nothing while their chunk loads.** In lazy mode, expo-router wraps each route in `Suspense` with a fallback that is `null` in production. A layout's own `SuspenseFallback` export is ignored there.
3. **Skeletons ran a JavaScript animation loop each** and appeared at once, so a fast load flashed grey.

The palette, type scale and tokens were not to change.

## Decision

- **Links:** `PressableLink`'s slot routes Link's `onClick` through `onPress` on the web. Navigation stays in the router: no reload, and the socket stays open. This amends [0008](0008-pressable-link.md).
- **Motion tokens** in [`motion.tsx`](../../packages/ui/motion.tsx):
  - three durations: 150ms for feedback, 220ms for a state change, 320ms for an entrance;
  - one easing curve;
  - opacity and transform only, so nothing triggers layout.
  - Entrances (page, pop, drop, slide-in) are CSS keyframes, which react-native-web compiles to atomic classes through `StyleSheet.create`. Native gets empty styles.
- **Reduced motion:**
  - one shared store reads `prefers-reduced-motion`;
  - the global stylesheet cuts every animation and transition to 1ms when it is set.
- **Skeletons:**
  - pulse in CSS;
  - fade in only after 150ms;
  - keep the shape of what they replace. `DataTable loading` draws rows under the real column header.
- **Routes:**
  - the shell draws a page-shaped placeholder behind every route, which the opaque page covers as soon as it renders;
  - the sidebar's routes load when the browser is idle (not with Save-Data), and any in-app link's route loads on hover or focus. This uses the same lazy `require.context` as the router, so no chunks are added.
- **Feedback:**
  - buttons sink 2% on press;
  - interactive roles ease colour changes over 150ms;
  - focus rings show for keyboard focus only (`:focus-visible`).

## Update: tactile surface craft, interactive charts and SVG schematics (December 2026)

Follow-up polish extended the motion layer without adding external animation libraries or altering colour tokens:

- **Tactile card surfaces:** `SpotlightSurface` in [`motion.tsx`](../../packages/ui/motion.tsx) and CSS custom properties in [`index.html`](../../apps/web/public/index.html) add a subtle top specular bevel and pointer-tracked border spotlight (`requestAnimationFrame` updating `--wake-mx`/`--wake-my` with zero React re-renders per move). `ThemeProvider` sets `data-wake-scheme` so light and dark tokens stay in sync.
- **Gliding indicators and numeric interpolation:** `Tabs` and `Pills` measure tab geometry via `onLayout` and glide a shared indicator across selections. `AnimatedNumber` interpolates numeric transitions in `rAF` (snapping immediately under `prefers-reduced-motion`).
- **Live telemetry and SVG schematics:** `LiveBeacon` and `SignalWave` mark active WebSocket streams; `AreaChart`, `Donut`, `BarChart`, `Heatmap` and `Sparkline` add compositor reveals and live hover readouts; route-local SVG schematics (`HowItWorks`, `AssetClasses`, `Copy`, `Academy`, `Trade` liquidation buffer, `CaseStudy`) illustrate streaming, scaling and risk buffers without inflating `__common`.

## Consequences

- Clicking from Markets to another page used to show 350ms of black and reconnect the socket. Now the next page fades up within about 100ms on a warm route, and the socket stays connected.
- New pages get entrances, skeleton timing and reduced-motion support from `Page`, `Dialog`, `Menu`, `Skeleton` and `DataTable`, with no per-page work.
- The first-visit bundle grew by about 1 KB gzip (521 of 530 KB). The chunk count stayed at 77.
- Entrances use `animation-fill-mode: backwards`. Content is at full opacity once the animation ends, so the axe colour-contrast audits still pass.
- Native keeps its existing `Animated` skeleton and gets no entrances yet. Reanimated layout animations would be the native equivalent.

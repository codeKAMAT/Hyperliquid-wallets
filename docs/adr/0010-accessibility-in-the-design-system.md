# 0010. Accessibility lives in design-system primitives and is audited in CI

**Status:** Accepted · December 2026

## Context

An axe-core audit of every page in both colour schemes found more than 200 violation instances. Nearly all came from a handful of shared patterns:

- Dense rows used an `aria-label` that replaced their visible text, so voice-control users could not say what they saw (WCAG 2.5.3).
- Buttons sat inside clickable rows (nested interactive controls).
- react-native-web drops `aria-checked` when the state is false.
- The native-only `importantForAccessibility` prop does not hide anything on the web.
- Hue-on-tint glyphs and white-on-brand buttons (azure at the time, mocha later) fell under 4.5:1 in dark mode.

## Decision

Fix the patterns once, in the design system, and make regressions fail CI:

- **`VisuallyHidden` and `Spoken`** ([`VisuallyHidden.tsx`](../../packages/ui/ds/VisuallyHidden.tsx)). Controls keep their visible text and add context as hidden text. Dense rows are announced as one sentence, with their visuals hidden.
- **`DataTable` interactive columns** render beside the row's press target instead of inside it.
- **Explicit ARIA states** (`aria-checked`, valid roles on labelled views, lists that only contain list items), and `aria-hidden` for decoration because it works on every platform.
- **AA-checked colour tokens:** `brandSolid` and `downSolid` for fills behind white text, darker buy/sell ink in the light theme, and `inkFor(hue, scheme)` for hue-on-tint glyphs (at least 5.2:1 for every palette hue).
- **[`e2e/a11y.spec.ts`](../../apps/web/e2e/a11y.spec.ts)** audits 46 pages × 2 schemes against WCAG 2.2 AA in CI.

## Consequences

- Zero automated violations, held by CI, and new screens built from the design system inherit the fixes.
- Automated rules catch only part of what matters. Focus order, reduced motion, colour never being the only cue, and screen-reader phrasing are design commitments checked by hand.
- `VisuallyHidden` uses opacity and a 1 px box. It is verified on the web, and native screen-reader behaviour should be checked on devices before relying on it in native-only screens.

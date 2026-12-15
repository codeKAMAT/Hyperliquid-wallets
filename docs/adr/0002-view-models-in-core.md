# 0002. View models in a platform-free core; screens render state

**Status:** Accepted · December 2026

## Context

Display rules are where trading UIs go wrong quietly: how to word "just now" vs "48s ago", when a wallet counts as live or stale, what a rule's chip says vs what a screen reader hears, and whether an alert fires twice after a reconnect. Rules like these are hard to test inside components and easy to duplicate across three platforms.

## Decision

MVVM. Hooks in `packages/core/viewmodels` (`useWalletCardViewModel`, `useSignInViewModel`, `useConnectionViewModel` and others) return display-ready state: labels, tones, accessibility sentences, and actions. They compose pure presenters (`presenters.ts`) that take data and a clock and return strings and tones. Screens in `packages/ui` render what they are given and own only layout.

Stores expose slices through `useSyncExternalStore` selectors, so a row re-renders when its wallet changes and not when another one does. Live updates are coalesced to one render per 100 ms per wallet.

## Consequences

- Presenters are unit-tested with fixed clocks and API-shaped fixtures, with no renderer involved.
- The same view model drives the native card, the web row and the sidebar item, so they cannot disagree.
- Screens stay readable, and a designer can restyle one without touching behaviour.
- View models are a second place to look when debugging a screen. The convention is that if something is formatted, it is formatted in core.

# 0005. The "backend" is an on-device workspace store, and simulated data is labelled

**Status:** Accepted · December 2026

## Context

The portfolio goal was a complete SaaS: sign-up, onboarding, teams, billing, API keys, webhooks, audit log and notifications. It had to run as a static site with no server and no accounts to provision, and no reviewer should mistake simulated data for real data.

## Decision

- Everything a server would store lives in one immutable `WorkspaceState` ([`workspace.tsx`](../../packages/core/saas/workspace.tsx)), changed only through named actions on `WorkspaceStore`. Each meaningful action also appends to the audit log, as a real backend would.
- State persists to device storage with a short write-behind, under a schema `version`. A corrupt or old-version blob is discarded rather than half-loaded (`restoreWorkspace`).
- Seeds are deterministic for a given clock ([`demo.ts`](../../packages/core/saas/demo.ts)), so tests and screenshots are stable.
- **Market and wallet data are always live from Hyperliquid.** Accounts, payments, invites, API endpoints and deliveries are labelled as simulated wherever they appear.

## Consequences

- The whole product works offline from a static deploy, with zero infrastructure.
- Store actions are the seam for a real API. Each one maps to an endpoint, and screens would not change.
- There is no cross-device sync, and clearing site data resets the workspace. That is acceptable for a demo and stated in the UI.

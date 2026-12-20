import type { IconName } from '@wallet-monitor/ui/components';

export interface NavItem {
  readonly label: string;
  readonly icon: IconName;
  /** App-relative path ('/markets'); the shell adds the /app base. */
  readonly path: string;
  /** Active only on an exact match (the dashboard). */
  readonly exact?: boolean;
  readonly badge?: 'alerts' | 'notifications';
  readonly keywords?: string;
}

export interface NavSection {
  readonly title: string;
  readonly items: readonly NavItem[];
}

/**
 * Primary navigation, grouped by job (chunking): watch, trade, research, react, learn, run the
 * workspace. Three items per group at most, so the sidebar scans in one pass.
 */
export const NAV: readonly NavSection[] = [
  {
    title: 'Monitor',
    items: [
      { label: 'Dashboard', icon: 'home', path: '/', exact: true, keywords: 'home overview kpi' },
      { label: 'Live tape', icon: 'bolt', path: '/live', keywords: 'stream trades fills realtime' },
      { label: 'Watchlists', icon: 'bookmark', path: '/watchlists', keywords: 'lists wallets tracked' },
    ],
  },
  {
    title: 'Trade',
    items: [
      { label: 'Trade', icon: 'trade', path: '/trade', keywords: 'terminal order ticket long short leverage stocks perps buy sell' },
      { label: 'Portfolio', icon: 'portfolio', path: '/portfolio', keywords: 'paper account balance positions pnl deposit withdraw statement tax' },
      { label: 'Copy trading', icon: 'copyTrade', path: '/copy', keywords: 'mirror follow leader social' },
    ],
  },
  {
    title: 'Research',
    items: [
      { label: 'Discover', icon: 'explore', path: '/discover', keywords: 'leaderboard top traders whales' },
      { label: 'Markets', icon: 'markets', path: '/markets', keywords: 'perps prices funding open interest' },
      { label: 'Compare', icon: 'compare', path: '/compare', keywords: 'side by side wallets' },
    ],
  },
  {
    title: 'Alerts',
    items: [
      { label: 'Inbox', icon: 'inbox', path: '/alerts', exact: true, badge: 'alerts', keywords: 'alerts fired' },
      { label: 'Rules', icon: 'rules', path: '/alerts/rules', keywords: 'alert rules threshold' },
    ],
  },
  {
    title: 'Learn & earn',
    items: [
      { label: 'Academy', icon: 'school', path: '/learn', keywords: 'course lessons glossary perps leverage funding guide' },
      { label: 'Rewards', icon: 'trophy', path: '/rewards', keywords: 'referral invite affiliate earn' },
    ],
  },
  {
    title: 'Workspace',
    items: [
      { label: 'Reports', icon: 'reports', path: '/reports', keywords: 'export csv pdf schedule' },
      { label: 'Notifications', icon: 'bell', path: '/notifications', badge: 'notifications', keywords: 'activity updates' },
      { label: 'Settings', icon: 'settings', path: '/settings', keywords: 'preferences account' },
    ],
  },
];

export const SETTINGS_NAV: readonly NavSection[] = [
  {
    title: 'Account',
    items: [
      { label: 'Profile', icon: 'person', path: '/settings/profile', keywords: 'name email timezone' },
      { label: 'Security', icon: 'lock', path: '/settings/security', keywords: 'password 2fa two-factor sessions' },
      { label: 'Notifications', icon: 'bell', path: '/settings/notifications', keywords: 'channels slack telegram email routing' },
      { label: 'Appearance', icon: 'palette', path: '/settings/appearance', keywords: 'theme dark light density' },
    ],
  },
  {
    title: 'Workspace',
    items: [
      { label: 'General', icon: 'building', path: '/settings/workspace', keywords: 'workspace name slug' },
      { label: 'Team', icon: 'team', path: '/settings/team', keywords: 'members invite roles' },
      { label: 'Billing', icon: 'card', path: '/settings/billing', keywords: 'plan invoices payment usage' },
      { label: 'Integrations', icon: 'plug', path: '/settings/integrations', keywords: 'slack discord zapier' },
      { label: 'Audit log', icon: 'history', path: '/settings/audit-log', keywords: 'activity events' },
    ],
  },
  {
    title: 'Developers',
    items: [
      { label: 'API keys', icon: 'key', path: '/settings/api-keys', keywords: 'tokens' },
      { label: 'Webhooks', icon: 'link', path: '/settings/webhooks', keywords: 'endpoints deliveries' },
      { label: 'Diagnostics', icon: 'pulse', path: '/settings/diagnostics', keywords: 'performance timings debug' },
    ],
  },
  {
    title: '',
    items: [{ label: 'Danger zone', icon: 'warning', path: '/settings/danger', keywords: 'delete reset' }],
  },
];

export function isActive(item: Pick<NavItem, 'path' | 'exact'>, appPath: string | null): boolean {
  if (appPath === null) return false;
  if (item.exact || item.path === '/') return appPath === item.path;
  return appPath === item.path || appPath.startsWith(`${item.path}/`);
}

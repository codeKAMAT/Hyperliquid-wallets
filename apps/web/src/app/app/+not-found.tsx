import { NotFoundPage } from '@wallet-monitor/ui/pages/ErrorViews';

/** Unmatched URLs under /app render inside the shell, so the sidebar and ⌘K stay available. */
export default function AppNotFound() {
  return <NotFoundPage inApp />;
}

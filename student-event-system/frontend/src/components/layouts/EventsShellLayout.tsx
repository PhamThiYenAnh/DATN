import { useAuthStore } from '@/store/authStore';
import { DnuPortalShell } from './DnuPortalShell';
import { PublicLayout } from './PublicLayout';

export function EventsShellLayout() {
  const isAuthenticated = useAuthStore((s) => Boolean(s.accessToken && s.user));

  if (isAuthenticated) {
    return <DnuPortalShell />;
  }

  return <PublicLayout />;
}

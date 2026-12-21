import { useAuthStore } from '@/store/authStore';
import { DnuPortalShell } from './DnuPortalShell';
import { PublicLayout } from './PublicLayout';

export function EventsShellLayout() {
  const { accessToken, user } = useAuthStore();

  if (accessToken && user) {
    return <DnuPortalShell />;
  }

  return <PublicLayout />;
}

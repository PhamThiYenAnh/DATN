import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { PublicLayout } from '@/components/layouts/PublicLayout';
import { DnuPortalShell } from '@/components/layouts/DnuPortalShell';
import { EventsShellLayout } from '@/components/layouts/EventsShellLayout';
import { RoleGuard } from '@/routes/RoleGuard';
import { NotFoundPage } from '@/routes/NotFoundPage';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { RegisterPage } from '@/features/auth/pages/RegisterPage';
import { ForgotPasswordPage } from '@/features/auth/pages/ForgotPasswordPage';
import { ProfilePage } from '@/features/auth/pages/ProfilePage';
import { EventListPage } from '@/features/events/pages/EventListPage';
import { EventDetailPage } from '@/features/events/pages/EventDetailPage';
import { OrganizerEventsPage } from '@/features/events/pages/OrganizerEventsPage';
import { AdminApprovalsPage } from '@/features/events/pages/AdminApprovalsPage';
import { MyRegistrationsPage } from '@/features/registrations/pages/MyRegistrationsPage';
import { EventRegistrationsPage } from '@/features/registrations/pages/EventRegistrationsPage';
import { CheckInPage } from '@/features/checkin/pages/CheckInPage';
import { LiveDynamicQrPage } from '@/features/checkin/pages/LiveDynamicQrPage';
import { TicketScannerDeskPage } from '@/features/checkin/pages/TicketScannerDeskPage';
import { ScannerAssignedEventsPage } from '@/features/checkin/pages/ScannerAssignedEventsPage';
import { DrlSummaryPage } from '@/features/drl/pages/DrlSummaryPage';
import { CertificatesPage } from '@/features/certificates/pages/CertificatesPage';
import { PublicCertificateVerifyPage } from '@/features/certificates/pages/PublicCertificateVerifyPage';
import { PublicVipTicketPage } from '@/features/vip-guests/pages/PublicVipTicketPage';
import { ScopedEventsPage } from '@/features/event-permissions/pages/ScopedEventsPage';
import { AdminDashboardPage } from '@/features/admin-dashboard/pages/AdminDashboardPage';
import { AdminMasterDataPage } from '@/features/admin-management/pages/AdminMasterDataPage';
import { AdminUsersPage } from '@/features/admin-management/pages/AdminUsersPage';
import { AdminAppealsPage } from '@/features/appeals/pages/AdminAppealsPage';
import { FacultyProfilePage } from '@/features/faculties/pages/FacultyProfilePage';
import { getRoleHomePath, useAuthStore, UserRole } from '@/store/authStore';

const ALL_ROLES: UserRole[] = ['Admin', 'EventManager', 'TicketScanner', 'Student'];

function isPathCompatibleWithRole(role: UserRole, path: string): boolean {
  if (path.startsWith('/admin') && role !== 'Admin') return false;
  if (path.startsWith('/manager') && role !== 'EventManager') return false;
  if (path.startsWith('/scanner') && role !== 'TicketScanner') return false;
  if (path.startsWith('/student') && role !== 'Student') return false;
  return true;
}

function RootRedirect() {
  const { accessToken, user } = useAuthStore();
  if (!accessToken || !user) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={getRoleHomePath(user.role)} replace />;
}

function GuestOnlyRoute() {
  const { accessToken, user } = useAuthStore();
  const location = useLocation();
  if (accessToken && user) {
    const fromLoc = (
      location.state as { from?: { pathname?: string; search?: string; hash?: string } } | null
    )?.from;
    const rawFrom = fromLoc?.pathname
      ? `${fromLoc.pathname}${fromLoc.search ?? ''}${fromLoc.hash ?? ''}`
      : undefined;
    const defaultPath = getRoleHomePath(user.role);
    const isValidFrom =
      rawFrom &&
      rawFrom !== '/' &&
      rawFrom !== '/login' &&
      rawFrom !== '/register' &&
      rawFrom !== '/forgot-password' &&
      isPathCompatibleWithRole(user.role, rawFrom);
    return <Navigate to={isValidFrom ? rawFrom : defaultPath} replace />;
  }
  return <Outlet />;
}

export function AppRoutes() {
  return (
    <Routes>
      {/* Login-First Root Gateway */}
      <Route path="/" element={<RootRedirect />} />

      {/* Full-Screen DNU Auth Routes (Guest-Only) */}
      <Route element={<GuestOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>

      {/* Public PDF Certificate Verification & VIP Digital Invitation Pass (No Login Required) */}
      <Route element={<PublicLayout />}>
        <Route path="/verify/:code" element={<PublicCertificateVerifyPage />} />
        <Route path="/vip-ticket/:code" element={<PublicVipTicketPage />} />
      </Route>

      {/* Shared Per-Event Scoped Workspace (Accessible to ANY authenticated user granted per-event permissions) */}
      <Route element={<RoleGuard allowedRoles={ALL_ROLES} />}>
        <Route path="/scoped-events" element={<DnuPortalShell />}>
          <Route index element={<ScopedEventsPage />} />
          <Route path=":eventId/manage" element={<EventRegistrationsPage />} />
          <Route path=":eventId/live-qr" element={<LiveDynamicQrPage />} />
          <Route path="scan-ticket" element={<TicketScannerDeskPage />} />
        </Route>
      </Route>

      {/* Shared Authenticated Event & Faculty Discovery */}
      <Route element={<RoleGuard allowedRoles={ALL_ROLES} />}>
        <Route element={<EventsShellLayout />}>
          <Route path="/events" element={<EventListPage />} />
          <Route path="/events/:id" element={<EventDetailPage />} />
          <Route path="/faculties/:id" element={<FacultyProfilePage />} />
        </Route>
      </Route>

      {/* 1. Student Portal (/student/*) */}
      <Route element={<RoleGuard allowedRoles={['Student']} />}>
        <Route path="/student" element={<DnuPortalShell />}>
          <Route index element={<Navigate to="registrations" replace />} />
          <Route path="registrations" element={<MyRegistrationsPage />} />
          <Route path="checkin" element={<CheckInPage />} />
          <Route path="drl" element={<DrlSummaryPage />} />
          <Route path="certificates" element={<CertificatesPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>
      </Route>

      {/* 2. TicketScanner Portal (/scanner/*) */}
      <Route element={<RoleGuard allowedRoles={['TicketScanner']} />}>
        <Route path="/scanner" element={<DnuPortalShell />}>
          <Route index element={<TicketScannerDeskPage />} />
          <Route path="events" element={<ScannerAssignedEventsPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>
      </Route>

      {/* 3. EventManager Portal (/manager/*) */}
      <Route element={<RoleGuard allowedRoles={['EventManager']} />}>
        <Route path="/manager" element={<DnuPortalShell />}>
          <Route index element={<AdminDashboardPage />} />
          <Route path="events" element={<OrganizerEventsPage />} />
          <Route path="events/:eventId/registrations" element={<EventRegistrationsPage />} />
          <Route path="events/:eventId/live-qr" element={<LiveDynamicQrPage />} />
          <Route path="scan-ticket" element={<TicketScannerDeskPage />} />
          <Route path="appeals" element={<AdminAppealsPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>
      </Route>

      {/* 4. Admin Portal (/admin/*) */}
      <Route element={<RoleGuard allowedRoles={['Admin']} />}>
        <Route path="/admin" element={<DnuPortalShell />}>
          <Route index element={<AdminDashboardPage />} />
          <Route path="events" element={<OrganizerEventsPage />} />
          <Route path="my-events" element={<Navigate to="/admin/events" replace />} />
          <Route path="events/:eventId/registrations" element={<EventRegistrationsPage />} />
          <Route path="events/:eventId/live-qr" element={<LiveDynamicQrPage />} />
          <Route path="approvals" element={<AdminApprovalsPage />} />
          <Route path="appeals" element={<AdminAppealsPage />} />
          <Route path="scan-ticket" element={<TicketScannerDeskPage />} />
          <Route path="master-data" element={<AdminMasterDataPage />} />
          <Route path="users" element={<AdminUsersPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>
      </Route>

      {/* Fallback */}
      <Route element={<RoleGuard allowedRoles={ALL_ROLES} />}>
        <Route element={<EventsShellLayout />}>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  );
}

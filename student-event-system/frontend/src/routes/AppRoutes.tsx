import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { PublicLayout } from '@/components/layouts/PublicLayout';
import { StudentLayout } from '@/components/layouts/StudentLayout';
import { AdminLayout } from '@/components/layouts/AdminLayout';
import { RoleGuard } from '@/routes/RoleGuard';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { RegisterPage } from '@/features/auth/pages/RegisterPage';
import { ProfilePage } from '@/features/auth/pages/ProfilePage';
import { EventListPage } from '@/features/events/pages/EventListPage';
import { EventDetailPage } from '@/features/events/pages/EventDetailPage';
import { OrganizerEventsPage } from '@/features/events/pages/OrganizerEventsPage';
import { AdminApprovalsPage } from '@/features/events/pages/AdminApprovalsPage';
import { MyRegistrationsPage } from '@/features/registrations/pages/MyRegistrationsPage';
import { EventRegistrationsPage } from '@/features/registrations/pages/EventRegistrationsPage';
import { CheckInPage } from '@/features/checkin/pages/CheckInPage';
import { LiveDynamicQrPage } from '@/features/checkin/pages/LiveDynamicQrPage';
import { OrganizerScanTicketPage } from '@/features/checkin/pages/OrganizerScanTicketPage';
import { DrlSummaryPage } from '@/features/drl/pages/DrlSummaryPage';
import { CertificatesPage } from '@/features/certificates/pages/CertificatesPage';
import { PublicCertificateVerifyPage } from '@/features/certificates/pages/PublicCertificateVerifyPage';
import { AdminDashboardPage } from '@/features/admin-dashboard/pages/AdminDashboardPage';

export function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public Routes */}
        <Route element={<PublicLayout />}>
          <Route index element={<Navigate to="/events" replace />} />
          <Route path="/events" element={<EventListPage />} />
          <Route path="/events/:id" element={<EventDetailPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/verify/:code" element={<PublicCertificateVerifyPage />} />
        </Route>

        {/* Student Portal Routes */}
        <Route element={<RoleGuard allowedRoles={['Student', 'Organizer', 'Admin']} />}>
          <Route path="/student" element={<StudentLayout />}>
            <Route index element={<Navigate to="registrations" replace />} />
            <Route path="registrations" element={<MyRegistrationsPage />} />
            <Route path="checkin" element={<CheckInPage />} />
            <Route path="drl" element={<DrlSummaryPage />} />
            <Route path="certificates" element={<CertificatesPage />} />
            <Route path="profile" element={<ProfilePage />} />
          </Route>
        </Route>

        {/* Organizer & Admin Routes */}
        <Route element={<RoleGuard allowedRoles={['Organizer', 'Admin']} />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminDashboardPage />} />
            <Route path="my-events" element={<OrganizerEventsPage />} />
            <Route path="events/:eventId/registrations" element={<EventRegistrationsPage />} />
            <Route path="events/:eventId/live-qr" element={<LiveDynamicQrPage />} />
            <Route path="scan-ticket" element={<OrganizerScanTicketPage />} />
            <Route element={<RoleGuard allowedRoles={['Admin']} />}>
              <Route path="approvals" element={<AdminApprovalsPage />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/events" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

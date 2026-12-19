import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  Award,
  Bell,
  CalendarDays,
  ClipboardCheck,
  LogOut,
  QrCode,
  Ticket,
  UserCircle2,
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { authApi } from '@/features/auth/api';
import { useNotificationStore } from '@/store/notificationStore';
import axiosClient, { ApiResponse } from '@/api/axiosClient';
import { ENDPOINTS } from '@/api/endpoints';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/formatDate';

const navItems = [
  { to: '/events', label: 'Sự kiện', icon: CalendarDays },
  { to: '/student/registrations', label: 'Vé của tôi', icon: Ticket },
  { to: '/student/checkin', label: 'Điểm danh', icon: QrCode },
  { to: '/student/drl', label: 'Điểm RL', icon: ClipboardCheck },
  { to: '/student/certificates', label: 'Chứng nhận', icon: Award },
  { to: '/student/profile', label: 'Hồ sơ', icon: UserCircle2 },
];

interface ServerNotification {
  id: string;
  title: string;
  content: string;
  isRead: boolean;
  createdAt: string;
  referenceUrl?: string | null;
}

export function StudentLayout() {
  const { user, refreshToken, logout } = useAuthStore();
  const [notifications, setNotifications] = useState<ServerNotification[]>([]);
  const [bellOpen, setBellOpen] = useState(false);
  const localUnread = useNotificationStore((s) => s.unreadCount);

  useEffect(() => {
    axiosClient
      .get<ApiResponse<ServerNotification[]>>(ENDPOINTS.NOTIFICATIONS.MY)
      .then((res) => setNotifications(res.data.data || []))
      .catch(() => {});
  }, []);

  const unreadCount = notifications.filter((n) => !n.isRead).length + localUnread;

  async function handleLogout() {
    if (refreshToken) {
      await authApi.logout(refreshToken).catch(() => {});
    }
    logout();
  }

  async function handleMarkAllRead() {
    await axiosClient.post(ENDPOINTS.NOTIFICATIONS.MARK_ALL_READ).catch(() => {});
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-20 md:pb-0">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link to="/events" className="flex items-center gap-2 font-bold text-brand-700">
            <CalendarDays className="h-6 w-6" />
            <span>UniEvent</span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-brand-50 text-brand-700'
                      : 'text-slate-600 hover:bg-slate-100'
                  )
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="relative flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setBellOpen((o) => !o)}
              className="relative rounded-full p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Thông báo"
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {bellOpen && (
              <div className="absolute right-0 top-12 z-50 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
                <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-sm font-semibold text-slate-900">Thông báo</span>
                  {notifications.some((n) => !n.isRead) && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="text-xs font-medium text-brand-600 hover:underline"
                    >
                      Đánh dấu đã đọc
                    </button>
                  )}
                </div>
                <div className="max-h-72 space-y-2 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-400">Chưa có thông báo mới.</p>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        className={cn(
                          'rounded-lg p-2.5 text-xs',
                          n.isRead ? 'bg-slate-50 text-slate-600' : 'bg-brand-50/70 text-slate-900'
                        )}
                      >
                        <p className="font-semibold">{n.title}</p>
                        <p className="mt-0.5 leading-snug">{n.content}</p>
                        <p className="mt-1 text-[10px] text-slate-400">{formatDateTime(n.createdAt)}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            <Link to="/student/profile" className="hidden text-right text-xs sm:block">
              <p className="font-semibold text-slate-800">{user?.fullName}</p>
              <p className="text-slate-500">Uy tín: {user?.reputationScore ?? 100}/100</p>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              title="Đăng xuất"
              className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>

      {/* Mobile bottom nav optimized for phone browser QR check-in */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-slate-200 bg-white md:hidden">
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium',
                isActive ? 'text-brand-600' : 'text-slate-500'
              )
            }
          >
            <Icon className="h-4 w-4" />
            <span className="truncate">{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

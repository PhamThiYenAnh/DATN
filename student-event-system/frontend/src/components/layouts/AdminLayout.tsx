import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  Activity,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { authApi } from '@/features/auth/api';
import { cn } from '@/utils/cn';

export function AdminLayout() {
  const { user, refreshToken, logout } = useAuthStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isAdmin = user?.role === 'Admin';

  const menuItems = isAdmin
    ? [
        { to: '/admin', label: 'Dashboard Toàn trường', icon: LayoutDashboard, end: true },
        { to: '/admin/approvals', label: 'Duyệt sự kiện (Pending)', icon: CheckCircle2, end: false },
        { to: '/admin/my-events', label: 'Quản lý sự kiện', icon: CalendarPlus, end: false },
        { to: '/admin/scan-ticket', label: 'Quét vé / Điểm danh', icon: QrCode, end: false },
        { to: '/events', label: 'Cổng sự kiện công khai', icon: CalendarDays, end: false },
      ]
    : [
        { to: '/admin', label: 'Dashboard CLB', icon: LayoutDashboard, end: true },
        { to: '/admin/my-events', label: 'Sự kiện của CLB', icon: CalendarPlus, end: false },
        { to: '/admin/scan-ticket', label: 'Quét vé / Điểm danh', icon: QrCode, end: false },
        { to: '/events', label: 'Cổng sự kiện công khai', icon: CalendarDays, end: false },
      ];

  async function handleLogout() {
    if (refreshToken) {
      await authApi.logout(refreshToken).catch(() => {});
    }
    logout();
  }

  return (
    <div className="flex min-h-screen bg-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 flex-col border-r border-slate-200 bg-slate-900 text-slate-100 lg:flex">
        <div className="flex h-16 items-center gap-2 border-b border-slate-800 px-5 font-bold">
          <ShieldCheck className="h-6 w-6 text-indigo-400" />
          <span>{isAdmin ? 'UniEvent Admin' : 'UniEvent Organizer'}</span>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {menuItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                )
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}

          {isAdmin && (
            <a
              href="/hangfire"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-emerald-300 hover:bg-slate-800"
            >
              <Activity className="h-4 w-4" />
              Hangfire Dashboard
            </a>
          )}
        </nav>

        <div className="border-t border-slate-800 p-4 text-xs">
          <p className="font-semibold text-white">{user?.fullName}</p>
          <p className="text-slate-400">
            {user?.role}
            {user?.organizationName ? ` · ${user.organizationName}` : ''}
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 inline-flex items-center gap-1.5 text-rose-400 hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            Đăng xuất
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden">
          <Link to="/admin" className="flex items-center gap-2 font-bold text-slate-900">
            <ShieldCheck className="h-5 w-5 text-brand-600" />
            <span>{isAdmin ? 'Admin' : 'Organizer'}</span>
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="rounded-lg p-2 text-slate-700 hover:bg-slate-100"
              aria-label="Menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </header>

        {mobileMenuOpen && (
          <div className="border-b border-slate-200 bg-slate-900 p-3 text-slate-100 lg:hidden">
            <nav className="space-y-1">
              {menuItems.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium',
                      isActive ? 'bg-indigo-600 text-white' : 'text-slate-300'
                    )
                  }
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </NavLink>
              ))}
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-rose-400"
              >
                <LogOut className="h-4 w-4" />
                Đăng xuất
              </button>
            </nav>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

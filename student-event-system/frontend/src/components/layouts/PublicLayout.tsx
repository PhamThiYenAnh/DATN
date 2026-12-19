import { Link, Outlet } from 'react-router-dom';
import { CalendarDays, LogIn, ShieldCheck, UserCircle2 } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';

export function PublicLayout() {
  const { user, logout } = useAuthStore();

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2 text-lg font-bold text-brand-700">
            <CalendarDays className="h-6 w-6" />
            <span>UniEvent</span>
          </Link>

          <nav className="flex items-center gap-3 text-sm font-medium">
            <Link to="/events" className="text-slate-600 hover:text-brand-600">
              Sự kiện
            </Link>

            {user ? (
              <>
                {user.role === 'Student' ? (
                  <Link
                    to="/student/registrations"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-brand-50 px-3 py-1.5 text-brand-700"
                  >
                    <UserCircle2 className="h-4 w-4" />
                    <span className="hidden sm:inline">{user.fullName}</span>
                  </Link>
                ) : (
                  <Link
                    to="/admin"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-white"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span className="hidden sm:inline">Quản trị</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={logout}
                  className="text-xs text-slate-500 hover:text-rose-600"
                >
                  Đăng xuất
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-white hover:bg-brand-700"
              >
                <LogIn className="h-4 w-4" />
                <span>Đăng nhập</span>
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
        Hệ thống Đăng ký & Quản lý Sự kiện Sinh viên (UniEvent) · ASP.NET Core 8 + PostgreSQL 16 + ReactJS
      </footer>
    </div>
  );
}

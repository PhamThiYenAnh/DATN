import { Link, Outlet, useLocation } from 'react-router-dom';
import { LogIn, ShieldCheck, UserCircle2 } from 'lucide-react';
import { DnuBrandMark } from '@/components/ui/DnuBrandMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { authApi } from '@/features/auth/api';
import { getRoleDisplayLabel, getRoleHomePath, useAuthStore } from '@/store/authStore';

export function PublicLayout() {
  const { user, refreshToken, logout } = useAuthStore();
  const location = useLocation();
  const isVipTicketRoute = location.pathname.startsWith('/vip-ticket/');

  async function handleLogout() {
    try {
      if (refreshToken) {
        await authApi.logout(refreshToken);
      }
    } catch {
      // Clear local auth even if token is expired
    } finally {
      logout();
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF7F4] text-[#181512] transition-colors dark:bg-[#11100E] dark:text-[#FAF6F3]">
      <header className="sticky top-0 z-30 border-b border-[#EFEAE4] bg-white/95 backdrop-blur-md dark:border-[#26221F] dark:bg-[#161412]/95">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2.5">
            <DnuBrandMark size="sm" variant="orange" />
            <div className="leading-tight">
              <p className="text-sm font-extrabold tracking-tight text-[#181512] dark:text-[#FAF6F3]">
                DNU <span className="text-[#F36F21]">UniEvent</span>
              </p>
              <p className="text-[10px] font-medium text-[#7A7068] dark:text-[#9C9289]">
                {isVipTicketRoute
                  ? 'Đại học Đại Nam · Thiệp mời Đại biểu VIP'
                  : 'Đại học Đại Nam · Xác thực Chứng nhận'}
              </p>
            </div>
          </Link>

          <nav className="flex items-center gap-2.5 text-sm font-medium">
            <ThemeToggle />

            {user ? (
              <>
                <Link
                  to={getRoleHomePath(user.role)}
                  className={
                    user.role === 'Student'
                      ? 'inline-flex items-center gap-1.5 rounded-full bg-[#FDEEE3] px-3 py-1.5 text-xs font-semibold text-[#E05A10] dark:bg-[#F36F21]/18 dark:text-[#FF944D]'
                      : 'inline-flex items-center gap-1.5 rounded-full bg-[#181512] px-3 py-1.5 text-xs font-semibold text-white dark:bg-[#F36F21]'
                  }
                >
                  {user.role === 'Student' ? (
                    <UserCircle2 className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">
                    {user.role === 'Student' ? user.fullName : getRoleDisplayLabel(user.role)}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="text-xs font-medium text-[#7A7068] hover:text-rose-600 dark:text-[#9C9289] dark:hover:text-rose-400"
                >
                  Đăng xuất
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#F36F21] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#E05A10]"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>Đăng nhập</span>
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <Outlet />
      </main>

      <footer className="border-t border-[#EFEAE4] bg-white py-5 text-center text-xs text-[#8A8078] dark:border-[#26221F] dark:bg-[#161412] dark:text-[#8E847C]">
        © 2026 DNU UniEvent · Trường Đại học Đại Nam
      </footer>
    </div>
  );
}

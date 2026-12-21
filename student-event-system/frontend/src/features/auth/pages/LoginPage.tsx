import { FormEvent, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Loader2, Lock, LogIn, User } from 'lucide-react';
import { DnuAuthShell } from '@/features/auth/components/DnuAuthShell';
import { authApi } from '@/features/auth/api';
import { getRoleHomePath, useAuthStore, UserRole } from '@/store/authStore';
import { toast } from '@/store/toastStore';

function resolvePostLoginPath(role: UserRole, locationState: unknown): string {
  const fromLoc = (
    locationState as { from?: { pathname?: string; search?: string; hash?: string } } | null
  )?.from;
  const rawFrom = fromLoc?.pathname
    ? `${fromLoc.pathname}${fromLoc.search ?? ''}${fromLoc.hash ?? ''}`
    : undefined;

  const defaultPath = getRoleHomePath(role);
  const isAuthPath =
    !rawFrom ||
    rawFrom === '/' ||
    rawFrom === '/login' ||
    rawFrom === '/register' ||
    rawFrom === '/forgot-password';

  if (isAuthPath) {
    return defaultPath;
  }

  const isRoleCompatible =
    !(rawFrom.startsWith('/admin') && role !== 'Admin') &&
    !(rawFrom.startsWith('/manager') && role !== 'EventManager') &&
    !(rawFrom.startsWith('/scanner') && role !== 'TicketScanner') &&
    !(rawFrom.startsWith('/student') && role !== 'Student');

  return isRoleCompatible ? rawFrom : defaultPath;
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const setAuth = useAuthStore((s) => s.setAuth);
  const errorRef = useRef<HTMLDivElement>(null);

  const [emailOrStudentCode, setEmailOrStudentCode] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const result = await authApi.login({
        emailOrStudentCode: emailOrStudentCode.trim(),
        password,
      });
      setAuth(result.accessToken, result.refreshToken, result.user);
      toast.success(`Chào mừng trở lại, ${result.user.fullName}!`);
      const target = resolvePostLoginPath(result.user.role, location.state);
      navigate(target, { replace: true });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Thông tin đăng nhập chưa chính xác. Vui lòng thử lại.';
      setError(msg);
      toast.error(msg);
      window.requestAnimationFrame(() => {
        errorRef.current?.focus();
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <DnuAuthShell
      title="Đăng nhập"
      subtitle="Đăng nhập bằng Tên tài khoản, MSSV hoặc Email Đại học Đại Nam"
    >
      <div className="space-y-6">
        {error && (
          <div
            ref={errorRef}
            role="alert"
            tabIndex={-1}
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800 focus:outline-none focus:ring-2 focus:ring-rose-400"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="login-identifier"
              className="block text-sm font-semibold text-stone-800"
            >
              Tên đăng nhập, MSSV hoặc Email
            </label>
            <div className="relative">
              <User
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
              />
              <input
                id="login-identifier"
                name="username"
                type="text"
                autoComplete="username"
                required
                disabled={loading}
                placeholder="Nhập tên đăng nhập, MSSV hoặc Email"
                value={emailOrStudentCode}
                onChange={(e) => setEmailOrStudentCode(e.target.value)}
                className="h-12 w-full rounded-xl border border-stone-300 bg-white pl-10 pr-3.5 text-sm text-stone-900 placeholder:text-stone-400 transition-colors focus:border-[#F36F21] focus:outline-none focus:ring-4 focus:ring-[#F36F21]/20 disabled:bg-stone-50"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="login-password"
                className="block text-sm font-semibold text-stone-800"
              >
                Mật khẩu
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-semibold text-[#B84308] underline-offset-4 hover:text-[#DC5912] hover:underline"
              >
                Quên mật khẩu?
              </Link>
            </div>
            <div className="relative">
              <Lock
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
              />
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                disabled={loading}
                placeholder="Nhập mật khẩu"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-12 w-full rounded-xl border border-stone-300 bg-white pl-10 pr-12 text-sm text-stone-900 placeholder:text-stone-400 transition-colors focus:border-[#F36F21] focus:outline-none focus:ring-4 focus:ring-[#F36F21]/20 disabled:bg-stone-50"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                aria-pressed={showPassword}
                className="absolute right-1.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-800"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F36F21] px-5 text-sm font-bold text-white shadow-[0_10px_24px_-6px_rgba(243,111,33,0.45)] transition-all hover:bg-[#DC5912] active:bg-[#B84308] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#F36F21]/30 disabled:cursor-not-allowed disabled:opacity-65"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Đang đăng nhập...
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4" aria-hidden="true" />
                Đăng nhập
              </>
            )}
          </button>
        </form>

        <p className="text-center text-sm text-stone-600">
          Chưa có tài khoản sinh viên?{' '}
          <Link
            to="/register"
            className="font-bold text-[#B84308] underline-offset-4 hover:text-[#DC5912] hover:underline"
          >
            Đăng ký ngay
          </Link>
        </p>
      </div>
    </DnuAuthShell>
  );
}

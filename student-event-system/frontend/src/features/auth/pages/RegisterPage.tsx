import { FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Building2,
  Eye,
  EyeOff,
  IdCard,
  Loader2,
  Lock,
  Mail,
  User,
  UserPlus,
} from 'lucide-react';
import { DnuAuthShell } from '@/features/auth/components/DnuAuthShell';
import { authApi } from '@/features/auth/api';
import { FacultyItem } from '@/features/auth/types';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';

export function RegisterPage() {
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);
  const errorRef = useRef<HTMLDivElement>(null);

  const [faculties, setFaculties] = useState<FacultyItem[]>([]);
  const [studentCode, setStudentCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [facultyId, setFacultyId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    authApi.listFaculties().then(setFaculties).catch(() => {});
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await authApi.register({
        studentCode: studentCode.trim(),
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        facultyId: facultyId || null,
      });
      setAuth(result.accessToken, result.refreshToken, result.user);
      toast.success('Đăng ký tài khoản sinh viên thành công!');
      navigate('/events', { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Đăng ký tài khoản thất bại.';
      setError(msg);
      toast.error(msg);
      window.requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setLoading(false);
    }
  }

  return (
    <DnuAuthShell
      title="Đăng ký Tài khoản Sinh viên"
      subtitle="Khởi tạo hồ sơ sinh viên DNU với 100 điểm uy tín mặc định."
      showcaseTitle="Gia nhập Cộng đồng Sự kiện Năng động Đại học Đại Nam"
    >
      <div className="space-y-5">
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

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="reg-student-code"
                className="block text-sm font-semibold text-stone-800"
              >
                Mã số sinh viên (MSSV)
              </label>
              <div className="relative">
                <IdCard
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
                />
                <input
                  id="reg-student-code"
                  name="studentCode"
                  type="text"
                  autoComplete="username"
                  required
                  value={studentCode}
                  onChange={(e) => setStudentCode(e.target.value)}
                  placeholder="1671020099"
                  className="h-11 w-full rounded-xl border border-stone-300 bg-white pl-9 pr-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-[#F36F21] focus:outline-none focus:ring-4 focus:ring-[#F36F21]/20"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="reg-fullname"
                className="block text-sm font-semibold text-stone-800"
              >
                Họ và tên
              </label>
              <div className="relative">
                <User
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
                />
                <input
                  id="reg-fullname"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nguyễn Văn A"
                  className="h-11 w-full rounded-xl border border-stone-300 bg-white pl-9 pr-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-[#F36F21] focus:outline-none focus:ring-4 focus:ring-[#F36F21]/20"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="reg-faculty"
              className="block text-sm font-semibold text-stone-800"
            >
              Khoa / Viện đào tạo
            </label>
            <div className="relative">
              <Building2
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
              />
              <select
                id="reg-faculty"
                value={facultyId}
                onChange={(e) => setFacultyId(e.target.value)}
                className="h-11 w-full rounded-xl border border-stone-300 bg-white pl-10 pr-3 text-sm text-stone-900 focus:border-[#F36F21] focus:outline-none focus:ring-4 focus:ring-[#F36F21]/20"
              >
                <option value="">-- Chọn Khoa / Viện --</option>
                {faculties.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.code} — {f.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="reg-email"
              className="block text-sm font-semibold text-stone-800"
            >
              Email DNU
            </label>
            <div className="relative">
              <Mail
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
              />
              <input
                id="reg-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="sv99@dainam.edu.vn"
                className="h-11 w-full rounded-xl border border-stone-300 bg-white pl-10 pr-3.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-[#F36F21] focus:outline-none focus:ring-4 focus:ring-[#F36F21]/20"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="reg-password"
              className="block text-sm font-semibold text-stone-800"
            >
              Mật khẩu (tối thiểu 8 ký tự)
            </label>
            <div className="relative">
              <Lock
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
              />
              <input
                id="reg-password"
                name="new-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu an toàn"
                className="h-11 w-full rounded-xl border border-stone-300 bg-white pl-10 pr-12 text-sm text-stone-900 placeholder:text-stone-400 focus:border-[#F36F21] focus:outline-none focus:ring-4 focus:ring-[#F36F21]/20"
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
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#F36F21] px-5 text-sm font-bold text-white shadow-[0_10px_24px_-6px_rgba(243,111,33,0.45)] transition-all hover:bg-[#DC5912] active:bg-[#B84308] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#F36F21]/30 disabled:cursor-not-allowed disabled:opacity-65"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Đang tạo tài khoản...
              </>
            ) : (
              <>
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Tạo tài khoản Sinh viên DNU
              </>
            )}
          </button>
        </form>

        <p className="text-center text-sm text-stone-600">
          Đã có tài khoản?{' '}
          <Link
            to="/login"
            className="font-bold text-[#B84308] underline-offset-4 hover:text-[#DC5912] hover:underline"
          >
            Đăng nhập ngay
          </Link>
        </p>
      </div>
    </DnuAuthShell>
  );
}

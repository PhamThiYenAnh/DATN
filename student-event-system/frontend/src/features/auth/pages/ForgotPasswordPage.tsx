import { FormEvent, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { DnuAuthShell } from '@/features/auth/components/DnuAuthShell';
import { authApi } from '@/features/auth/api';
import { toast } from '@/store/toastStore';

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const errorRef = useRef<HTMLDivElement>(null);

  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reportError(msg: string) {
    setError(msg);
    window.requestAnimationFrame(() => errorRef.current?.focus());
  }

  async function handleSendOtp(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const msg = await authApi.forgotPassword({ email: email.trim() });
      toast.success(msg || 'Đã gửi mã xác nhận khôi phục mật khẩu tới email của bạn.');
      setStep(2);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể gửi mã xác nhận.';
      reportError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 8) {
      reportError('Mật khẩu mới phải có ít nhất 8 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      reportError('Mật khẩu xác nhận không trùng khớp.');
      return;
    }

    setLoading(true);
    try {
      const msg = await authApi.resetPassword({
        email: email.trim(),
        resetCode: resetCode.trim(),
        newPassword,
      });
      toast.success(msg || 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại.');
      navigate('/login', { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Đặt lại mật khẩu thất bại.';
      reportError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <DnuAuthShell
      title={step === 1 ? 'Khôi phục Mật khẩu' : 'Đặt lại Mật khẩu Mới'}
      subtitle={
        step === 1
          ? 'Nhập Email tài khoản DNU để nhận mã xác thực OTP (hiệu lực 15 phút).'
          : `Nhập mã OTP 6 chữ số đã gửi tới ${email} cùng mật khẩu mới.`
      }
      showcaseTitle="Bảo vệ Tài khoản & Lịch sử Điểm rèn luyện An toàn"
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

        {step === 1 ? (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="forgot-email"
                className="block text-sm font-semibold text-stone-800"
              >
                Email tài khoản DNU
              </label>
              <div className="relative">
                <Mail
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
                />
                <input
                  id="forgot-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="sv01@university.edu.vn"
                  className="h-11 w-full rounded-xl border border-stone-300 bg-white pl-10 pr-3.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-[#F36F21] focus:outline-none focus:ring-4 focus:ring-[#F36F21]/20"
                />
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
                  Đang gửi mã OTP...
                </>
              ) : (
                <>
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  Gửi mã xác nhận OTP
                </>
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="forgot-otp"
                className="block text-sm font-semibold text-stone-800"
              >
                Mã OTP 6 chữ số
              </label>
              <div className="relative">
                <KeyRound
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
                />
                <input
                  id="forgot-otp"
                  name="one-time-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder="VD: 123456"
                  className="h-11 w-full rounded-xl border border-stone-300 bg-white pl-10 pr-3.5 font-mono text-sm tracking-widest text-stone-900 placeholder:text-stone-400 focus:border-[#F36F21] focus:outline-none focus:ring-4 focus:ring-[#F36F21]/20"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="forgot-new-password"
                className="block text-sm font-semibold text-stone-800"
              >
                Mật khẩu mới (tối thiểu 8 ký tự)
              </label>
              <div className="relative">
                <Lock
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
                />
                <input
                  id="forgot-new-password"
                  name="new-password"
                  type={showNewPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="h-11 w-full rounded-xl border border-stone-300 bg-white pl-10 pr-12 text-sm text-stone-900 focus:border-[#F36F21] focus:outline-none focus:ring-4 focus:ring-[#F36F21]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  aria-label={showNewPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  aria-pressed={showNewPassword}
                  className="absolute right-1.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-800"
                >
                  {showNewPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="forgot-confirm-password"
                className="block text-sm font-semibold text-stone-800"
              >
                Xác nhận mật khẩu mới
              </label>
              <div className="relative">
                <Lock
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
                />
                <input
                  id="forgot-confirm-password"
                  name="confirm-password"
                  type={showNewPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="h-11 w-full rounded-xl border border-stone-300 bg-white pl-10 pr-3.5 text-sm text-stone-900 focus:border-[#F36F21] focus:outline-none focus:ring-4 focus:ring-[#F36F21]/20"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#F36F21] px-5 text-sm font-bold text-white shadow-[0_10px_24px_-6px_rgba(243,111,33,0.45)] transition-all hover:bg-[#DC5912] active:bg-[#B84308] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Đang đặt lại mật khẩu...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    Xác nhận đặt lại mật khẩu
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setStep(1);
                  setError(null);
                }}
                className="h-11 w-full rounded-xl border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-700 transition-colors hover:bg-stone-50"
              >
                Gửi lại mã cho email khác
              </button>
            </div>
          </form>
        )}

        <p className="text-center text-sm text-stone-600">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 font-bold text-[#B84308] underline-offset-4 hover:text-[#DC5912] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Quay lại trang đăng nhập
          </Link>
        </p>
      </div>
    </DnuAuthShell>
  );
}

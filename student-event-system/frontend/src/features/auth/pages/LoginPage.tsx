import { FormEvent, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogIn, Sparkles } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { authApi } from '@/features/auth/api';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';

const demoAccounts = [
  { label: 'Sinh viên 1', id: 'SV20240001', pass: 'Student@123' },
  { label: 'CLB IT (Organizer)', id: 'organizer.it@university.edu.vn', pass: 'Organizer@123' },
  { label: 'Admin CTSV', id: 'admin@university.edu.vn', pass: 'Admin@123' },
];

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [emailOrStudentCode, setEmailOrStudentCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await authApi.login({ emailOrStudentCode, password });
      setAuth(result.accessToken, result.refreshToken, result.user);
      toast.success(`Chào mừng trở lại, ${result.user.fullName}!`);
      const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
      const defaultPath = result.user.role === 'Student' ? '/student/registrations' : '/admin';
      navigate(from && from !== '/login' ? from : defaultPath, { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Đăng nhập thất bại.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md py-6">
      <Card className="space-y-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Đăng nhập hệ thống</h1>
          <p className="mt-1 text-sm text-slate-500">
            Dùng Email hoặc Mã số sinh viên (MSSV) để đăng nhập.
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Email hoặc MSSV
            </label>
            <input
              type="text"
              required
              value={emailOrStudentCode}
              onChange={(e) => setEmailOrStudentCode(e.target.value)}
              placeholder="SV20240001 hoặc sv01@university.edu.vn"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Mật khẩu</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>

          <Button type="submit" disabled={loading} className="w-full" size="lg">
            <LogIn className="h-4 w-4" />
            {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
          </Button>
        </form>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <Sparkles className="h-3.5 w-3.5 text-brand-600" />
            Điền nhanh tài khoản mẫu (Seed Data):
          </p>
          <div className="flex flex-wrap gap-1.5">
            {demoAccounts.map((acc) => (
              <button
                key={acc.id}
                type="button"
                onClick={() => {
                  setEmailOrStudentCode(acc.id);
                  setPassword(acc.pass);
                }}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-brand-400 hover:text-brand-700"
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>

        <p className="text-center text-sm text-slate-500">
          Chưa có tài khoản sinh viên?{' '}
          <Link to="/register" className="font-medium text-brand-600 hover:underline">
            Đăng ký ngay
          </Link>
        </p>
      </Card>
    </div>
  );
}

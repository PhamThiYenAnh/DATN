import { useEffect, useState } from 'react';
import { Lock, RefreshCw, ShieldCheck, UserCircle2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { authApi } from '@/features/auth/api';
import { AuthUser, useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';

export function ProfilePage() {
  const { user: cachedUser, setUser } = useAuthStore();
  const [profile, setProfile] = useState<AuthUser | null>(cachedUser);
  const [loading, setLoading] = useState(true);

  async function refreshProfile() {
    setLoading(true);
    try {
      const fresh = await authApi.me();
      setProfile(fresh);
      setUser(fresh);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được hồ sơ.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshProfile();
  }, []);

  if (loading && !profile) return <Spinner label="Đang tải hồ sơ..." />;
  if (!profile) return null;

  const isLocked = profile.lockedUntil && new Date(profile.lockedUntil) > new Date();
  const scoreColor =
    profile.reputationScore >= 80
      ? 'bg-emerald-500'
      : profile.reputationScore >= 55
        ? 'bg-amber-500'
        : 'bg-rose-600';

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Hồ sơ cá nhân</h1>
        <Button variant="outline" size="sm" onClick={refreshProfile} disabled={loading}>
          <RefreshCw className="h-3.5 w-3.5" />
          Làm mới
        </Button>
      </div>

      <Card className="space-y-5">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
            <UserCircle2 className="h-8 w-8" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">{profile.fullName}</h2>
              <Badge tone="brand">{profile.role}</Badge>
            </div>
            <p className="text-sm text-slate-500">{profile.email}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs text-slate-500">Mã số sinh viên (MSSV)</p>
            <p className="font-semibold text-slate-900">{profile.studentCode || '—'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Khoa / Viện</p>
            <p className="font-semibold text-slate-900">{profile.facultyName || 'Chưa cập nhật'}</p>
          </div>
          {profile.organizationName && (
            <div className="sm:col-span-2">
              <p className="text-xs text-slate-500">Đơn vị / CLB trực thuộc</p>
              <p className="font-semibold text-slate-900">{profile.organizationName}</p>
            </div>
          )}
        </div>

        <div className="space-y-2 rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-1.5 font-semibold text-slate-800">
              <ShieldCheck className="h-4 w-4 text-brand-600" />
              Điểm uy tín tham gia sự kiện
            </span>
            <span className="text-base font-bold text-slate-900">{profile.reputationScore} / 100</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className={`h-full rounded-full transition-all ${scoreColor}`}
              style={{ width: `${Math.min(100, Math.max(0, profile.reputationScore))}%` }}
            />
          </div>
          <p className="text-xs text-slate-500">
            Vắng mặt không phép (No-Show) bị trừ 15 điểm. Dưới 55 điểm sẽ bị khóa đăng ký sự kiện trong 14 ngày.
          </p>
        </div>

        {isLocked && profile.lockedUntil && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <Lock className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">Tài khoản đang bị tạm khóa quyền đăng ký sự kiện</p>
              <p className="mt-0.5 text-xs">
                Thời điểm mở khóa dự kiến: <strong>{formatDateTime(profile.lockedUntil)}</strong>.
              </p>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

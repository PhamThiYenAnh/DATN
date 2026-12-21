import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import {
  Camera,
  History,
  KeyRound,
  Lock,
  RefreshCw,
  Save,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  UserCircle2,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { authApi } from '@/features/auth/api';
import { FacultyItem, ReputationLogItem, ReputationReasonType } from '@/features/auth/types';
import { AuthUser, getRoleDisplayLabel, useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';

const reasonMeta: Record<ReputationReasonType, { label: string; defaultTone: 'success' | 'danger' | 'brand' }> = {
  AttendedBonus: { label: 'Tham dự đầy đủ', defaultTone: 'success' },
  NoShowPenalty: { label: 'Vắng không phép', defaultTone: 'danger' },
  IncompleteCheckOutPenalty: { label: 'Thiếu điểm danh ra', defaultTone: 'danger' },
  AppealRefund: { label: 'Hoàn điểm khiếu nại', defaultTone: 'success' },
  AdminAdjustment: { label: 'Quản trị viên điều chỉnh', defaultTone: 'brand' },
};

export function ProfilePage() {
  const { user: cachedUser, setUser } = useAuthStore();
  const [profile, setProfile] = useState<AuthUser | null>(cachedUser);
  const [faculties, setFaculties] = useState<FacultyItem[]>([]);
  const [reputationLogs, setReputationLogs] = useState<ReputationLogItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Edit profile form
  const [fullName, setFullName] = useState(cachedUser?.fullName ?? '');
  const [phoneNumber, setPhoneNumber] = useState(cachedUser?.phoneNumber ?? '');
  const [facultyId, setFacultyId] = useState(cachedUser?.facultyId ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Change password form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  async function refreshProfile() {
    setLoading(true);
    try {
      const [fresh, facs] = await Promise.all([authApi.me(), authApi.listFaculties()]);
      setProfile(fresh);
      setUser(fresh);
      setFaculties(facs);
      setFullName(fresh.fullName);
      setPhoneNumber(fresh.phoneNumber ?? '');
      setFacultyId(fresh.facultyId ?? '');
      if (fresh.role === 'Student') {
        try {
          const logs = await authApi.getReputationLogs();
          setReputationLogs(logs);
        } catch {
          setReputationLogs([]);
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được hồ sơ.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshProfile();
  }, []);

  async function handleAvatarChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const updated = await authApi.uploadAvatar(file);
      setProfile(updated);
      setUser(updated);
      toast.success('Đã cập nhật ảnh đại diện thành công.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Tải ảnh đại diện thất bại.');
    } finally {
      setUploadingAvatar(false);
      e.target.value = '';
    }
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await authApi.updateProfile({
        fullName,
        phoneNumber: phoneNumber.trim() || null,
        facultyId: facultyId || null,
      });
      setProfile(updated);
      setUser(updated);
      toast.success('Cập nhật thông tin cá nhân thành công.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể cập nhật thông tin cá nhân.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error('Mật khẩu mới phải có ít nhất 8 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Mật khẩu xác nhận không trùng khớp.');
      return;
    }

    setChangingPassword(true);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      toast.success('Đổi mật khẩu thành công! Các phiên đăng nhập cũ đã bị thu hồi.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Đổi mật khẩu thất bại.');
    } finally {
      setChangingPassword(false);
    }
  }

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
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#181512] dark:text-[#FAF6F3]">Hồ sơ cá nhân & Bảo mật</h1>
          <p className="text-sm text-[#7A7068] dark:text-[#9C9289]">
            Cập nhật thông tin tài khoản, ảnh đại diện và đổi mật khẩu.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void refreshProfile()} disabled={loading}>
          <RefreshCw className="h-3.5 w-3.5" />
          Làm mới
        </Button>
      </div>

      {/* Overview & Avatar */}
      <Card className="space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="relative h-16 w-16 shrink-0">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.fullName}
                  className="h-16 w-16 rounded-2xl object-cover ring-2 ring-brand-100"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
                  <UserCircle2 className="h-9 w-9" />
                </div>
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-[#181512] dark:text-[#FAF6F3]">{profile.fullName}</h2>
                <Badge tone="brand">{getRoleDisplayLabel(profile.role)}</Badge>
                {profile.studentCode && (
                  <Badge tone="neutral">{profile.studentCode}</Badge>
                )}
              </div>
              <p className="text-sm text-[#7A7068] dark:text-[#9C9289]">{profile.email}</p>
              {profile.facultyName && (
                <p className="text-xs font-medium text-brand-700 dark:text-brand-400">{profile.facultyName}</p>
              )}
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#E2DAD1] bg-white px-3.5 py-2 text-xs font-semibold text-[#3F3832] hover:bg-[#FAF7F4] dark:border-[#38322D] dark:text-[#D5CCC4] dark:hover:bg-[#221F1C] dark:bg-[#161412]">
            <Camera className="h-4 w-4 text-brand-600" />
            {uploadingAvatar ? 'Đang tải ảnh...' : 'Đổi ảnh đại diện'}
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp"
              disabled={uploadingAvatar}
              className="hidden"
              onChange={handleAvatarChange}
            />
          </label>
        </div>

        {profile.role === 'Student' && (
          <div className="space-y-2 rounded-xl border border-[#EFEAE4] p-4 dark:border-[#2B2623]">
            <div className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-1.5 font-semibold text-[#2E2924] dark:text-[#E4DDD7]">
                <ShieldCheck className="h-4 w-4 text-brand-600" />
                Điểm uy tín tham gia sự kiện
              </span>
              <span className="text-base font-bold text-[#181512] dark:text-[#FAF6F3]">{profile.reputationScore} / 100</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFEAE4] dark:bg-[#2B2623]">
              <div
                className={`h-full rounded-full transition-all ${scoreColor}`}
                style={{ width: `${Math.min(100, Math.max(0, profile.reputationScore))}%` }}
              />
            </div>
            <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">
              Tham dự đầy đủ cộng +5 điểm (tối đa 100). Vắng không phép trừ 15 điểm, thiếu điểm danh ra cuối giờ trừ 10 điểm. Dưới 55 điểm sẽ bị khóa đăng ký 14 ngày.
            </p>
          </div>
        )}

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

      {/* Reputation Ledger Timeline for Student */}
      {profile.role === 'Student' && (
        <Card className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-bold text-[#181512] dark:text-[#FAF6F3]">
              <History className="h-4 w-4 text-brand-600" />
              Sổ cái Lịch sử Điểm Uy tín
            </h3>
            <span className="text-xs text-[#7A7068] dark:text-[#9C9289]">{reputationLogs.length} biến động</span>
          </div>

          {reputationLogs.length === 0 ? (
            <p className="rounded-xl bg-[#F7F4F0] p-4 text-center text-xs text-[#7A7068] dark:bg-[#211E1B] dark:text-[#9C9289]">
              Chưa có lịch sử cộng/trừ điểm uy tín. Tham dự đầy đủ sự kiện sẽ được cộng +5 điểm hồi phục.
            </p>
          ) : (
            <div className="space-y-2.5">
              {reputationLogs.map((log) => {
                const isPositive = log.delta >= 0;
                const meta = reasonMeta[log.reasonType] ?? {
                  label: log.reasonType,
                  defaultTone: isPositive ? 'success' : 'danger',
                };
                const badgeTone = isPositive ? 'success' : 'danger';
                const deltaText = `${isPositive ? '+' : ''}${log.delta}`;

                return (
                  <div
                    key={log.id}
                    className="flex flex-col gap-2 rounded-xl border border-[#EFEAE4] bg-[#FAF7F4] p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-[#2B2623] dark:bg-[#211E1B]/80"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={badgeTone}>
                          <span className="inline-flex items-center gap-1">
                            {isPositive ? (
                              <TrendingUp className="h-3 w-3" />
                            ) : (
                              <TrendingDown className="h-3 w-3" />
                            )}
                            {deltaText} {meta.label}
                          </span>
                        </Badge>
                        <span className="text-xs text-[#8A8078] dark:text-[#8E847C]">{formatDateTime(log.createdAt)}</span>
                      </div>
                      {log.eventTitle && (
                        <p className="text-xs font-semibold text-[#2E2924] dark:text-[#E4DDD7]">{log.eventTitle}</p>
                      )}
                      <p className="text-xs text-[#5C534D] dark:text-[#C7BEB6]">{log.note}</p>
                    </div>
                    <div className="shrink-0 text-left sm:text-right">
                      <p className="text-[11px] text-[#8A8078] dark:text-[#8E847C]">Điểm sau biến động</p>
                      <p className="text-sm font-bold text-[#181512] dark:text-[#FAF6F3]">{log.scoreAfter} / 100</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* Edit Personal Info Form */}
      <Card>
        <h3 className="mb-4 text-base font-bold text-[#181512] dark:text-[#FAF6F3]">Thông tin cá nhân</h3>
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">Họ và tên *</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-[#E2DAD1] px-3 py-2 text-sm focus:border-brand-500 focus:outline-none dark:border-[#38322D]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">Số điện thoại</label>
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="VD: 0901234567"
                className="w-full rounded-lg border border-[#E2DAD1] px-3 py-2 text-sm focus:border-brand-500 focus:outline-none dark:border-[#38322D]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">Khoa / Viện</label>
              <select
                value={facultyId}
                onChange={(e) => setFacultyId(e.target.value)}
                className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none dark:border-[#38322D] dark:bg-[#161412]"
              >
                <option value="">-- Không chọn / Chưa phân khoa --</option>
                {faculties.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.code} — {f.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={savingProfile}>
              <Save className="h-4 w-4" />
              {savingProfile ? 'Đang lưu...' : 'Lưu thông tin'}
            </Button>
          </div>
        </form>
      </Card>

      {/* Change Password Form */}
      <Card>
        <h3 className="mb-4 flex items-center gap-2 text-base font-bold text-[#181512] dark:text-[#FAF6F3]">
          <KeyRound className="h-4 w-4 text-brand-600" />
          Đổi mật khẩu
        </h3>
        <form onSubmit={handleChangePassword} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">Mật khẩu hiện tại *</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-lg border border-[#E2DAD1] px-3 py-2 text-sm focus:border-brand-500 focus:outline-none dark:border-[#38322D]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">Mật khẩu mới (≥ 8 ký tự) *</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-[#E2DAD1] px-3 py-2 text-sm focus:border-brand-500 focus:outline-none dark:border-[#38322D]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">Xác nhận mật khẩu mới *</label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-lg border border-[#E2DAD1] px-3 py-2 text-sm focus:border-brand-500 focus:outline-none dark:border-[#38322D]"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="secondary" disabled={changingPassword}>
              <KeyRound className="h-4 w-4" />
              {changingPassword ? 'Đang cập nhật...' : 'Đổi mật khẩu'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

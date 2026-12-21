import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  ArrowDownCircle,
  ArrowLeft,
  BarChart3,
  Crown,
  Download,
  Filter,
  MessageSquareText,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SkeletonRow } from '@/components/ui/Skeleton';
import { Spinner } from '@/components/ui/Spinner';
import { certificatesApi } from '@/features/certificates/api';
import { EventFeedbackAnalytics } from '@/features/certificates/types';
import { checkInApi } from '@/features/checkin/api';
import { SuspiciousCheckInAttemptType, SuspiciousCheckInLogItem } from '@/features/checkin/types';
import { drlApi } from '@/features/drl/api';
import { eventPermissionsApi } from '@/features/event-permissions/api';
import { EventPermissionsTab } from '@/features/event-permissions/components/EventPermissionsTab';
import {
  EventPermissionFlag,
  EventPermissionsOverview,
  hasEventPermission,
} from '@/features/event-permissions/types';
import { registrationsApi } from '@/features/registrations/api';
import {
  EventParticipantItem,
  EventRegistrationsSummary,
  RegistrationStatus,
} from '@/features/registrations/types';
import { vipGuestsApi } from '@/features/vip-guests/api';
import { EventVipGuestsTab } from '@/features/vip-guests/components/EventVipGuestsTab';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/formatDate';
import { useDebounce } from '@/utils/useDebounce';

type ManageTab = 'participants' | 'vip' | 'permissions' | 'feedbacks' | 'suspicious';

const suspiciousAttemptLabels: Record<SuspiciousCheckInAttemptType, string> = {
  DeviceSharedAttempt: 'Quét hộ cùng thiết bị',
  OutOfGpsRadius: 'Ngoài bán kính GPS',
  LowGpsAccuracy: 'Sai số GPS quá cao',
};

const statusTone: Record<RegistrationStatus, 'success' | 'warning' | 'neutral' | 'brand' | 'danger'> = {
  Confirmed: 'success',
  Waitlisted: 'warning',
  Cancelled: 'neutral',
  Attended: 'brand',
  NoShow: 'danger',
  Excused: 'brand',
};

const statusLabel: Record<RegistrationStatus, string> = {
  Confirmed: 'Chính thức',
  Waitlisted: 'Danh sách chờ',
  Cancelled: 'Đã hủy',
  Attended: 'Đã tham dự',
  NoShow: 'Vắng mặt',
  Excused: 'Vắng có phép',
};

const statusOptions: Array<{ value: 'ALL' | RegistrationStatus; label: string }> = [
  { value: 'ALL', label: 'Tất cả trạng thái' },
  { value: 'Confirmed', label: 'Chính thức' },
  { value: 'Waitlisted', label: 'Danh sách chờ' },
  { value: 'Attended', label: 'Đã tham dự' },
  { value: 'NoShow', label: 'Vắng mặt' },
  { value: 'Excused', label: 'Vắng có phép' },
  { value: 'Cancelled', label: 'Đã hủy' },
];

const surveyQuestionTitles: Record<string, string> = {
  organizationQuality: 'Đánh giá công tác tổ chức',
  wouldRecommend: 'Sẵn sàng giới thiệu cho bạn bè',
};

export function EventRegistrationsPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const isScopedRoute = location.pathname.startsWith('/scoped-events');
  const isAdmin = user?.role === 'Admin';
  const routePrefix = isAdmin ? '/admin' : '/manager';
  const backPath = isScopedRoute ? '/scoped-events' : `${routePrefix}/events`;
  const liveQrPath = isScopedRoute
    ? `/scoped-events/${eventId}/live-qr`
    : `${routePrefix}/events/${eventId}/live-qr`;

  const [permOverview, setPermOverview] = useState<EventPermissionsOverview | null>(null);
  const [loadingPerms, setLoadingPerms] = useState(true);
  const [activeTab, setActiveTab] = useState<ManageTab>('participants');

  const [summary, setSummary] = useState<EventRegistrationsSummary | null>(null);
  const [vipStats, setVipStats] = useState<{ vipCapacity: number; occupiedVipCount: number } | null>(
    null
  );
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [statusFilter, setStatusFilter] = useState<'ALL' | RegistrationStatus>('ALL');
  const [loading, setLoading] = useState(true);

  // Student VIP Upgrade Modal
  const [upgradeTarget, setUpgradeTarget] = useState<EventParticipantItem | null>(null);
  const [upgradeSeatLabel, setUpgradeSeatLabel] = useState('VIP-SV01');
  const [updatingTierId, setUpdatingTierId] = useState<string | null>(null);

  const [analytics, setAnalytics] = useState<EventFeedbackAnalytics | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [starFilter, setStarFilter] = useState<number>(0);

  const [suspiciousLogs, setSuspiciousLogs] = useState<SuspiciousCheckInLogItem[]>([]);
  const [loadingSuspicious, setLoadingSuspicious] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  const effectivePerms: EventPermissionFlag[] = permOverview?.myEffectivePermissions ?? [];
  const canViewParticipants =
    isAdmin ||
    hasEventPermission(effectivePerms, 'ManageRegistrationsAndAppeals') ||
    hasEventPermission(effectivePerms, 'ManageVip');
  const canManageVip = isAdmin || hasEventPermission(effectivePerms, 'ManageVip');
  const canViewPermissionsTab =
    isAdmin ||
    Boolean(permOverview && permOverview.manager.userId === user?.id) ||
    hasEventPermission(effectivePerms, 'ManagePermissions');
  const canManageRegAndAppeals =
    isAdmin || hasEventPermission(effectivePerms, 'ManageRegistrationsAndAppeals');
  const canProjectLiveQr = isAdmin || hasEventPermission(effectivePerms, 'ProjectLiveQr');

  // Load per-event permissions first so tabs & actions adapt immediately
  useEffect(() => {
    if (!eventId) return;
    setLoadingPerms(true);
    eventPermissionsApi
      .getEventPermissions(eventId)
      .then((res) => {
        setPermOverview(res);
      })
      .catch(() => {
        setPermOverview(null);
      })
      .finally(() => setLoadingPerms(false));
  }, [eventId]);

  // Ensure activeTab switches to an authorized tab if user doesn't have access to current one
  useEffect(() => {
    if (loadingPerms || !permOverview) return;
    if (activeTab === 'participants' && !canViewParticipants) {
      if (canManageVip) setActiveTab('vip');
      else if (canViewPermissionsTab) setActiveTab('permissions');
    } else if (activeTab === 'vip' && !canManageVip) {
      if (canViewParticipants) setActiveTab('participants');
      else if (canViewPermissionsTab) setActiveTab('permissions');
    } else if (activeTab === 'permissions' && !canViewPermissionsTab) {
      if (canViewParticipants) setActiveTab('participants');
      else if (canManageVip) setActiveTab('vip');
    } else if ((activeTab === 'feedbacks' || activeTab === 'suspicious') && !canManageRegAndAppeals) {
      if (canViewParticipants) setActiveTab('participants');
      else if (canManageVip) setActiveTab('vip');
    }
  }, [
    loadingPerms,
    permOverview,
    activeTab,
    canViewParticipants,
    canManageVip,
    canViewPermissionsTab,
    canManageRegAndAppeals,
  ]);

  async function handleExportExcel() {
    if (!eventId) return;
    setExportingExcel(true);
    try {
      const safeTitle = (summary?.eventTitle || permOverview?.eventTitle || 'SuKien').slice(0, 30);
      await drlApi.downloadEventExcel(eventId, `DRL_${safeTitle}.xlsx`);
      toast.success('Đã tải xuống tệp Excel ĐRL (kèm trang tính Đại biểu & Khách VIP).');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không xuất được Excel ĐRL.');
    } finally {
      setExportingExcel(false);
    }
  }

  const loadRegistrations = useCallback(async () => {
    if (!eventId || loadingPerms || !canViewParticipants) {
      if (!loadingPerms) setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await registrationsApi.getEventRegistrations(
        eventId,
        debouncedSearch.trim() || undefined
      );
      setSummary(data);
      if (data.vipCapacity != null) {
        setVipStats({
          vipCapacity: data.vipCapacity,
          occupiedVipCount: data.vipOccupiedCount ?? 0,
        });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được danh sách.');
    } finally {
      setLoading(false);
    }
  }, [eventId, debouncedSearch, loadingPerms, canViewParticipants]);

  useEffect(() => {
    void loadRegistrations();
  }, [loadRegistrations]);

  const loadAnalytics = useCallback(async () => {
    if (!eventId || !canManageRegAndAppeals) return;
    setLoadingAnalytics(true);
    try {
      setAnalytics(await certificatesApi.getEventFeedbackAnalytics(eventId));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được dữ liệu khảo sát.');
    } finally {
      setLoadingAnalytics(false);
    }
  }, [eventId, canManageRegAndAppeals]);

  const loadSuspiciousLogs = useCallback(async () => {
    if (!eventId || loadingPerms || !canManageRegAndAppeals) return;
    setLoadingSuspicious(true);
    try {
      setSuspiciousLogs(await checkInApi.getSuspiciousCheckIns(eventId));
    } catch {
      setSuspiciousLogs([]);
    } finally {
      setLoadingSuspicious(false);
    }
  }, [eventId, loadingPerms, canManageRegAndAppeals]);

  useEffect(() => {
    void loadSuspiciousLogs();
  }, [loadSuspiciousLogs]);

  useEffect(() => {
    if (activeTab === 'feedbacks' && !analytics && !loadingAnalytics && canManageRegAndAppeals) {
      void loadAnalytics();
    }
  }, [activeTab, analytics, loadingAnalytics, loadAnalytics, canManageRegAndAppeals]);

  function openUpgradeModal(participant: EventParticipantItem) {
    setUpgradeTarget(participant);
    setUpgradeSeatLabel(participant.seatLabel || 'VIP-SV01');
  }

  async function handleConfirmUpgradeVip(e: FormEvent) {
    e.preventDefault();
    if (!upgradeTarget) return;
    setUpdatingTierId(upgradeTarget.registrationId);
    try {
      await vipGuestsApi.updateRegistrationTier(upgradeTarget.registrationId, {
        tier: 'Vip',
        seatLabel: upgradeSeatLabel.trim() || 'VIP-SV',
      });
      toast.success(
        `Đã nâng hạng vé của ${upgradeTarget.fullName} lên ★ VIP (${upgradeSeatLabel.trim() || 'VIP-SV'}).`
      );
      setUpgradeTarget(null);
      await loadRegistrations();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Nâng hạng VIP thất bại.');
    } finally {
      setUpdatingTierId(null);
    }
  }

  async function handleDowngradeStandard(participant: EventParticipantItem) {
    setUpdatingTierId(participant.registrationId);
    try {
      await vipGuestsApi.updateRegistrationTier(participant.registrationId, {
        tier: 'Standard',
        seatLabel: null,
      });
      toast.success(`Đã chuyển vé của ${participant.fullName} về hạng Phổ thông.`);
      await loadRegistrations();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể chuyển về hạng Phổ thông.');
    } finally {
      setUpdatingTierId(null);
    }
  }

  const filteredParticipants = useMemo(() => {
    if (!summary) return [];
    return summary.participants.filter((p) => {
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      return true;
    });
  }, [summary, statusFilter]);

  const filteredFeedbacks = useMemo(() => {
    if (!analytics) return [];
    if (starFilter === 0) return analytics.feedbacks;
    return analytics.feedbacks.filter((f) => f.rating === starFilter);
  }, [analytics, starFilter]);

  const hasFilters = Boolean(search || statusFilter !== 'ALL');
  const displayTitle = summary?.eventTitle || permOverview?.eventTitle || '';
  const displayedVipOccupied = vipStats?.occupiedVipCount ?? summary?.vipOccupiedCount ?? 0;
  const displayedVipCapacity = vipStats?.vipCapacity ?? summary?.vipCapacity ?? 0;

  return (
    <div className="space-y-5">
      {/* Contextual Back Link + Event Header + Permission-Gated Primary/Secondary Actions */}
      <div className="space-y-3">
        <Link
          to={backPath}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B615A] transition-colors hover:text-[#E05A10] dark:text-[#A89E96] dark:hover:text-[#FF944D]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isScopedRoute ? 'Quay lại Sự kiện được phân quyền' : 'Quay lại danh sách sự kiện'}</span>
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-[#181512] dark:text-white">
              Quản lý Sự kiện {displayTitle ? `— ${displayTitle}` : ''}
            </h1>
            <p className="mt-0.5 text-sm text-[#7A7068] dark:text-[#9C9289]">
              Trung tâm điều hành tập trung: Danh sách sinh viên, Khách VIP & Đại biểu, Phân quyền cô lập theo sự kiện, Khảo sát và Chống điểm danh hộ.
            </p>
          </div>

          {eventId && (
            <div className="flex flex-wrap items-center gap-2">
              {canManageRegAndAppeals && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={exportingExcel}
                  onClick={() => void handleExportExcel()}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {exportingExcel ? 'Đang xuất...' : 'Xuất Excel ĐRL'}
                </Button>
              )}
              {canProjectLiveQr && (
                <Link to={liveQrPath}>
                  <Button size="sm">
                    <QrCode className="h-4 w-4" aria-hidden="true" />
                    Màn hình Chiếu QR động
                  </Button>
                </Link>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Dynamic Permission-Aware Management Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#EFEAE4] pb-2 dark:border-[#2B2623]">
        {canViewParticipants && (
          <button
            type="button"
            onClick={() => setActiveTab('participants')}
            className={cn(
              'inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
              activeTab === 'participants'
                ? 'bg-brand-600 text-white'
                : 'text-[#5C534D] hover:bg-[#F3EFEA] dark:text-[#C7BEB6] dark:hover:bg-[#272320]'
            )}
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            Danh sách Tham dự
          </button>
        )}

        {canManageVip && (
          <button
            type="button"
            onClick={() => setActiveTab('vip')}
            className={cn(
              'inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
              activeTab === 'vip'
                ? 'bg-amber-600 text-white'
                : 'text-[#5C534D] hover:bg-amber-50 hover:text-amber-900 dark:text-[#C7BEB6] dark:hover:bg-amber-500/15 dark:hover:text-amber-200'
            )}
          >
            <Crown className="h-4 w-4" aria-hidden="true" />
            ★ Khách VIP & Đại biểu
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums',
                activeTab === 'vip'
                  ? 'bg-white/25 text-white'
                  : 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200'
              )}
            >
              {displayedVipOccupied}/{displayedVipCapacity}
            </span>
          </button>
        )}

        {canViewPermissionsTab && (
          <button
            type="button"
            onClick={() => setActiveTab('permissions')}
            className={cn(
              'inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
              activeTab === 'permissions'
                ? 'bg-[#181512] text-white dark:bg-[#F36F21]'
                : 'text-[#5C534D] hover:bg-[#F3EFEA] dark:text-[#C7BEB6] dark:hover:bg-[#272320]'
            )}
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Phân quyền Sự kiện
          </button>
        )}

        {canManageRegAndAppeals && (
          <button
            type="button"
            onClick={() => setActiveTab('feedbacks')}
            className={cn(
              'inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
              activeTab === 'feedbacks'
                ? 'bg-brand-600 text-white'
                : 'text-[#5C534D] hover:bg-[#F3EFEA] dark:text-[#C7BEB6] dark:hover:bg-[#272320]'
            )}
          >
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
            Khảo sát & Đánh giá
          </button>
        )}

        {canManageRegAndAppeals && (
          <button
            type="button"
            onClick={() => {
              setActiveTab('suspicious');
              void loadSuspiciousLogs();
            }}
            className={cn(
              'inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
              activeTab === 'suspicious'
                ? 'bg-rose-600 text-white'
                : 'text-[#5C534D] hover:bg-[#F3EFEA] dark:text-[#C7BEB6] dark:hover:bg-[#272320]'
            )}
          >
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            Cảnh báo Gian lận
            {suspiciousLogs.length > 0 && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[11px] font-bold',
                  activeTab === 'suspicious' ? 'bg-white text-rose-700' : 'bg-rose-600 text-white'
                )}
              >
                {suspiciousLogs.length}
              </span>
            )}
          </button>
        )}
      </div>

      {/* TAB 1: PARTICIPANTS */}
      {activeTab === 'participants' && canViewParticipants && (
        <div className="space-y-4">
          {summary && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <Card className="p-3.5">
                <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Sức chứa SV</p>
                <p className="mt-1 text-xl font-bold text-[#181512] dark:text-[#FAF6F3]">
                  {summary.maxCapacity}
                </p>
              </Card>
              <Card className="p-3.5">
                <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Chính thức</p>
                <p className="mt-1 text-xl font-bold text-emerald-600">{summary.confirmedCount}</p>
              </Card>
              <Card className="p-3.5">
                <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Danh sách chờ</p>
                <p className="mt-1 text-xl font-bold text-amber-600">{summary.waitlistedCount}</p>
              </Card>
              <Card className="p-3.5">
                <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Đã tham dự</p>
                <p className="mt-1 text-xl font-bold text-brand-600">{summary.attendedCount}</p>
              </Card>
              <Card className="p-3.5">
                <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Vắng mặt</p>
                <p className="mt-1 text-xl font-bold text-rose-600">{summary.noShowCount}</p>
              </Card>
            </div>
          )}

          <Card className="space-y-3 p-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="relative md:col-span-2">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8A8078] dark:text-[#8E847C]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm theo MSSV, Họ tên hoặc Mã vé..."
                  className="w-full rounded-xl border border-[#E2DAD1] bg-white py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 dark:border-[#38322D] dark:bg-[#161412]"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | RegistrationStatus)}
                aria-label="Lọc theo trạng thái đăng ký"
                className="rounded-xl border border-[#E2DAD1] bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none dark:border-[#38322D] dark:bg-[#161412]"
              >
                {statusOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {hasFilters && summary && (
              <div className="flex items-center justify-between text-xs text-[#7A7068] dark:text-[#9C9289]">
                <span className="inline-flex items-center gap-1">
                  <Filter className="h-3.5 w-3.5" />
                  Đang hiển thị {filteredParticipants.length}/{summary.participants.length} sinh viên
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('ALL');
                  }}
                  className="font-medium text-brand-600 hover:underline"
                >
                  Xóa bộ lọc
                </button>
              </div>
            )}
          </Card>

          {loading ? (
            <SkeletonRow variant="table" columns={canManageVip ? 7 : 6} count={5} />
          ) : !summary || filteredParticipants.length === 0 ? (
            <Card className="text-center text-sm text-[#7A7068] dark:text-[#9C9289]">
              <Users className="mx-auto mb-2 h-6 w-6 text-[#8A8078] dark:text-[#8E847C]" />
              Chưa có sinh viên đăng ký phù hợp với bộ lọc.
            </Card>
          ) : (
            <Card className="overflow-x-auto p-0">
              <table className="min-w-full divide-y divide-[#EFEAE4] text-left text-sm dark:divide-[#2B2623]">
                <thead className="bg-[#F7F4F0] text-xs uppercase text-[#7A7068] dark:bg-[#211E1B] dark:text-[#9C9289]">
                  <tr>
                    <th className="px-4 py-3">MSSV</th>
                    <th className="px-4 py-3">Họ tên / Khoa</th>
                    <th className="px-4 py-3">Mã vé</th>
                    <th className="px-4 py-3">Hạng vé</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3">Điểm danh vào / ra</th>
                    {canManageVip && <th className="px-4 py-3 text-right">Hạng VIP</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE4] dark:divide-[#2B2623]">
                  {filteredParticipants.map((p) => {
                    const isVip = p.tier === 'Vip';
                    const canToggleTier = p.status === 'Confirmed' || p.status === 'Attended';
                    const isBusy = updatingTierId === p.registrationId;
                    return (
                      <tr key={p.registrationId} className="hover:bg-[#FAF7F4] dark:hover:bg-[#221F1C]">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-[#181512] dark:text-white">
                          {p.studentCode || '—'}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#181512] dark:text-white">{p.fullName}</p>
                          <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">
                            {p.facultyName || p.email}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-[#5C534D] dark:text-[#C7BEB6]">
                          {p.ticketCode || '—'}
                        </td>
                        <td className="px-4 py-3">
                          {isVip ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
                              <Crown className="h-3 w-3" aria-hidden="true" />
                              ★ VIP{p.seatLabel ? ` · ${p.seatLabel}` : ''}
                            </span>
                          ) : (
                            <Badge tone="neutral">Phổ thông</Badge>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={statusTone[p.status]}>{statusLabel[p.status]}</Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#5C534D] dark:text-[#C7BEB6]">
                          {p.checkInTime ? formatDateTime(p.checkInTime) : 'Chưa điểm danh'}
                          {p.checkOutTime ? ` → ${formatDateTime(p.checkOutTime)}` : ''}
                        </td>
                        {canManageVip && (
                          <td className="px-4 py-3 text-right">
                            {canToggleTier ? (
                              isVip ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() => void handleDowngradeStandard(p)}
                                >
                                  <ArrowDownCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                  Hạ về Thường
                                </Button>
                              ) : (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() => openUpgradeModal(p)}
                                  className="border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
                                >
                                  <Crown className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                                  ★ Nâng VIP
                                </Button>
                              )
                            ) : (
                              <span className="text-xs text-[#8A8078]">—</span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      )}

      {/* TAB 2: VIP GUESTS & INVITATIONS */}
      {activeTab === 'vip' && canManageVip && eventId && (
        <EventVipGuestsTab eventId={eventId} onStatsChanged={setVipStats} />
      )}

      {/* TAB 3: PER-EVENT SCOPED PERMISSIONS */}
      {activeTab === 'permissions' && canViewPermissionsTab && eventId && (
        <EventPermissionsTab eventId={eventId} onPermissionsChanged={setPermOverview} />
      )}

      {/* TAB 4: FEEDBACK ANALYTICS */}
      {activeTab === 'feedbacks' && canManageRegAndAppeals && (
        <div className="space-y-5">
          {loadingAnalytics ? (
            <Spinner label="Đang tổng hợp phân tích khảo sát..." />
          ) : !analytics ? (
            <Card className="text-center text-sm text-[#7A7068] dark:text-[#9C9289]">
              Không có dữ liệu khảo sát.
            </Card>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Card className="p-4">
                  <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Tổng đã tham dự</p>
                  <p className="mt-1 text-2xl font-bold text-[#181512] dark:text-[#FAF6F3]">
                    {analytics.totalAttended}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Lượt phản hồi</p>
                  <p className="mt-1 text-2xl font-bold text-brand-700">{analytics.totalFeedbacks}</p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Tỷ lệ phản hồi</p>
                  <p className="mt-1 text-2xl font-bold text-emerald-700">
                    {analytics.responseRatePercent}%
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Điểm trung bình</p>
                  <p className="mt-1 flex items-center gap-1 text-2xl font-bold text-amber-500">
                    {analytics.averageRating.toFixed(2)}
                    <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
                  </p>
                </Card>
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <Card className="space-y-3">
                  <h2 className="text-sm font-bold text-[#181512] dark:text-[#FAF6F3]">
                    Phân bố đánh giá (1 – 5 sao)
                  </h2>
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={analytics.ratingDistribution.map((r) => ({
                          name: `${r.rating} ★`,
                          count: r.count,
                          percentage: r.percentage,
                        }))}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#EFEAE4" />
                        <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                        <Tooltip formatter={(value) => [`${value ?? 0} lượt`, 'Số đánh giá']} />
                        <Bar dataKey="count" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card>

                <Card className="space-y-4">
                  <h2 className="text-sm font-bold text-[#181512] dark:text-[#FAF6F3]">
                    Thống kê câu hỏi khảo sát
                  </h2>
                  {analytics.surveyBreakdown.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[#8A8078] dark:text-[#8E847C]">
                      Chưa có dữ liệu câu hỏi khảo sát chi tiết.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {analytics.surveyBreakdown.map((q) => (
                        <div key={q.questionKey} className="space-y-2">
                          <p className="text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                            {surveyQuestionTitles[q.questionKey] || q.questionKey}
                          </p>
                          <div className="h-40 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart data={q.options} layout="vertical" margin={{ left: 10 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#EFEAE4" />
                                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                                <YAxis
                                  dataKey="answer"
                                  type="category"
                                  width={95}
                                  tick={{ fontSize: 11 }}
                                />
                                <Tooltip
                                  formatter={(value, _name, item) => [
                                    `${value ?? 0} lượt (${(item?.payload as { percentage?: number } | undefined)?.percentage ?? 0}%)`,
                                    'Phản hồi',
                                  ]}
                                />
                                <Bar dataKey="count" fill="#F36F21" radius={[0, 6, 6, 0]} />
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>

              <Card className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-[#181512] dark:text-[#FAF6F3]">
                    <MessageSquareText className="h-4 w-4 text-brand-600" />
                    Bình luận & Góp ý chi tiết ({filteredFeedbacks.length})
                  </h2>
                  <div className="flex flex-wrap gap-1.5">
                    {[0, 5, 4, 3, 2, 1].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setStarFilter(s)}
                        className={cn(
                          'cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium',
                          starFilter === s
                            ? 'bg-amber-500 text-white'
                            : 'bg-[#F3EFEA] text-[#5C534D] hover:bg-[#E7E0D8] dark:bg-[#272320] dark:text-[#C7BEB6] dark:hover:bg-[#332E29]'
                        )}
                      >
                        {s === 0 ? 'Tất cả' : `${s} ★`}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredFeedbacks.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#8A8078] dark:text-[#8E847C]">
                    Chưa có bình luận nào khớp với bộ lọc số sao.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {filteredFeedbacks.map((fb) => (
                      <div
                        key={fb.id}
                        className="space-y-1.5 rounded-xl border border-[#EFEAE4] bg-[#FAF7F4] p-3.5 dark:border-[#2B2623] dark:bg-[#211E1B]/80"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-[#181512] dark:text-[#FAF6F3]">
                              {fb.studentFullName}
                            </span>
                            {fb.studentCode && (
                              <span className="font-mono text-xs text-[#7A7068] dark:text-[#9C9289]">
                                ({fb.studentCode})
                              </span>
                            )}
                            {fb.isAnonymous && <Badge tone="neutral">Ẩn danh</Badge>}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-0.5 text-xs font-bold text-amber-600">
                              {fb.rating} <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                            </span>
                            <span className="text-xs text-[#8A8078] dark:text-[#8E847C]">
                              {formatDateTime(fb.createdAt)}
                            </span>
                          </div>
                        </div>
                        {fb.comment ? (
                          <p className="text-sm text-[#3F3832] dark:text-[#D5CCC4]">{fb.comment}</p>
                        ) : (
                          <p className="text-xs italic text-[#8A8078] dark:text-[#8E847C]">
                            Sinh viên không để lại nhận xét văn bản.
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </>
          )}
        </div>
      )}

      {/* TAB 5: SUSPICIOUS CHECK-IN ALERTS */}
      {activeTab === 'suspicious' && canManageRegAndAppeals && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Card className="border-rose-200 bg-rose-50/50 p-4 dark:border-rose-900/50 dark:bg-rose-950/30">
              <p className="text-xs text-rose-700 dark:text-rose-300">Tổng lượt bị chặn</p>
              <p className="mt-1 text-2xl font-bold text-rose-700 dark:text-rose-300">
                {suspiciousLogs.length}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Nghi vấn quét hộ cùng thiết bị</p>
              <p className="mt-1 text-2xl font-bold text-[#181512] dark:text-[#FAF6F3]">
                {suspiciousLogs.filter((l) => l.attemptType === 'DeviceSharedAttempt').length}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Lỗi GPS (ngoài bán kính / sai số cao)</p>
              <p className="mt-1 text-2xl font-bold text-amber-600">
                {suspiciousLogs.filter((l) => l.attemptType !== 'DeviceSharedAttempt').length}
              </p>
            </Card>
          </div>

          {loadingSuspicious ? (
            <Spinner label="Đang tải nhật ký cảnh báo gian lận..." />
          ) : suspiciousLogs.length === 0 ? (
            <Card className="py-10 text-center text-sm text-[#7A7068] dark:text-[#9C9289]">
              <ShieldAlert className="mx-auto mb-2 h-7 w-7 text-emerald-500" />
              Chưa ghi nhận hành vi điểm danh bất thường nào tại sự kiện này.
            </Card>
          ) : (
            <div className="space-y-3">
              {suspiciousLogs.map((log) => (
                <Card
                  key={log.id}
                  className="space-y-2 border-rose-200 bg-rose-50/30 dark:border-rose-900/50 dark:bg-rose-950/25"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={log.attemptType === 'DeviceSharedAttempt' ? 'danger' : 'warning'}>
                        {suspiciousAttemptLabels[log.attemptType]}
                      </Badge>
                      <span className="text-sm font-bold text-[#181512] dark:text-[#FAF6F3]">
                        {log.studentName}
                        {log.studentCode ? ` (${log.studentCode})` : ''}
                      </span>
                      {log.facultyName && (
                        <span className="text-xs text-[#7A7068] dark:text-[#9C9289]">
                          · {log.facultyName}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-[#7A7068] dark:text-[#9C9289]">
                      {formatDateTime(log.createdAt)}
                    </span>
                  </div>

                  <p className="text-xs text-[#3F3832] dark:text-[#D5CCC4]">{log.detailMessage}</p>

                  <div className="flex flex-wrap gap-3 text-[11px] text-[#7A7068] dark:text-[#9C9289]">
                    {log.deviceFingerprintHash && (
                      <span className="font-mono">
                        Mã thiết bị: {log.deviceFingerprintHash.slice(0, 14)}…
                      </span>
                    )}
                    {log.distanceMeters != null && <span>Khoảng cách: {log.distanceMeters}m</span>}
                    {log.accuracyMeters != null && (
                      <span>Sai số GPS: ±{Math.round(log.accuracyMeters)}m</span>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Upgrade Student Registration to VIP Modal */}
      {upgradeTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#11100E]/65 p-4"
          onClick={() => {
            if (!updatingTierId) setUpgradeTarget(null);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Nâng hạng vé VIP cho sinh viên"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleConfirmUpgradeVip}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl dark:border dark:border-[#2B2623] dark:bg-[#1B1917]"
          >
            <div className="flex items-center justify-between border-b border-[#EFEAE4] pb-3 dark:border-[#2B2623]">
              <h3 className="flex items-center gap-2 text-base font-bold text-[#181512] dark:text-[#FAF6F3]">
                <Crown className="h-5 w-5 text-amber-500" aria-hidden="true" />
                Nâng hạng vé VIP cho Sinh viên
              </h3>
              <button
                type="button"
                disabled={Boolean(updatingTierId)}
                onClick={() => setUpgradeTarget(null)}
                aria-label="Đóng"
                className="cursor-pointer rounded-lg p-1 text-[#7A7068] hover:bg-[#F3EFEA]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-xl bg-[#FAF7F4] p-3 text-xs dark:bg-[#211E1B]">
              <p className="font-bold text-[#181512] dark:text-[#FAF6F3]">
                {upgradeTarget.fullName}{' '}
                {upgradeTarget.studentCode ? `(${upgradeTarget.studentCode})` : ''}
              </p>
              <p className="mt-0.5 text-[#7A7068] dark:text-[#9C9289]">
                Mã vé: <span className="font-mono font-semibold">{upgradeTarget.ticketCode}</span>
              </p>
            </div>

            <div>
              <label
                htmlFor="upgrade-vip-seat-input"
                className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]"
              >
                Vị trí ghế ưu tiên VIP *
              </label>
              <input
                id="upgrade-vip-seat-input"
                type="text"
                required
                maxLength={50}
                value={upgradeSeatLabel}
                onChange={(e) => setUpgradeSeatLabel(e.target.value)}
                placeholder="VD: VIP-SV01 hoặc Hàng A-05"
                className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 font-mono text-sm font-bold text-[#181512] focus:border-amber-500 focus:outline-none dark:border-amber-500/40 dark:bg-[#161412] dark:text-[#FAF6F3]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={Boolean(updatingTierId)}
                onClick={() => setUpgradeTarget(null)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                disabled={Boolean(updatingTierId)}
                className="bg-amber-600 text-white hover:bg-amber-700"
              >
                {updatingTierId ? 'Đang lưu...' : 'Xác nhận Nâng VIP'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

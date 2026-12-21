import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Download,
  ExternalLink,
  ScanLine,
  Star,
  Trophy,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Skeleton, SkeletonRow } from '@/components/ui/Skeleton';
import { adminDashboardApi } from '@/features/admin-dashboard/api';
import { AdminDashboardData, ManagerDashboardData } from '@/features/admin-dashboard/types';
import { authApi } from '@/features/auth/api';
import { FacultyItem } from '@/features/auth/types';
import { drlApi } from '@/features/drl/api';
import { SemesterItem } from '@/features/drl/types';
import { useAuthStore } from '@/store/authStore';
import { useThemeStore } from '@/store/themeStore';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';
import { getEventStatusLabel } from '@/utils/labels';

const PIE_COLORS = ['#10b981', '#F36F21', '#f43f5e'];

const EVENT_STATUS_META: Record<
  string,
  { label: string; hint: string; tone: 'neutral' | 'warning' | 'success' | 'danger' | 'brand'; barClass: string }
> = {
  Draft: { label: 'Bản nháp', hint: 'Chưa gửi duyệt', tone: 'neutral', barClass: 'bg-[#9C9289]' },
  Pending: { label: 'Chờ duyệt', hint: 'Đang chờ CTSV', tone: 'warning', barClass: 'bg-amber-500' },
  Approved: { label: 'Đã duyệt', hint: 'Đang mở / Sắp tới', tone: 'success', barClass: 'bg-emerald-500' },
  Rejected: { label: 'Bị từ chối', hint: 'Cần chỉnh sửa lại', tone: 'danger', barClass: 'bg-rose-500' },
  Completed: { label: 'Hoàn thành', hint: 'Đã tổ chức xong', tone: 'brand', barClass: 'bg-[#F36F21]' },
  Cancelled: { label: 'Đã hủy', hint: 'Đã dừng tổ chức', tone: 'neutral', barClass: 'bg-[#7A7068]' },
};

export function AdminDashboardPage() {
  const user = useAuthStore((s) => s.user);
  const theme = useThemeStore((s) => s.theme);
  const isDark = theme === 'dark';
  const isAdmin = user?.role === 'Admin';

  const [adminData, setAdminData] = useState<AdminDashboardData | null>(null);
  const [managerData, setManagerData] = useState<ManagerDashboardData | null>(null);
  const [semesters, setSemesters] = useState<SemesterItem[]>([]);
  const [faculties, setFaculties] = useState<FacultyItem[]>([]);
  const [exportSemesterId, setExportSemesterId] = useState<string>('');
  const [exportFacultyId, setExportFacultyId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const gridStroke = isDark ? '#2B2623' : '#EFEAE4';
  const axisTickColor = isDark ? '#9C9289' : '#7A7068';
  const tooltipStyle = {
    backgroundColor: isDark ? '#1B1917' : '#FFFFFF',
    borderColor: isDark ? '#2B2623' : '#EFEAE4',
    borderRadius: '12px',
    color: isDark ? '#FAF6F3' : '#181512',
    fontSize: '12px',
  };

  useEffect(() => {
    setLoading(true);
    if (isAdmin) {
      Promise.all([
        adminDashboardApi.getAdminStats(),
        drlApi.listSemesters(),
        authApi.listFaculties(),
      ])
        .then(([stats, sems, facs]) => {
          setAdminData(stats);
          setSemesters(sems);
          setFaculties(facs);
          const currentSem = sems.find((s) => s.isCurrent);
          if (currentSem) {
            setExportSemesterId(currentSem.id);
          }
        })
        .catch((err) => toast.error(err instanceof Error ? err.message : 'Không tải được bảng thống kê.'))
        .finally(() => setLoading(false));
    } else {
      adminDashboardApi
        .getManagerStats()
        .then(setManagerData)
        .catch((err) =>
          toast.error(err instanceof Error ? err.message : 'Không tải được bảng thống kê Chủ nhiệm Sự kiện.')
        )
        .finally(() => setLoading(false));
    }
  }, [isAdmin]);

  async function handleExportAllExcel() {
    setExporting(true);
    try {
      await drlApi.downloadAllExcel(
        exportSemesterId || undefined,
        exportFacultyId || undefined
      );
      toast.success('Đã xuất tệp Excel tổng hợp ĐRL toàn trường (2 trang tính).');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Xuất Excel thất bại.');
    } finally {
      setExporting(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-7 w-72" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="flex items-center gap-3.5 p-4">
              <Skeleton className="h-11 w-11 rounded-xl" />
              <div className="space-y-2">
                <Skeleton className="h-6 w-16" />
                <Skeleton className="h-3 w-28" />
              </div>
            </Card>
          ))}
        </div>
        <SkeletonRow variant="table" columns={4} count={4} />
      </div>
    );
  }

  if (isAdmin && adminData) {
    const attendancePie = [
      { name: 'Đã tham dự', value: adminData.totalAttended },
      { name: 'Đã xác nhận', value: adminData.totalConfirmed },
      { name: 'Vắng mặt', value: adminData.totalNoShow },
    ];

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#181512] dark:text-[#FAF6F3]">
              Bảng thống kê Toàn trường
            </h1>
            <p className="mt-0.5 text-sm text-[#6B615A] dark:text-[#A89E96]">
              Theo dõi hoạt động sự kiện, tỷ lệ tham dự thực tế, 5 Khoa / Đơn vị dẫn đầu và cảnh báo vắng mặt.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={exportSemesterId}
              onChange={(e) => setExportSemesterId(e.target.value)}
              aria-label="Chọn học kỳ xuất Excel ĐRL"
              className="rounded-xl border border-[#E2DAD1] bg-white px-3 py-2 text-xs font-medium text-[#3F3832] focus:border-[#F36F21] focus:outline-none dark:border-[#38322D] dark:bg-[#1B1917] dark:text-[#E4DDD7]"
            >
              <option value="">Tất cả học kỳ</option>
              {semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code}
                  {s.isCurrent ? ' (Hiện tại)' : ''}
                </option>
              ))}
            </select>

            <select
              value={exportFacultyId}
              onChange={(e) => setExportFacultyId(e.target.value)}
              aria-label="Chọn khoa xuất Excel ĐRL"
              className="rounded-xl border border-[#E2DAD1] bg-white px-3 py-2 text-xs font-medium text-[#3F3832] focus:border-[#F36F21] focus:outline-none dark:border-[#38322D] dark:bg-[#1B1917] dark:text-[#E4DDD7]"
            >
              <option value="">Tất cả Khoa/Viện</option>
              {faculties.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.code} — {f.name}
                </option>
              ))}
            </select>

            <Button variant="outline" size="sm" onClick={handleExportAllExcel} disabled={exporting}>
              <Download className="h-4 w-4" aria-hidden="true" />
              {exporting ? 'Đang xuất...' : 'Xuất Excel ĐRL'}
            </Button>
            <a href="/hangfire" target="_blank" rel="noreferrer">
              <Button variant="secondary" size="sm">
                <Activity className="h-4 w-4" aria-hidden="true" />
                Tác vụ chạy nền
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </a>
          </div>
        </div>

        {/* 4 Unified Pastel-Icon KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="flex items-center gap-3.5 p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FDEEE3] text-[#F36F21] dark:bg-[#F36F21]/18 dark:text-[#FF944D]">
              <CalendarDays className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-extrabold leading-none tabular-nums text-[#181512] dark:text-[#FAF6F3]">
                {adminData.totalEvents}
              </p>
              <p className="mt-1 truncate text-xs font-medium text-[#7A7068] dark:text-[#9C9289]">
                Tổng số sự kiện
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                {adminData.pendingApprovalCount} đang chờ duyệt
              </p>
            </div>
          </Card>

          <Card className="flex items-center gap-3.5 p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-500/18 dark:text-sky-400">
              <Users className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-extrabold leading-none tabular-nums text-[#181512] dark:text-[#FAF6F3]">
                {adminData.totalRegistrations}
              </p>
              <p className="mt-1 truncate text-xs font-medium text-[#7A7068] dark:text-[#9C9289]">
                Tổng lượt đăng ký
              </p>
              <p className="mt-0.5 text-[11px] text-[#8A8078] dark:text-[#8E847C]">
                Không tính lượt đã hủy
              </p>
            </div>
          </Card>

          <Card className="flex items-center gap-3.5 p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/18 dark:text-emerald-400">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-extrabold leading-none tabular-nums text-emerald-600 dark:text-emerald-400">
                {adminData.actualAttendanceRate}%
              </p>
              <p className="mt-1 truncate text-xs font-medium text-[#7A7068] dark:text-[#9C9289]">
                Tỷ lệ tham dự thực tế
              </p>
              <p className="mt-0.5 text-[11px] tabular-nums text-[#8A8078] dark:text-[#8E847C]">
                {adminData.totalAttended} /{' '}
                {adminData.totalConfirmed + adminData.totalAttended + adminData.totalNoShow} suất
              </p>
            </div>
          </Card>

          <Card className="flex items-center gap-3.5 p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/18 dark:text-rose-400">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-extrabold leading-none tabular-nums text-rose-600 dark:text-rose-400">
                {adminData.noShowWarnings.length}
              </p>
              <p className="mt-1 truncate text-xs font-medium text-[#7A7068] dark:text-[#9C9289]">
                Cảnh báo vắng mặt
              </p>
              <p className="mt-0.5 text-[11px] tabular-nums text-[#8A8078] dark:text-[#8E847C]">
                Tổng lượt vắng: {adminData.totalNoShow}
              </p>
            </div>
          </Card>
        </div>

        {/* Events by Status breakdown */}
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-[#181512] dark:text-[#FAF6F3]">
              Phân bổ sự kiện theo trạng thái
            </h2>
            <span className="text-xs text-[#7A7068] dark:text-[#9C9289]">
              Tổng cộng: {adminData.totalEvents} sự kiện
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {adminData.eventsByStatus.map((item) => {
              const meta = EVENT_STATUS_META[item.status] ?? {
                label: getEventStatusLabel(item.status),
                hint: 'Trạng thái sự kiện',
                tone: 'neutral' as const,
                barClass: 'bg-[#9C9289]',
              };
              const pct =
                adminData.totalEvents > 0
                  ? Math.round((item.count / adminData.totalEvents) * 100)
                  : 0;

              return (
                <div
                  key={item.status}
                  className="space-y-2 rounded-xl border border-[#EFEAE4] bg-[#FAF7F4] p-3 dark:border-[#2B2623] dark:bg-[#211E1B]"
                >
                  <Badge tone={meta.tone}>{meta.label}</Badge>
                  <div className="flex items-baseline justify-between">
                    <p className="text-2xl font-extrabold tabular-nums text-[#181512] dark:text-[#FAF6F3]">
                      {item.count}
                    </p>
                    <span className="text-xs font-medium tabular-nums text-[#7A7068] dark:text-[#9C9289]">
                      {pct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFEAE4] dark:bg-[#2B2623]">
                    <div className={`h-full rounded-full ${meta.barClass}`} style={{ width: `${pct}%` }} />
                  </div>
                  <p className="truncate text-[11px] text-[#7A7068] dark:text-[#9C9289]" title={meta.hint}>
                    {meta.hint}
                  </p>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Charts */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <h2 className="mb-4 flex items-center gap-2 font-bold text-[#181512] dark:text-[#FAF6F3]">
              <BarChart3 className="h-5 w-5 text-[#F36F21] dark:text-[#FF944D]" aria-hidden="true" />
              Sự kiện & Lượt đăng ký theo tháng (6 tháng gần nhất)
            </h2>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={adminData.monthlyStats}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="month" fontSize={12} stroke={axisTickColor} />
                  <YAxis fontSize={12} allowDecimals={false} stroke={axisTickColor} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend />
                  <Bar dataKey="eventCount" name="Sự kiện" fill="#F36F21" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="registrationCount" name="Đăng ký" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="attendedCount" name="Đã tham dự" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card>
            <h2 className="mb-4 font-bold text-[#181512] dark:text-[#FAF6F3]">
              Cơ cấu Tham dự Thực tế
            </h2>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={attendancePie}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={4}
                  >
                    {attendancePie.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>

        {/* Top 5 Faculties & No-Show Warnings */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card className="space-y-3">
            <h2 className="flex items-center gap-2 font-bold text-[#181512] dark:text-[#FAF6F3]">
              <Trophy className="h-5 w-5 text-amber-500" aria-hidden="true" />
              5 Khoa / Đơn vị hoạt động tích cực nhất
            </h2>
            <div className="space-y-2">
              {adminData.topFaculties.map((fac, idx) => (
                <div
                  key={fac.facultyId}
                  className="flex items-center justify-between rounded-xl bg-[#FAF7F4] px-3.5 py-2.5 text-sm dark:bg-[#211E1B]"
                >
                  <div>
                    <p className="font-semibold text-[#181512] dark:text-[#FAF6F3]">
                      #{idx + 1} {fac.facultyName}
                    </p>
                    <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">{fac.eventCount} sự kiện</p>
                  </div>
                  <Badge tone="brand">{fac.totalRegistrations} lượt ĐK</Badge>
                </div>
              ))}
            </div>
          </Card>

          <Card className="space-y-3">
            <h2 className="flex items-center gap-2 font-bold text-[#181512] dark:text-[#FAF6F3]">
              <AlertTriangle className="h-5 w-5 text-rose-500" aria-hidden="true" />
              Danh sách cảnh báo Vắng mặt & Uy tín thấp
            </h2>
            {adminData.noShowWarnings.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#7A7068] dark:text-[#9C9289]">
                Chưa có sinh viên nào bị trừ điểm uy tín hoặc khóa đăng ký.
              </p>
            ) : (
              <div className="space-y-2">
                {adminData.noShowWarnings.map((w) => (
                  <div
                    key={w.studentId}
                    className="flex items-center justify-between rounded-xl border border-rose-200/80 bg-rose-50/50 px-3.5 py-2.5 text-sm dark:border-rose-900/50 dark:bg-rose-950/35"
                  >
                    <div>
                      <p className="font-semibold text-[#181512] dark:text-[#FAF6F3]">
                        {w.fullName}{' '}
                        <span className="font-mono text-xs text-[#7A7068] dark:text-[#9C9289]">
                          ({w.studentCode})
                        </span>
                      </p>
                      <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">
                        Vắng không phép: {w.noShowCount} lần
                        {w.lockedUntil ? ` · Khóa đến ${formatDateTime(w.lockedUntil)}` : ''}
                      </p>
                    </div>
                    <Badge tone={w.reputationScore < 55 ? 'danger' : 'warning'}>
                      {w.reputationScore}/100 điểm
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    );
  }

  // EventManager Dashboard
  if (managerData) {
    const ratingChartData = managerData.overallRatingDistribution.map((b) => ({
      label: `${b.stars} sao`,
      count: b.count,
    }));

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#181512] dark:text-[#FAF6F3]">
              Bảng thống kê Chủ nhiệm Sự kiện — {managerData.managerName}
            </h1>
            <p className="mt-0.5 text-sm text-[#6B615A] dark:text-[#A89E96]">
              {managerData.facultyName} · Thống kê tỷ lệ điểm danh thực tế, nhân sự soát vé và đánh giá (1–5 sao).
            </p>
          </div>
          <Link to="/manager/events">
            <Button size="sm">
              <CalendarDays className="h-4 w-4" />
              Quản lý sự kiện phụ trách
            </Button>
          </Link>
        </div>

        {/* 4 Unified Pastel-Icon KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="flex items-center gap-3.5 p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FDEEE3] text-[#F36F21] dark:bg-[#F36F21]/18 dark:text-[#FF944D]">
              <CalendarDays className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-extrabold leading-none tabular-nums text-[#181512] dark:text-[#FAF6F3]">
                {managerData.totalEvents}
              </p>
              <p className="mt-1 truncate text-xs font-medium text-[#7A7068] dark:text-[#9C9289]">
                Sự kiện phụ trách
              </p>
              <p className="mt-0.5 text-[11px] text-[#8A8078] dark:text-[#8E847C]">
                {managerData.approvedEvents} đã duyệt · {managerData.pendingEvents} chờ duyệt
              </p>
            </div>
          </Card>

          <Card className="flex items-center gap-3.5 p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-purple-600 dark:bg-purple-500/18 dark:text-purple-400">
              <ScanLine className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-extrabold leading-none tabular-nums text-[#181512] dark:text-[#FAF6F3]">
                {managerData.totalAssignedScanners}
              </p>
              <p className="mt-1 truncate text-xs font-medium text-[#7A7068] dark:text-[#9C9289]">
                Lượt phân công Soát vé
              </p>
            </div>
          </Card>

          <Card className="flex items-center gap-3.5 p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/18 dark:text-emerald-400">
              <Users className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-extrabold leading-none tabular-nums text-emerald-600 dark:text-emerald-400">
                {managerData.overallAttendanceRate}%
              </p>
              <p className="mt-1 truncate text-xs font-medium text-[#7A7068] dark:text-[#9C9289]">
                Tỷ lệ điểm danh TB
              </p>
            </div>
          </Card>

          <Card className="flex items-center gap-3.5 p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-500 dark:bg-amber-500/18 dark:text-amber-400">
              <Star className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-1 text-2xl font-extrabold leading-none tabular-nums text-amber-500 dark:text-amber-400">
                {managerData.overallAverageRating}
                <Star className="h-5 w-5 fill-amber-400 text-amber-400" aria-hidden="true" />
              </p>
              <p className="mt-1 truncate text-xs font-medium text-[#7A7068] dark:text-[#9C9289]">
                Đánh giá trung bình
              </p>
            </div>
          </Card>
        </div>

        <Card>
          <h2 className="mb-4 font-bold text-[#181512] dark:text-[#FAF6F3]">
            Phân bố đánh giá hài lòng (1–5 sao)
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ratingChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="label" fontSize={12} stroke={axisTickColor} />
                <YAxis allowDecimals={false} fontSize={12} stroke={axisTickColor} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" name="Lượt đánh giá" fill="#F36F21" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="overflow-x-auto p-0">
          <table className="min-w-full divide-y divide-[#EFEAE4] text-left text-sm dark:divide-[#2B2623]">
            <thead className="bg-[#F7F4F0] text-xs uppercase text-[#7A7068] dark:bg-[#211E1B] dark:text-[#9C9289]">
              <tr>
                <th className="px-4 py-3">Sự kiện</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3">Soát vé</th>
                <th className="px-4 py-3">Tỷ lệ điểm danh</th>
                <th className="px-4 py-3">Đánh giá TB</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE4] dark:divide-[#2B2623]">
              {managerData.events.map((ev) => (
                <tr key={ev.eventId} className="hover:bg-[#FAF7F4] dark:hover:bg-[#221F1C]">
                  <td className="px-4 py-3">
                    <Link
                      to={`/manager/events/${ev.eventId}/registrations`}
                      className="font-semibold text-[#181512] hover:text-[#E05A10] dark:text-[#FAF6F3] dark:hover:text-[#FF944D]"
                    >
                      {ev.eventTitle}
                    </Link>
                    <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">
                      {formatDateTime(ev.startTime)}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={EVENT_STATUS_META[ev.status]?.tone ?? 'brand'}>
                      {getEventStatusLabel(ev.status)}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-[#5C534D] dark:text-[#C7BEB6]">
                    {ev.assignedScannerCount} nhân sự
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {ev.checkInRate}% ({ev.attendedCount}/{ev.confirmedCount})
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                    {ev.averageRating} ★ ({ev.feedbackCount} lượt)
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    );
  }

  return null;
}

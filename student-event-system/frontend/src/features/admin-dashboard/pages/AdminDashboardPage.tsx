import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Download,
  ExternalLink,
  Star,
  Trophy,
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
import { Spinner } from '@/components/ui/Spinner';
import { adminDashboardApi } from '@/features/admin-dashboard/api';
import { AdminDashboardData, OrganizerDashboardData } from '@/features/admin-dashboard/types';
import { drlApi } from '@/features/drl/api';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';

const PIE_COLORS = ['#10b981', '#4f46e5', '#f43f5e'];

export function AdminDashboardPage() {
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'Admin';

  const [adminData, setAdminData] = useState<AdminDashboardData | null>(null);
  const [orgData, setOrgData] = useState<OrganizerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    setLoading(true);
    if (isAdmin) {
      adminDashboardApi
        .getAdminStats()
        .then(setAdminData)
        .catch((err) => toast.error(err instanceof Error ? err.message : 'Không tải được dashboard.'))
        .finally(() => setLoading(false));
    } else {
      adminDashboardApi
        .getOrganizerStats()
        .then(setOrgData)
        .catch((err) => toast.error(err instanceof Error ? err.message : 'Không tải được dashboard CLB.'))
        .finally(() => setLoading(false));
    }
  }, [isAdmin]);

  async function handleExportAllExcel() {
    setExporting(true);
    try {
      await drlApi.downloadAllExcel();
      toast.success('Đã xuất file Excel tổng hợp ĐRL toàn trường.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Xuất Excel thất bại.');
    } finally {
      setExporting(false);
    }
  }

  if (loading) return <Spinner label="Đang tổng hợp số liệu thống kê..." />;

  if (isAdmin && adminData) {
    const attendancePie = [
      { name: 'Đã tham dự (Attended)', value: adminData.totalAttended },
      { name: 'Đã xác nhận (Confirmed)', value: adminData.totalConfirmed },
      { name: 'Vắng mặt (No-Show)', value: adminData.totalNoShow },
    ];

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Dashboard Thống kê Toàn trường</h1>
            <p className="text-sm text-slate-500">
              Theo dõi hoạt động sự kiện, tỷ lệ tham dự thực tế, Top 5 CLB và cảnh báo No-Show.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={handleExportAllExcel} disabled={exporting}>
              <Download className="h-4 w-4" />
              {exporting ? 'Đang xuất...' : 'Xuất Excel ĐRL Toàn trường'}
            </Button>
            <a href="/hangfire" target="_blank" rel="noreferrer">
              <Button variant="secondary" size="sm">
                <Activity className="h-4 w-4" />
                Hangfire Dashboard
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </a>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <p className="text-xs font-medium text-slate-500">Tổng số sự kiện</p>
            <p className="mt-2 text-3xl font-extrabold text-slate-900">{adminData.totalEvents}</p>
            <p className="mt-1 text-xs text-amber-600">
              {adminData.pendingApprovalCount} sự kiện đang chờ duyệt
            </p>
          </Card>
          <Card>
            <p className="text-xs font-medium text-slate-500">Tổng lượt đăng ký</p>
            <p className="mt-2 text-3xl font-extrabold text-brand-700">{adminData.totalRegistrations}</p>
            <p className="mt-1 text-xs text-slate-500">Không tính các lượt đã hủy</p>
          </Card>
          <Card>
            <p className="text-xs font-medium text-slate-500">Tỷ lệ tham dự thực tế</p>
            <p className="mt-2 text-3xl font-extrabold text-emerald-600">
              {adminData.actualAttendanceRate}%
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {adminData.totalAttended} Attended / {adminData.totalConfirmed + adminData.totalAttended + adminData.totalNoShow} suất
            </p>
          </Card>
          <Card>
            <p className="text-xs font-medium text-slate-500">Cảnh báo No-Show / Uy tín thấp</p>
            <p className="mt-2 text-3xl font-extrabold text-rose-600">{adminData.noShowWarnings.length}</p>
            <p className="mt-1 text-xs text-slate-500">Tổng lượt No-Show: {adminData.totalNoShow}</p>
          </Card>
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <h2 className="mb-4 flex items-center gap-2 font-bold text-slate-900">
              <BarChart3 className="h-5 w-5 text-brand-600" />
              Sự kiện & Lượt đăng ký theo tháng (6 tháng gần nhất)
            </h2>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={adminData.monthlyStats}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" fontSize={12} />
                  <YAxis fontSize={12} allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="eventCount" name="Sự kiện" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="registrationCount" name="Đăng ký" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="attendedCount" name="Đã tham dự" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card>
            <h2 className="mb-4 font-bold text-slate-900">Cơ cấu Tham dự Thực tế</h2>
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
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>

        {/* Top 5 Clubs & No-Show Warnings */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card className="space-y-3">
            <h2 className="flex items-center gap-2 font-bold text-slate-900">
              <Trophy className="h-5 w-5 text-amber-500" />
              Top 5 CLB / Đơn vị hoạt động tích cực
            </h2>
            <div className="space-y-2">
              {adminData.topOrganizations.map((org, idx) => (
                <div
                  key={org.organizationId}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      #{idx + 1} {org.organizationName}
                    </p>
                    <p className="text-xs text-slate-500">{org.eventCount} sự kiện</p>
                  </div>
                  <Badge tone="brand">{org.totalRegistrations} lượt ĐK</Badge>
                </div>
              ))}
            </div>
          </Card>

          <Card className="space-y-3">
            <h2 className="flex items-center gap-2 font-bold text-slate-900">
              <AlertTriangle className="h-5 w-5 text-rose-500" />
              Danh sách cảnh báo No-Show & Uy tín thấp
            </h2>
            {adminData.noShowWarnings.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                Chưa có sinh viên nào bị trừ điểm uy tín hoặc khóa đăng ký.
              </p>
            ) : (
              <div className="space-y-2">
                {adminData.noShowWarnings.map((w) => (
                  <div
                    key={w.studentId}
                    className="flex items-center justify-between rounded-xl border border-rose-100 bg-rose-50/50 px-3.5 py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {w.fullName}{' '}
                        <span className="font-mono text-xs text-slate-500">({w.studentCode})</span>
                      </p>
                      <p className="text-xs text-slate-500">
                        No-Show: {w.noShowCount} lần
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

  // Organizer Dashboard
  if (orgData) {
    const ratingChartData = orgData.overallRatingDistribution.map((b) => ({
      label: `${b.stars} sao`,
      count: b.count,
    }));

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Dashboard Đơn vị Tổ chức — {orgData.organizationName}
          </h1>
          <p className="text-sm text-slate-500">
            Thống kê tỷ lệ check-in thực tế và phân bố đánh giá (1–5 sao) theo từng sự kiện.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <p className="text-xs text-slate-500">Tổng sự kiện của CLB</p>
            <p className="mt-2 text-3xl font-extrabold text-slate-900">{orgData.totalEvents}</p>
          </Card>
          <Card>
            <p className="text-xs text-slate-500">Đã duyệt / Chờ duyệt</p>
            <p className="mt-2 text-3xl font-extrabold text-brand-700">
              {orgData.approvedEvents} / {orgData.pendingEvents}
            </p>
          </Card>
          <Card>
            <p className="text-xs text-slate-500">Tỷ lệ check-in trung bình</p>
            <p className="mt-2 text-3xl font-extrabold text-emerald-600">
              {orgData.overallAttendanceRate}%
            </p>
          </Card>
          <Card>
            <p className="text-xs text-slate-500">Đánh giá trung bình</p>
            <p className="mt-2 flex items-center gap-1.5 text-3xl font-extrabold text-amber-500">
              {orgData.overallAverageRating}
              <Star className="h-6 w-6 fill-amber-400 text-amber-400" />
            </p>
          </Card>
        </div>

        <Card>
          <h2 className="mb-4 font-bold text-slate-900">Phân bố đánh giá hài lòng (1–5 sao)</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ratingChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" fontSize={12} />
                <YAxis allowDecimals={false} fontSize={12} />
                <Tooltip />
                <Bar dataKey="count" name="Lượt đánh giá" fill="#f59e0b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="overflow-x-auto p-0">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Sự kiện</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3">Tỷ lệ Check-in</th>
                <th className="px-4 py-3">Đánh giá TB</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orgData.events.map((ev) => (
                <tr key={ev.eventId}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{ev.eventTitle}</p>
                    <p className="text-xs text-slate-500">{formatDateTime(ev.startTime)}</p>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone="brand">{ev.status}</Badge>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-emerald-700">
                    {ev.checkInRate}% ({ev.attendedCount}/{ev.confirmedCount})
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-amber-600">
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

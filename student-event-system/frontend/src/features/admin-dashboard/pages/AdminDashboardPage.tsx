import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChartOutlined,
  CalendarOutlined,
  DownloadOutlined,
  ExportOutlined,
  StarOutlined,
  ThunderboltOutlined,
  TrophyOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import {
  Button,
  Card,
  Col,
  Empty,
  Progress,
  Row,
  Select,
  Skeleton,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
  theme,
} from 'antd';
import type { TableColumnsType } from 'antd';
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
import { adminDashboardApi } from '@/features/admin-dashboard/api';
import {
  AdminDashboardData,
  ManagerDashboardData,
  ManagerEventAnalytics,
  NoShowWarning,
  TopFaculty,
} from '@/features/admin-dashboard/types';
import { authApi } from '@/features/auth/api';
import { FacultyItem } from '@/features/auth/types';
import { drlApi } from '@/features/drl/api';
import { SemesterItem } from '@/features/drl/types';
import { useAuthStore } from '@/store/authStore';
import { useThemeStore } from '@/store/themeStore';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';
import { getEventStatusLabel } from '@/utils/labels';

const { Title, Text } = Typography;

const PIE_COLORS = ['#16A34A', '#F36F21', '#DC2626'];

const EVENT_STATUS_META: Record<
  string,
  { label: string; hint: string; tagColor: string; strokeColor: string }
> = {
  Draft: {
    label: 'Bản nháp',
    hint: 'Chưa gửi duyệt',
    tagColor: 'default',
    strokeColor: '#9CA3AF',
  },
  Pending: {
    label: 'Chờ duyệt',
    hint: 'Đang chờ CTSV',
    tagColor: 'warning',
    strokeColor: '#D97706',
  },
  Approved: {
    label: 'Đã duyệt',
    hint: 'Đang mở / Sắp tới',
    tagColor: 'success',
    strokeColor: '#16A34A',
  },
  Rejected: {
    label: 'Bị từ chối',
    hint: 'Cần chỉnh sửa lại',
    tagColor: 'error',
    strokeColor: '#DC2626',
  },
  Completed: {
    label: 'Hoàn thành',
    hint: 'Đã tổ chức xong',
    tagColor: 'blue',
    strokeColor: '#0284C7',
  },
  Cancelled: {
    label: 'Đã hủy',
    hint: 'Đã dừng tổ chức',
    tagColor: 'default',
    strokeColor: '#6B7280',
  },
};

export function AdminDashboardPage() {
  const { token } = theme.useToken();
  const user = useAuthStore((s) => s.user);
  const mode = useThemeStore((s) => s.theme);
  const isDark = mode === 'dark';
  const isAdmin = user?.role === 'Admin';

  const [adminData, setAdminData] = useState<AdminDashboardData | null>(null);
  const [managerData, setManagerData] = useState<ManagerDashboardData | null>(null);
  const [semesters, setSemesters] = useState<SemesterItem[]>([]);
  const [faculties, setFaculties] = useState<FacultyItem[]>([]);
  const [exportSemesterId, setExportSemesterId] = useState<string | undefined>(undefined);
  const [exportFacultyId, setExportFacultyId] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const gridStroke = isDark ? '#282D37' : '#E5E7EB';
  const axisTickColor = isDark ? '#9CA3AF' : '#6B7280';
  const tooltipStyle = useMemo(
    () => ({
      backgroundColor: isDark ? '#1E222B' : '#FFFFFF',
      borderColor: isDark ? '#282D37' : '#E5E7EB',
      borderRadius: '8px',
      color: isDark ? '#F3F4F6' : '#111827',
      fontSize: '12px',
    }),
    [isDark]
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    if (isAdmin) {
      Promise.all([
        adminDashboardApi.getAdminStats(),
        drlApi.listSemesters(),
        authApi.listFaculties(),
      ])
        .then(([stats, sems, facs]) => {
          if (!active) return;
          setAdminData(stats);
          setSemesters(sems);
          setFaculties(facs);
          const currentSem = sems.find((s) => s.isCurrent);
          if (currentSem) {
            setExportSemesterId(currentSem.id);
          }
        })
        .catch((err) => {
          if (active) {
            toast.error(err instanceof Error ? err.message : 'Không tải được bảng thống kê.');
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      adminDashboardApi
        .getManagerStats()
        .then((res) => {
          if (active) setManagerData(res);
        })
        .catch((err) => {
          if (active) {
            toast.error(
              err instanceof Error
                ? err.message
                : 'Không tải được bảng thống kê Chủ nhiệm Sự kiện.'
            );
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [isAdmin]);

  async function handleExportAllExcel() {
    setExporting(true);
    try {
      await drlApi.downloadAllExcel(exportSemesterId, exportFacultyId);
      toast.success('Đã xuất tệp Excel tổng hợp ĐRL toàn trường (2 trang tính).');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Xuất Excel thất bại.');
    } finally {
      setExporting(false);
    }
  }

  const semesterOptions = useMemo(
    () =>
      semesters.map((s) => ({
        value: s.id,
        label: `${s.code}${s.isCurrent ? ' (Hiện tại)' : ''}`,
      })),
    [semesters]
  );

  const facultyOptions = useMemo(
    () =>
      faculties.map((f) => ({
        value: f.id,
        label: `${f.code} — ${f.name}`,
      })),
    [faculties]
  );

  if (loading) {
    return (
      <div className="space-y-5">
        <Skeleton active paragraph={{ rows: 1 }} />
        <Row gutter={[16, 16]}>
          {[1, 2, 3, 4].map((idx) => (
            <Col key={idx} xs={24} sm={12} lg={6}>
              <Card>
                <Skeleton active paragraph={{ rows: 1 }} />
              </Card>
            </Col>
          ))}
        </Row>
        <Card>
          <Skeleton active paragraph={{ rows: 6 }} />
        </Card>
      </div>
    );
  }

  if (isAdmin && adminData) {
    const attendancePie = [
      { name: 'Đã tham dự', value: adminData.totalAttended },
      { name: 'Đã xác nhận', value: adminData.totalConfirmed },
      { name: 'Vắng mặt', value: adminData.totalNoShow },
    ];

    const topFacultyColumns: TableColumnsType<TopFaculty> = [
      {
        title: '#',
        key: 'rank',
        width: 48,
        align: 'center',
        render: (_v, _row, index) => (
          <Text strong style={{ color: index === 0 ? token.colorPrimary : token.colorTextSecondary }}>
            {index + 1}
          </Text>
        ),
      },
      {
        title: 'Khoa / Đơn vị',
        dataIndex: 'facultyName',
        key: 'facultyName',
        render: (name: string) => <Text strong>{name}</Text>,
      },
      {
        title: 'Sự kiện',
        dataIndex: 'eventCount',
        key: 'eventCount',
        width: 90,
        align: 'right',
        render: (val: number) => <span className="tabular-nums">{val}</span>,
      },
      {
        title: 'Lượt đăng ký',
        dataIndex: 'totalRegistrations',
        key: 'totalRegistrations',
        width: 120,
        align: 'right',
        render: (val: number) => (
          <Tag
            color="orange"
            bordered={false}
            style={{ marginInlineEnd: 0, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
          >
            {val} lượt
          </Tag>
        ),
      },
    ];

    const noShowColumns: TableColumnsType<NoShowWarning> = [
      {
        title: 'Sinh viên',
        key: 'student',
        render: (_, w) => (
          <div>
            <Text strong style={{ display: 'block', fontSize: 13 }}>
              {w.fullName}
            </Text>
            <Text type="secondary" style={{ fontSize: 11.5, fontFamily: 'monospace' }}>
              {w.studentCode || '—'}
              {w.lockedUntil ? ` · Khóa đến ${formatDateTime(w.lockedUntil)}` : ''}
            </Text>
          </div>
        ),
      },
      {
        title: 'Số lần vắng',
        dataIndex: 'noShowCount',
        key: 'noShowCount',
        width: 100,
        align: 'center',
        render: (val: number) => <span className="tabular-nums font-medium">{val}</span>,
      },
      {
        title: 'Điểm Uy tín',
        dataIndex: 'reputationScore',
        key: 'reputationScore',
        width: 110,
        align: 'right',
        render: (score: number) => (
          <Tag
            color={score < 55 ? 'error' : 'warning'}
            bordered={false}
            style={{ marginInlineEnd: 0, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
          >
            {score}/100
          </Tag>
        ),
      },
    ];

    return (
      <div className="space-y-5">
        {/* Page Header + DRL Export Toolbar */}
        <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <Title level={3} style={{ margin: 0, fontWeight: 700 }}>
              Bảng thống kê Toàn trường
            </Title>
            <Text type="secondary" style={{ fontSize: 13.5 }}>
              Theo dõi hoạt động sự kiện, tỷ lệ tham dự thực tế, 5 Khoa / Đơn vị dẫn đầu và cảnh
              báo vắng mặt.
            </Text>
          </div>

          <Space size={8} wrap>
            <Select
              allowClear
              placeholder="Tất cả học kỳ"
              style={{ width: 170 }}
              value={exportSemesterId}
              onChange={(val) => setExportSemesterId(val)}
              options={semesterOptions}
            />
            <Select
              showSearch
              allowClear
              optionFilterProp="label"
              placeholder="Tất cả Khoa / Viện"
              style={{ width: 210 }}
              value={exportFacultyId}
              onChange={(val) => setExportFacultyId(val)}
              options={facultyOptions}
            />
            <Button
              type="primary"
              icon={<DownloadOutlined aria-hidden="true" />}
              loading={exporting}
              onClick={() => void handleExportAllExcel()}
            >
              Xuất Excel ĐRL
            </Button>
            <a href="/hangfire" target="_blank" rel="noopener noreferrer">
              <Button icon={<ThunderboltOutlined aria-hidden="true" />}>
                <Space size={4}>
                  <span>Hangfire</span>
                  <ExportOutlined aria-hidden="true" style={{ fontSize: 11 }} />
                </Space>
              </Button>
            </a>
          </Space>
        </div>

        {/* 4 Flat Enterprise Statistic Cards */}
        <Row gutter={[16, 16]}>
          <Col xs={24} sm={12} lg={6}>
            <Card>
              <Statistic
                title="Tổng số sự kiện"
                value={adminData.totalEvents}
                valueStyle={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
              />
              <Text type="warning" style={{ display: 'block', marginTop: 6, fontSize: 12 }}>
                {adminData.pendingApprovalCount} sự kiện đang chờ duyệt
              </Text>
            </Card>
          </Col>

          <Col xs={24} sm={12} lg={6}>
            <Card>
              <Statistic
                title="Tổng lượt đăng ký"
                value={adminData.totalRegistrations}
                valueStyle={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
              />
              <Text type="secondary" style={{ display: 'block', marginTop: 6, fontSize: 12 }}>
                Không tính lượt đã hủy
              </Text>
            </Card>
          </Col>

          <Col xs={24} sm={12} lg={6}>
            <Card>
              <Statistic
                title="Tỷ lệ tham dự thực tế"
                value={adminData.actualAttendanceRate}
                suffix="%"
                valueStyle={{
                  fontWeight: 700,
                  color: token.colorSuccess,
                  fontVariantNumeric: 'tabular-nums',
                }}
              />
              <Text
                type="secondary"
                className="tabular-nums"
                style={{ display: 'block', marginTop: 6, fontSize: 12 }}
              >
                {adminData.totalAttended} /{' '}
                {adminData.totalConfirmed + adminData.totalAttended + adminData.totalNoShow} suất
              </Text>
            </Card>
          </Col>

          <Col xs={24} sm={12} lg={6}>
            <Card>
              <Statistic
                title="Cảnh báo vắng mặt"
                value={adminData.noShowWarnings.length}
                valueStyle={{
                  fontWeight: 700,
                  color: adminData.noShowWarnings.length > 0 ? token.colorError : token.colorText,
                  fontVariantNumeric: 'tabular-nums',
                }}
              />
              <Text
                type="secondary"
                className="tabular-nums"
                style={{ display: 'block', marginTop: 6, fontSize: 12 }}
              >
                Tổng lượt vắng không phép: {adminData.totalNoShow}
              </Text>
            </Card>
          </Col>
        </Row>

        {/* Events by Status Breakdown */}
        <Card
          size="small"
          title="Phân bổ sự kiện theo trạng thái"
          extra={
            <Text type="secondary" style={{ fontSize: 12 }}>
              Tổng cộng: {adminData.totalEvents} sự kiện
            </Text>
          }
        >
          <Row gutter={[12, 12]}>
            {adminData.eventsByStatus.map((item) => {
              const meta = EVENT_STATUS_META[item.status] ?? {
                label: getEventStatusLabel(item.status),
                hint: 'Trạng thái sự kiện',
                tagColor: 'default',
                strokeColor: '#9CA3AF',
              };
              const pct =
                adminData.totalEvents > 0
                  ? Math.round((item.count / adminData.totalEvents) * 100)
                  : 0;

              return (
                <Col key={item.status} xs={12} sm={8} lg={4}>
                  <div
                    className="space-y-1.5 rounded-lg p-3"
                    style={{
                      background: token.colorBgLayout,
                      border: `1px solid ${token.colorBorderSecondary}`,
                    }}
                  >
                    <Tag color={meta.tagColor} bordered={false} style={{ marginInlineEnd: 0 }}>
                      {meta.label}
                    </Tag>
                    <div className="flex items-baseline justify-between pt-0.5 tabular-nums">
                      <Text strong style={{ fontSize: 20 }}>
                        {item.count}
                      </Text>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {pct}%
                      </Text>
                    </div>
                    <Progress
                      percent={pct}
                      size="small"
                      showInfo={false}
                      strokeColor={meta.strokeColor}
                    />
                    <Text type="secondary" ellipsis style={{ display: 'block', fontSize: 11 }}>
                      {meta.hint}
                    </Text>
                  </div>
                </Col>
              );
            })}
          </Row>
        </Card>

        {/* Charts Row */}
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={16}>
            <Card
              title={
                <Space size={8}>
                  <BarChartOutlined aria-hidden="true" style={{ color: token.colorPrimary }} />
                  <span>Sự kiện &amp; Lượt đăng ký theo tháng (6 tháng gần nhất)</span>
                </Space>
              }
            >
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={adminData.monthlyStats}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="month" fontSize={12} stroke={axisTickColor} />
                    <YAxis fontSize={12} allowDecimals={false} stroke={axisTickColor} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend />
                    <Bar dataKey="eventCount" name="Sự kiện" fill="#F36F21" radius={[4, 4, 0, 0]} />
                    <Bar
                      dataKey="registrationCount"
                      name="Đăng ký"
                      fill="#0284C7"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="attendedCount"
                      name="Đã tham dự"
                      fill="#16A34A"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </Col>

          <Col xs={24} lg={8}>
            <Card title="Cơ cấu Tham dự Thực tế">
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
                      paddingAngle={3}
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
          </Col>
        </Row>

        {/* Top 5 Faculties & No-Show Warnings Tables */}
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={12}>
            <Card
              title={
                <Space size={8}>
                  <TrophyOutlined aria-hidden="true" style={{ color: '#D97706' }} />
                  <span>5 Khoa / Đơn vị hoạt động tích cực nhất</span>
                </Space>
              }
              styles={{ body: { padding: 0 } }}
            >
              <Table<TopFaculty>
                rowKey="facultyId"
                size="small"
                columns={topFacultyColumns}
                dataSource={adminData.topFaculties}
                pagination={false}
                locale={{
                  emptyText: (
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu" />
                  ),
                }}
              />
            </Card>
          </Col>

          <Col xs={24} lg={12}>
            <Card
              title={
                <Space size={8}>
                  <WarningOutlined aria-hidden="true" style={{ color: token.colorError }} />
                  <span>Cảnh báo Vắng mặt &amp; Uy tín thấp</span>
                </Space>
              }
              styles={{ body: { padding: 0 } }}
            >
              <Table<NoShowWarning>
                rowKey="studentId"
                size="small"
                columns={noShowColumns}
                dataSource={adminData.noShowWarnings}
                pagination={false}
                locale={{
                  emptyText: (
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description="Chưa có sinh viên nào bị trừ điểm uy tín hoặc khóa đăng ký."
                    />
                  ),
                }}
              />
            </Card>
          </Col>
        </Row>
      </div>
    );
  }

  // EventManager Dashboard
  if (managerData) {
    const ratingChartData = managerData.overallRatingDistribution.map((b) => ({
      label: `${b.stars} sao`,
      count: b.count,
    }));

    const managerEventColumns: TableColumnsType<ManagerEventAnalytics> = [
      {
        title: 'Sự kiện',
        key: 'event',
        render: (_, ev) => (
          <div>
            <Link
              to={`/manager/events/${ev.eventId}/registrations`}
              className="font-semibold no-underline hover:underline"
              style={{ color: token.colorText }}
            >
              {ev.eventTitle}
            </Link>
            <Text type="secondary" style={{ display: 'block', fontSize: 12 }}>
              {formatDateTime(ev.startTime)}
            </Text>
          </div>
        ),
      },
      {
        title: 'Trạng thái',
        dataIndex: 'status',
        key: 'status',
        width: 120,
        render: (status: string) => (
          <Tag
            color={EVENT_STATUS_META[status]?.tagColor ?? 'default'}
            bordered={false}
            style={{ marginInlineEnd: 0 }}
          >
            {getEventStatusLabel(status)}
          </Tag>
        ),
      },
      {
        title: 'Soát vé',
        dataIndex: 'assignedScannerCount',
        key: 'assignedScannerCount',
        width: 110,
        render: (val: number) => <span className="tabular-nums">{val} nhân sự</span>,
      },
      {
        title: 'Tỷ lệ điểm danh',
        key: 'checkInRate',
        width: 160,
        render: (_, ev) => (
          <Text strong style={{ color: token.colorSuccess }} className="tabular-nums">
            {ev.checkInRate}% ({ev.attendedCount}/{ev.confirmedCount})
          </Text>
        ),
      },
      {
        title: 'Đánh giá TB',
        key: 'rating',
        width: 140,
        align: 'right',
        render: (_, ev) => (
          <Space size={4} className="tabular-nums">
            <StarOutlined aria-hidden="true" style={{ color: '#D97706' }} />
            <Text strong>{ev.averageRating}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              ({ev.feedbackCount})
            </Text>
          </Space>
        ),
      },
    ];

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Title level={3} style={{ margin: 0, fontWeight: 700 }}>
              Tổng quan Chủ nhiệm Sự kiện — {managerData.managerName}
            </Title>
            <Text type="secondary" style={{ fontSize: 13.5 }}>
              {managerData.facultyName} · Thống kê tỷ lệ điểm danh thực tế, nhân sự soát vé và
              đánh giá sự kiện.
            </Text>
          </div>
          <Link to="/manager/events">
            <Button type="primary" icon={<CalendarOutlined aria-hidden="true" />}>
              Quản lý sự kiện phụ trách
            </Button>
          </Link>
        </div>

        <Row gutter={[16, 16]}>
          <Col xs={24} sm={12} lg={6}>
            <Card>
              <Statistic
                title="Sự kiện phụ trách"
                value={managerData.totalEvents}
                valueStyle={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
              />
              <Text type="secondary" style={{ display: 'block', marginTop: 6, fontSize: 12 }}>
                {managerData.approvedEvents} đã duyệt · {managerData.pendingEvents} chờ duyệt
              </Text>
            </Card>
          </Col>

          <Col xs={24} sm={12} lg={6}>
            <Card>
              <Statistic
                title="Lượt phân công Soát vé"
                value={managerData.totalAssignedScanners}
                valueStyle={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
              />
              <Text type="secondary" style={{ display: 'block', marginTop: 6, fontSize: 12 }}>
                Nhân sự hỗ trợ cổng vào
              </Text>
            </Card>
          </Col>

          <Col xs={24} sm={12} lg={6}>
            <Card>
              <Statistic
                title="Tỷ lệ điểm danh TB"
                value={managerData.overallAttendanceRate}
                suffix="%"
                valueStyle={{
                  fontWeight: 700,
                  color: token.colorSuccess,
                  fontVariantNumeric: 'tabular-nums',
                }}
              />
              <Text type="secondary" style={{ display: 'block', marginTop: 6, fontSize: 12 }}>
                Trên các sự kiện đã triển khai
              </Text>
            </Card>
          </Col>

          <Col xs={24} sm={12} lg={6}>
            <Card>
              <Statistic
                title="Đánh giá trung bình"
                value={managerData.overallAverageRating}
                suffix="/ 5"
                prefix={<StarOutlined aria-hidden="true" style={{ color: '#D97706' }} />}
                valueStyle={{
                  fontWeight: 700,
                  color: '#D97706',
                  fontVariantNumeric: 'tabular-nums',
                }}
              />
              <Text type="secondary" style={{ display: 'block', marginTop: 6, fontSize: 12 }}>
                Phản hồi hài lòng của sinh viên
              </Text>
            </Card>
          </Col>
        </Row>

        <Card title="Phân bố đánh giá hài lòng (1–5 sao)">
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ratingChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="label" fontSize={12} stroke={axisTickColor} />
                <YAxis allowDecimals={false} fontSize={12} stroke={axisTickColor} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" name="Lượt đánh giá" fill="#F36F21" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Sự kiện phụ trách gần đây" styles={{ body: { padding: 0 } }}>
          <Table<ManagerEventAnalytics>
            rowKey="eventId"
            size="small"
            columns={managerEventColumns}
            dataSource={managerData.events}
            pagination={managerData.events.length > 10 ? { pageSize: 10 } : false}
            scroll={{ x: 720 }}
            locale={{
              emptyText: (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="Chưa có sự kiện nào được phân công."
                />
              ),
            }}
          />
        </Card>
      </div>
    );
  }

  return null;
}

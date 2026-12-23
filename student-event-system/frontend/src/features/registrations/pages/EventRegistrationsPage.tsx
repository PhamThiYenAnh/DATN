import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  ArrowDownOutlined,
  ArrowLeftOutlined,
  BarChartOutlined,
  CrownOutlined,
  DownloadOutlined,
  QrcodeOutlined,
  SafetyOutlined,
  TeamOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Rate,
  Row,
  Segmented,
  Select,
  Space,
  Spin,
  Statistic,
  Table,
  Tabs,
  Tag,
  Typography,
  theme,
} from 'antd';
import type { TableColumnsType, TabsProps } from 'antd';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { certificatesApi } from '@/features/certificates/api';
import { EventFeedbackAnalytics, FeedbackAnalyticsItem } from '@/features/certificates/types';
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
import { useThemeStore } from '@/store/themeStore';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';
import { useDebounce } from '@/utils/useDebounce';

const { Title, Text } = Typography;

type ManageTab = 'participants' | 'vip' | 'permissions' | 'feedbacks' | 'suspicious';

const SUSPICIOUS_LABELS: Record<SuspiciousCheckInAttemptType, { label: string; color: string }> = {
  DeviceSharedAttempt: { label: 'Quét hộ cùng thiết bị', color: 'error' },
  OutOfGpsRadius: { label: 'Ngoài bán kính GPS', color: 'warning' },
  LowGpsAccuracy: { label: 'Sai số GPS quá cao', color: 'warning' },
};

const STATUS_META: Record<RegistrationStatus, { label: string; color: string }> = {
  Confirmed: { label: 'Chính thức', color: 'success' },
  Waitlisted: { label: 'Danh sách chờ', color: 'warning' },
  Cancelled: { label: 'Đã hủy', color: 'default' },
  Attended: { label: 'Đã tham dự', color: 'blue' },
  NoShow: { label: 'Vắng mặt', color: 'error' },
  Excused: { label: 'Vắng có phép', color: 'orange' },
};

const STATUS_OPTIONS: Array<{ value: 'ALL' | RegistrationStatus; label: string }> = [
  { value: 'ALL', label: 'Tất cả trạng thái' },
  { value: 'Confirmed', label: 'Chính thức' },
  { value: 'Waitlisted', label: 'Danh sách chờ' },
  { value: 'Attended', label: 'Đã tham dự' },
  { value: 'NoShow', label: 'Vắng mặt' },
  { value: 'Excused', label: 'Vắng có phép' },
  { value: 'Cancelled', label: 'Đã hủy' },
];

const SURVEY_QUESTION_TITLES: Record<string, string> = {
  organizationQuality: 'Đánh giá công tác tổ chức',
  wouldRecommend: 'Sẵn sàng giới thiệu cho bạn bè',
};

export function EventRegistrationsPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const location = useLocation();
  const { token } = theme.useToken();
  const mode = useThemeStore((s) => s.theme);
  const isDark = mode === 'dark';
  const user = useAuthStore((s) => s.user);
  const [upgradeForm] = Form.useForm<{ seatLabel: string }>();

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
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState<'ALL' | RegistrationStatus>('ALL');
  const [loading, setLoading] = useState(true);

  // Student VIP Upgrade Modal
  const [upgradeTarget, setUpgradeTarget] = useState<EventParticipantItem | null>(null);
  const [updatingTierId, setUpdatingTierId] = useState<string | null>(null);

  // Feedback Analytics
  const [analytics, setAnalytics] = useState<EventFeedbackAnalytics | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [starFilter, setStarFilter] = useState<number>(0);

  // Suspicious Logs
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

  const gridStroke = isDark ? '#282D37' : '#E5E7EB';
  const axisTickColor = isDark ? '#9CA3AF' : '#6B7280';

  useEffect(() => {
    if (!eventId) return;
    let active = true;
    setLoadingPerms(true);
    eventPermissionsApi
      .getEventPermissions(eventId)
      .then((res) => {
        if (active) setPermOverview(res);
      })
      .catch(() => {
        if (active) setPermOverview(null);
      })
      .finally(() => {
        if (active) setLoadingPerms(false);
      });
    return () => {
      active = false;
    };
  }, [eventId]);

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
    } else if (
      (activeTab === 'feedbacks' || activeTab === 'suspicious') &&
      !canManageRegAndAppeals
    ) {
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
      toast.error(err instanceof Error ? err.message : 'Không tải được danh sách tham dự.');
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

  function openUpgradeModal(participant: EventParticipantItem) {
    setUpgradeTarget(participant);
    upgradeForm.setFieldsValue({ seatLabel: participant.seatLabel || 'VIP-SV01' });
  }

  async function handleConfirmUpgradeVip(values: { seatLabel: string }) {
    if (!upgradeTarget) return;
    const seat = values.seatLabel.trim() || 'VIP-SV';
    setUpdatingTierId(upgradeTarget.registrationId);
    try {
      await vipGuestsApi.updateRegistrationTier(upgradeTarget.registrationId, {
        tier: 'Vip',
        seatLabel: seat,
      });
      toast.success(`Đã nâng hạng vé của ${upgradeTarget.fullName} lên ★ VIP (${seat}).`);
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
    return summary.participants.filter((p) =>
      statusFilter === 'ALL' ? true : p.status === statusFilter
    );
  }, [summary, statusFilter]);

  const filteredFeedbacks = useMemo(() => {
    if (!analytics) return [];
    return starFilter === 0
      ? analytics.feedbacks
      : analytics.feedbacks.filter((f) => f.rating === starFilter);
  }, [analytics, starFilter]);

  const displayTitle = summary?.eventTitle || permOverview?.eventTitle || '';
  const displayedVipOccupied = vipStats?.occupiedVipCount ?? summary?.vipOccupiedCount ?? 0;
  const displayedVipCapacity = vipStats?.vipCapacity ?? summary?.vipCapacity ?? 0;

  const participantColumns: TableColumnsType<EventParticipantItem> = [
    {
      title: 'MSSV',
      dataIndex: 'studentCode',
      key: 'studentCode',
      width: 120,
      sorter: (a, b) => (a.studentCode ?? '').localeCompare(b.studentCode ?? ''),
      render: (code: string | null) =>
        code ? <Text code>{code}</Text> : <Text type="secondary">—</Text>,
    },
    {
      title: 'Họ tên / Khoa',
      dataIndex: 'fullName',
      key: 'fullName',
      sorter: (a, b) => a.fullName.localeCompare(b.fullName, 'vi'),
      render: (_, p) => (
        <div>
          <Text strong style={{ display: 'block', fontSize: 13 }}>
            {p.fullName}
          </Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {p.facultyName || p.email}
          </Text>
        </div>
      ),
    },
    {
      title: 'Mã vé',
      dataIndex: 'ticketCode',
      key: 'ticketCode',
      width: 170,
      render: (code: string | null) =>
        code ? (
          <Text code style={{ fontSize: 12 }}>
            {code}
          </Text>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: 'Hạng vé',
      key: 'tier',
      width: 160,
      render: (_, p) =>
        p.tier === 'Vip' ? (
          <Tag
            color="gold"
            icon={<CrownOutlined aria-hidden="true" />}
            style={{ marginInlineEnd: 0, fontWeight: 600 }}
          >
            ★ VIP{p.seatLabel ? ` · ${p.seatLabel}` : ''}
          </Tag>
        ) : (
          <Tag bordered={false} style={{ marginInlineEnd: 0 }}>
            Phổ thông
          </Tag>
        ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 130,
      render: (st: RegistrationStatus) => (
        <Tag color={STATUS_META[st].color} bordered={false} style={{ marginInlineEnd: 0 }}>
          {STATUS_META[st].label}
        </Tag>
      ),
    },
    {
      title: 'Điểm danh vào / ra',
      key: 'checkInTime',
      width: 195,
      render: (_, p) => (
        <div className="space-y-0.5 text-xs tabular-nums">
          <div>{p.checkInTime ? formatDateTime(p.checkInTime) : 'Chưa điểm danh'}</div>
          {p.checkOutTime ? (
            <Text type="secondary" style={{ fontSize: 11.5 }}>
              Ra: {formatDateTime(p.checkOutTime)}
            </Text>
          ) : null}
        </div>
      ),
    },
    ...(canManageVip
      ? [
          {
            title: 'Hạng VIP',
            key: 'vipAction',
            width: 140,
            align: 'right' as const,
            render: (_: unknown, p: EventParticipantItem) => {
              const isVip = p.tier === 'Vip';
              const canToggleTier = p.status === 'Confirmed' || p.status === 'Attended';
              const isBusy = updatingTierId === p.registrationId;
              if (!canToggleTier) return <Text type="secondary">—</Text>;
              if (isVip) {
                return (
                  <Popconfirm
                    title="Hạ hạng vé về Phổ thông?"
                    description={`Giải phóng ghế VIP của ${p.fullName}.`}
                    okText="Hạ hạng"
                    cancelText="Giữ nguyên"
                    onConfirm={() => void handleDowngradeStandard(p)}
                  >
                    <Button
                      size="small"
                      loading={isBusy}
                      icon={<ArrowDownOutlined aria-hidden="true" />}
                    >
                      Hạ Thường
                    </Button>
                  </Popconfirm>
                );
              }
              return (
                <Button
                  size="small"
                  loading={isBusy}
                  icon={<CrownOutlined aria-hidden="true" style={{ color: '#D97706' }} />}
                  onClick={() => openUpgradeModal(p)}
                >
                  Nâng VIP
                </Button>
              );
            },
          },
        ]
      : []),
  ];

  const feedbackColumns: TableColumnsType<FeedbackAnalyticsItem> = [
    {
      title: 'Sinh viên',
      key: 'student',
      width: 210,
      render: (_, fb) => (
        <div>
          <Space size={6}>
            <Text strong style={{ fontSize: 13 }}>
              {fb.studentFullName}
            </Text>
            {fb.isAnonymous ? (
              <Tag bordered={false} style={{ marginInlineEnd: 0, fontSize: 11 }}>
                Ẩn danh
              </Tag>
            ) : null}
          </Space>
          {fb.studentCode ? (
            <Text type="secondary" style={{ display: 'block', fontSize: 11.5, fontFamily: 'monospace' }}>
              {fb.studentCode}
            </Text>
          ) : null}
        </div>
      ),
    },
    {
      title: 'Đánh giá',
      dataIndex: 'rating',
      key: 'rating',
      width: 155,
      render: (val: number) => <Rate disabled value={val} style={{ fontSize: 13 }} />,
    },
    {
      title: 'Nội dung góp ý',
      dataIndex: 'comment',
      key: 'comment',
      render: (val?: string | null) =>
        val ? (
          <Text style={{ fontSize: 13 }}>{val}</Text>
        ) : (
          <Text type="secondary" italic style={{ fontSize: 12 }}>
            Không để lại nhận xét văn bản
          </Text>
        ),
    },
    {
      title: 'Thời gian',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 150,
      align: 'right',
      render: (iso: string) => (
        <span className="tabular-nums text-xs">{formatDateTime(iso)}</span>
      ),
    },
  ];

  const suspiciousColumns: TableColumnsType<SuspiciousCheckInLogItem> = [
    {
      title: 'Loại cảnh báo',
      dataIndex: 'attemptType',
      key: 'attemptType',
      width: 185,
      render: (type: SuspiciousCheckInAttemptType) => (
        <Tag color={SUSPICIOUS_LABELS[type].color} bordered={false} style={{ marginInlineEnd: 0 }}>
          {SUSPICIOUS_LABELS[type].label}
        </Tag>
      ),
    },
    {
      title: 'Sinh viên',
      key: 'student',
      width: 210,
      render: (_, log) => (
        <div>
          <Text strong style={{ display: 'block', fontSize: 13 }}>
            {log.studentName}
          </Text>
          <Text type="secondary" style={{ fontSize: 11.5 }}>
            {log.studentCode || '—'}
            {log.facultyName ? ` · ${log.facultyName}` : ''}
          </Text>
        </div>
      ),
    },
    {
      title: 'Chi tiết phát hiện',
      key: 'detail',
      render: (_, log) => (
        <div className="space-y-0.5">
          <Text style={{ fontSize: 12.5 }}>{log.detailMessage}</Text>
          <div className="flex flex-wrap gap-3 text-[11px]">
            {log.deviceFingerprintHash ? (
              <Text type="secondary" code style={{ fontSize: 11 }}>
                TB: {log.deviceFingerprintHash.slice(0, 14)}…
              </Text>
            ) : null}
            {log.distanceMeters != null ? (
              <Text type="secondary">Khoảng cách: {log.distanceMeters}m</Text>
            ) : null}
            {log.accuracyMeters != null ? (
              <Text type="secondary">Sai số GPS: ±{Math.round(log.accuracyMeters)}m</Text>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      title: 'Thời điểm',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 150,
      align: 'right',
      render: (iso: string) => (
        <span className="tabular-nums text-xs">{formatDateTime(iso)}</span>
      ),
    },
  ];

  const tabItems: TabsProps['items'] = [
    ...(canViewParticipants
      ? [
          {
            key: 'participants',
            label: (
              <Space size={6}>
                <TeamOutlined aria-hidden="true" />
                <button
                  type="button"
                  tabIndex={-1}
                  className="cursor-pointer border-0 bg-transparent p-0 font-inherit text-inherit"
                  onClick={() => setActiveTab('participants')}
                >
                  Danh sách Tham dự
                </button>
              </Space>
            ),
            children: (
              <div className="space-y-4 pt-1">
                <Row gutter={[12, 12]} align="middle">
                  <Col xs={24} md={14}>
                    <Input.Search
                      allowClear
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Tìm theo MSSV, Họ tên hoặc Mã vé..."
                    />
                  </Col>
                  <Col xs={24} md={10}>
                    <div className="flex items-center justify-end gap-2">
                      <Select<'ALL' | RegistrationStatus>
                        style={{ minWidth: 190 }}
                        value={statusFilter}
                        onChange={(val) => setStatusFilter(val)}
                        options={STATUS_OPTIONS}
                      />
                      {search || statusFilter !== 'ALL' ? (
                        <Button
                          type="link"
                          size="small"
                          onClick={() => {
                            setSearch('');
                            setStatusFilter('ALL');
                          }}
                        >
                          Xóa lọc
                        </Button>
                      ) : null}
                    </div>
                  </Col>
                </Row>

                <Table<EventParticipantItem>
                  rowKey="registrationId"
                  loading={loading}
                  columns={participantColumns}
                  dataSource={filteredParticipants}
                  pagination={
                    filteredParticipants.length > 15
                      ? { pageSize: 15, showSizeChanger: false }
                      : false
                  }
                  scroll={{ x: 860 }}
                  size="middle"
                  locale={{
                    emptyText: (
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description="Chưa có sinh viên đăng ký phù hợp với bộ lọc."
                      />
                    ),
                  }}
                />
              </div>
            ),
          },
        ]
      : []),
    ...(canManageVip && eventId
      ? [
          {
            key: 'vip',
            label: (
              <Space size={6}>
                <CrownOutlined aria-hidden="true" style={{ color: '#D97706' }} />
                <button
                  type="button"
                  tabIndex={-1}
                  className="cursor-pointer border-0 bg-transparent p-0 font-inherit text-inherit"
                  onClick={() => setActiveTab('vip')}
                >
                  Khách VIP &amp; Đại biểu
                </button>
                <Tag color="gold" bordered={false} style={{ marginInlineEnd: 0, fontSize: 11 }}>
                  {displayedVipOccupied}/{displayedVipCapacity}
                </Tag>
              </Space>
            ),
            children: (
              <div className="pt-1">
                <EventVipGuestsTab eventId={eventId} onStatsChanged={setVipStats} />
              </div>
            ),
          },
        ]
      : []),
    ...(canViewPermissionsTab && eventId
      ? [
          {
            key: 'permissions',
            label: (
              <Space size={6}>
                <SafetyOutlined aria-hidden="true" />
                <button
                  type="button"
                  tabIndex={-1}
                  className="cursor-pointer border-0 bg-transparent p-0 font-inherit text-inherit"
                  onClick={() => setActiveTab('permissions')}
                >
                  Phân quyền Sự kiện
                </button>
              </Space>
            ),
            children: (
              <div className="pt-1">
                <EventPermissionsTab eventId={eventId} onPermissionsChanged={setPermOverview} />
              </div>
            ),
          },
        ]
      : []),
    ...(canManageRegAndAppeals
      ? [
          {
            key: 'feedbacks',
            label: (
              <Space size={6}>
                <BarChartOutlined aria-hidden="true" />
                <button
                  type="button"
                  tabIndex={-1}
                  className="cursor-pointer border-0 bg-transparent p-0 font-inherit text-inherit"
                  onClick={() => setActiveTab('feedbacks')}
                >
                  Khảo sát &amp; Đánh giá
                </button>
              </Space>
            ),
            children: (
              <div className="space-y-5 pt-1">
                {loadingAnalytics ? (
                  <div className="flex justify-center py-12">
                    <Spin size="large" tip="Đang tổng hợp phân tích khảo sát..." />
                  </div>
                ) : !analytics ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="Chưa có dữ liệu khảo sát cho sự kiện này."
                  />
                ) : (
                  <>
                    <Row gutter={[16, 16]}>
                      <Col xs={12} sm={6}>
                        <Card size="small">
                          <Statistic
                            title="Tổng đã tham dự"
                            value={analytics.totalAttended}
                            valueStyle={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
                          />
                        </Card>
                      </Col>
                      <Col xs={12} sm={6}>
                        <Card size="small">
                          <Statistic
                            title="Lượt phản hồi"
                            value={analytics.totalFeedbacks}
                            valueStyle={{
                              fontWeight: 700,
                              color: token.colorPrimary,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          />
                        </Card>
                      </Col>
                      <Col xs={12} sm={6}>
                        <Card size="small">
                          <Statistic
                            title="Tỷ lệ phản hồi"
                            value={analytics.responseRatePercent}
                            suffix="%"
                            valueStyle={{
                              fontWeight: 700,
                              color: token.colorSuccess,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          />
                        </Card>
                      </Col>
                      <Col xs={12} sm={6}>
                        <Card size="small">
                          <Statistic
                            title="Điểm trung bình"
                            value={analytics.averageRating.toFixed(2)}
                            suffix="/ 5"
                            valueStyle={{
                              fontWeight: 700,
                              color: '#D97706',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          />
                          <Rate
                            disabled
                            allowHalf
                            value={analytics.averageRating}
                            style={{ fontSize: 12, marginTop: 4 }}
                          />
                        </Card>
                      </Col>
                    </Row>

                    <Row gutter={[16, 16]}>
                      <Col xs={24} lg={12}>
                        <Card size="small" title="Phân bố đánh giá (1 – 5 sao)">
                          <div className="h-56 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart
                                data={analytics.ratingDistribution.map((r) => ({
                                  name: `${r.rating} sao`,
                                  count: r.count,
                                }))}
                              >
                                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                                <XAxis dataKey="name" tick={{ fontSize: 12 }} stroke={axisTickColor} />
                                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} stroke={axisTickColor} />
                                <Tooltip formatter={(value) => [`${value ?? 0} lượt`, 'Số đánh giá']} />
                                <Bar dataKey="count" fill="#F36F21" radius={[4, 4, 0, 0]} />
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        </Card>
                      </Col>

                      <Col xs={24} lg={12}>
                        <Card size="small" title="Thống kê câu hỏi khảo sát">
                          {analytics.surveyBreakdown.length === 0 ? (
                            <Empty
                              image={Empty.PRESENTED_IMAGE_SIMPLE}
                              description="Chưa có dữ liệu câu hỏi khảo sát."
                            />
                          ) : (
                            <div className="space-y-4">
                              {analytics.surveyBreakdown.map((q) => (
                                <div key={q.questionKey} className="space-y-1">
                                  <Text strong style={{ fontSize: 12.5 }}>
                                    {SURVEY_QUESTION_TITLES[q.questionKey] || q.questionKey}
                                  </Text>
                                  <div className="h-36 w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                      <BarChart data={q.options} layout="vertical" margin={{ left: 10 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                                        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} stroke={axisTickColor} />
                                        <YAxis
                                          dataKey="answer"
                                          type="category"
                                          width={95}
                                          tick={{ fontSize: 11 }}
                                          stroke={axisTickColor}
                                        />
                                        <Tooltip
                                          formatter={(value, _name, item) => [
                                            `${value ?? 0} lượt (${(item?.payload as { percentage?: number } | undefined)?.percentage ?? 0}%)`,
                                            'Phản hồi',
                                          ]}
                                        />
                                        <Bar dataKey="count" fill="#0284C7" radius={[0, 4, 4, 0]} />
                                      </BarChart>
                                    </ResponsiveContainer>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </Card>
                      </Col>
                    </Row>

                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Text strong>
                          Bình luận &amp; Góp ý chi tiết ({filteredFeedbacks.length})
                        </Text>
                        <Segmented<number>
                          size="small"
                          value={starFilter}
                          onChange={(val) => setStarFilter(val)}
                          options={[
                            { value: 0, label: 'Tất cả' },
                            { value: 5, label: '5 ★' },
                            { value: 4, label: '4 ★' },
                            { value: 3, label: '3 ★' },
                            { value: 2, label: '2 ★' },
                            { value: 1, label: '1 ★' },
                          ]}
                        />
                      </div>

                      <Table<FeedbackAnalyticsItem>
                        rowKey="id"
                        columns={feedbackColumns}
                        dataSource={filteredFeedbacks}
                        pagination={
                          filteredFeedbacks.length > 10
                            ? { pageSize: 10, showSizeChanger: false }
                            : false
                        }
                        scroll={{ x: 700 }}
                        size="small"
                        locale={{
                          emptyText: (
                            <Empty
                              image={Empty.PRESENTED_IMAGE_SIMPLE}
                              description="Chưa có phản hồi nào khớp với bộ lọc số sao."
                            />
                          ),
                        }}
                      />
                    </div>
                  </>
                )}
              </div>
            ),
          },
          {
            key: 'suspicious',
            label: (
              <Space size={6}>
                <WarningOutlined aria-hidden="true" />
                <button
                  type="button"
                  tabIndex={-1}
                  className="cursor-pointer border-0 bg-transparent p-0 font-inherit text-inherit"
                  onClick={() => {
                    setActiveTab('suspicious');
                    void loadSuspiciousLogs();
                  }}
                >
                  Cảnh báo Gian lận
                </button>
                {suspiciousLogs.length > 0 ? (
                  <Badge count={suspiciousLogs.length} size="small" />
                ) : null}
              </Space>
            ),
            children: (
              <div className="space-y-4 pt-1">
                <Row gutter={[16, 16]}>
                  <Col xs={24} sm={8}>
                    <Card size="small">
                      <Statistic
                        title="Tổng lượt bị chặn"
                        value={suspiciousLogs.length}
                        valueStyle={{
                          fontWeight: 700,
                          color: suspiciousLogs.length > 0 ? token.colorError : token.colorText,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      />
                    </Card>
                  </Col>
                  <Col xs={24} sm={8}>
                    <Card size="small">
                      <Statistic
                        title="Nghi vấn quét hộ thiết bị"
                        value={
                          suspiciousLogs.filter((l) => l.attemptType === 'DeviceSharedAttempt')
                            .length
                        }
                        valueStyle={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
                      />
                    </Card>
                  </Col>
                  <Col xs={24} sm={8}>
                    <Card size="small">
                      <Statistic
                        title="Vi phạm bán kính / GPS"
                        value={
                          suspiciousLogs.filter((l) => l.attemptType !== 'DeviceSharedAttempt')
                            .length
                        }
                        valueStyle={{
                          fontWeight: 700,
                          color: token.colorWarning,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      />
                    </Card>
                  </Col>
                </Row>

                <Table<SuspiciousCheckInLogItem>
                  rowKey="id"
                  loading={loadingSuspicious}
                  columns={suspiciousColumns}
                  dataSource={suspiciousLogs}
                  pagination={
                    suspiciousLogs.length > 10 ? { pageSize: 10, showSizeChanger: false } : false
                  }
                  scroll={{ x: 760 }}
                  size="middle"
                  locale={{
                    emptyText: (
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description="Chưa ghi nhận hành vi điểm danh bất thường nào tại sự kiện này."
                      />
                    ),
                  }}
                />
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="space-y-2">
        <Link to={backPath}>
          <Button
            type="text"
            size="small"
            icon={<ArrowLeftOutlined aria-hidden="true" />}
            style={{ paddingInline: 4 }}
          >
            {isScopedRoute ? 'Quay lại Sự kiện được phân quyền' : 'Quay lại danh sách sự kiện'}
          </Button>
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <Title level={3} style={{ margin: 0, fontWeight: 700 }}>
              Trung tâm Điều hành Sự kiện{displayTitle ? ` — ${displayTitle}` : ''}
            </Title>
            <Text type="secondary" style={{ fontSize: 13.5 }}>
              Quản lý danh sách sinh viên, Khách VIP &amp; Đại biểu, Ma trận phân quyền cô lập,
              Khảo sát và Chống điểm danh hộ.
            </Text>
          </div>

          {eventId ? (
            <Space size={8} wrap>
              {canManageRegAndAppeals ? (
                <Button
                  icon={<DownloadOutlined aria-hidden="true" />}
                  loading={exportingExcel}
                  onClick={() => void handleExportExcel()}
                >
                  Xuất Excel ĐRL
                </Button>
              ) : null}
              {canProjectLiveQr ? (
                <Link to={liveQrPath}>
                  <Button type="primary" icon={<QrcodeOutlined aria-hidden="true" />}>
                    Màn hình Chiếu QR động
                  </Button>
                </Link>
              ) : null}
            </Space>
          ) : null}
        </div>
      </div>

      {/* Compact 5-Statistic Strip */}
      {summary ? (
        <Card size="small">
          <Row gutter={[16, 12]}>
            <Col xs={12} sm={8} lg={5}>
              <Statistic
                title="Sức chứa SV"
                value={summary.maxCapacity}
                valueStyle={{ fontSize: 20, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
              />
            </Col>
            <Col xs={12} sm={8} lg={5}>
              <Statistic
                title="Chính thức"
                value={summary.confirmedCount}
                valueStyle={{
                  fontSize: 20,
                  fontWeight: 700,
                  color: token.colorSuccess,
                  fontVariantNumeric: 'tabular-nums',
                }}
              />
            </Col>
            <Col xs={12} sm={8} lg={5}>
              <Statistic
                title="Danh sách chờ"
                value={summary.waitlistedCount}
                valueStyle={{
                  fontSize: 20,
                  fontWeight: 700,
                  color: token.colorWarning,
                  fontVariantNumeric: 'tabular-nums',
                }}
              />
            </Col>
            <Col xs={12} sm={12} lg={5}>
              <Statistic
                title="Đã tham dự"
                value={summary.attendedCount}
                valueStyle={{
                  fontSize: 20,
                  fontWeight: 700,
                  color: token.colorPrimary,
                  fontVariantNumeric: 'tabular-nums',
                }}
              />
            </Col>
            <Col xs={24} sm={12} lg={4}>
              <Statistic
                title="Vắng mặt"
                value={summary.noShowCount}
                valueStyle={{
                  fontSize: 20,
                  fontWeight: 700,
                  color: token.colorError,
                  fontVariantNumeric: 'tabular-nums',
                }}
              />
            </Col>
          </Row>
        </Card>
      ) : null}

      {/* Main 5-Tab Hub */}
      <Card styles={{ body: { paddingTop: 6 } }}>
        {loadingPerms ? (
          <div className="flex justify-center py-12">
            <Spin tip="Đang tải quyền điều hành sự kiện..." />
          </div>
        ) : (
          <Tabs
            activeKey={activeTab}
            onChange={(key) => {
              const nextKey = key as ManageTab;
              setActiveTab(nextKey);
              if (nextKey === 'suspicious') {
                void loadSuspiciousLogs();
              }
            }}
            items={tabItems}
          />
        )}
      </Card>

      {/* Upgrade Student to VIP Modal */}
      <Modal
        open={Boolean(upgradeTarget)}
        onCancel={() => {
          if (!updatingTierId) setUpgradeTarget(null);
        }}
        centered
        width={440}
        destroyOnClose
        title={
          <Space size={8}>
            <CrownOutlined aria-hidden="true" style={{ color: '#D97706' }} />
            <span>Nâng hạng vé VIP cho Sinh viên</span>
          </Space>
        }
        okText="Xác nhận Nâng VIP"
        cancelText="Hủy"
        confirmLoading={Boolean(updatingTierId)}
        onOk={() => upgradeForm.submit()}
      >
        {upgradeTarget ? (
          <div className="space-y-4 pt-2">
            <Alert
              type="info"
              showIcon
              message={`${upgradeTarget.fullName}${upgradeTarget.studentCode ? ` (${upgradeTarget.studentCode})` : ''}`}
              description={`Mã vé hiện tại: ${upgradeTarget.ticketCode || '—'}`}
            />
            <Form<{ seatLabel: string }>
              form={upgradeForm}
              layout="vertical"
              requiredMark={false}
              onFinish={(vals) => void handleConfirmUpgradeVip(vals)}
            >
              <Form.Item
                name="seatLabel"
                label="Vị trí ghế ưu tiên VIP"
                rules={[{ required: true, message: 'Vui lòng nhập vị trí ghế VIP.' }]}
              >
                <Input
                  maxLength={50}
                  placeholder="VD: VIP-SV01 hoặc Hàng A-05"
                  style={{ fontFamily: 'monospace', fontWeight: 600 }}
                />
              </Form.Item>
            </Form>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

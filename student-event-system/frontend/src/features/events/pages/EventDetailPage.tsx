import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AimOutlined,
  ArrowLeftOutlined,
  BankOutlined,
  CalendarOutlined,
  ControlOutlined,
  CrownOutlined,
  DeleteOutlined,
  DownloadOutlined,
  DownOutlined,
  EnvironmentOutlined,
  ExportOutlined,
  FileTextOutlined,
  QrcodeOutlined,
  ScanOutlined,
} from '@ant-design/icons';
import {
  Affix,
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Divider,
  Dropdown,
  Grid,
  Popconfirm,
  Progress,
  Result,
  Row,
  Skeleton,
  Space,
  Statistic,
  Tabs,
  Tag,
  Typography,
  theme,
} from 'antd';
import type { DescriptionsProps, MenuProps, TabsProps } from 'antd';
import { EventCover } from '@/components/ui/EventCover';
import { EventLocationMap, StudentMapPosition } from '@/components/ui/EventLocationMap';
import { hasEventPermission } from '@/features/event-permissions/types';
import { eventsApi } from '@/features/events/api';
import { EventDetail, EventStatus } from '@/features/events/types';
import { registrationsApi } from '@/features/registrations/api';
import { TicketQrModal } from '@/features/registrations/components/TicketQrModal';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import { buildGoogleCalendarUrl, downloadEventIcs } from '@/utils/calendarExport';
import { formatDateTime } from '@/utils/formatDate';
import { getRegistrationStatusLabel } from '@/utils/labels';

const { Title, Text, Paragraph } = Typography;

const EVENT_STATUS_META: Record<EventStatus, { label: string; color: string }> = {
  Draft: { label: 'Bản nháp', color: 'default' },
  Pending: { label: 'Chờ phê duyệt', color: 'warning' },
  Approved: { label: 'Đang mở công bố', color: 'success' },
  Rejected: { label: 'Bị từ chối', color: 'error' },
  Cancelled: { label: 'Đã hủy', color: 'error' },
  Completed: { label: 'Đã kết thúc', color: 'blue' },
};

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { token } = theme.useToken();
  const screens = Grid.useBreakpoint();
  const user = useAuthStore((s) => s.user);

  const [event, setEvent] = useState<EventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [ticketModalOpen, setTicketModalOpen] = useState(false);
  const [realStudentPos, setRealStudentPos] = useState<StudentMapPosition | null>(null);
  const [locatingStudent, setLocatingStudent] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    try {
      setEvent(await eventsApi.getById(id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được chi tiết sự kiện.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  function handleLocateMeOnMap() {
    if (!navigator.geolocation) {
      toast.error('Trình duyệt không hỗ trợ định vị GPS.');
      return;
    }
    setLocatingStudent(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setRealStudentPos({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
          label: 'Vị trí GPS của bạn',
        });
        toast.success('Đã xác định vị trí của bạn trên bản đồ.');
        setLocatingStudent(false);
      },
      () => {
        toast.error('Không thể lấy tọa độ GPS. Vui lòng cấp quyền định vị cho trình duyệt.');
        setLocatingStudent(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handleRegister() {
    if (!event) return;
    if (!user) {
      navigate('/login', { state: { from: location } });
      return;
    }

    setSubmitting(true);
    try {
      const reg = await registrationsApi.register(event.id);
      if (reg.status === 'Confirmed') {
        toast.success(`Đăng ký thành công! Mã vé của bạn: ${reg.ticketCode}`);
      } else {
        toast.info('Sự kiện đã đủ chỗ. Bạn đã được thêm vào danh sách chờ.');
      }
      await loadDetail();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Đăng ký thất bại.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmCancel() {
    if (!event) return;
    setSubmitting(true);
    try {
      await registrationsApi.cancel(event.id);
      toast.success('Đã hủy đăng ký sự kiện.');
      await loadDetail();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Hủy đăng ký thất bại.');
    } finally {
      setSubmitting(false);
    }
  }

  const calendarMenuItems: MenuProps['items'] = useMemo(() => {
    if (!event) return [];
    const calPayload = {
      id: event.id,
      title: event.title,
      description: event.description,
      location: event.locationName,
      startTime: event.startTime,
      endTime: event.endTime,
    };
    return [
      {
        key: 'ics',
        icon: <DownloadOutlined aria-hidden="true" />,
        label: 'Tải tệp lịch (.ics)',
        onClick: () => downloadEventIcs(calPayload),
      },
      {
        key: 'google',
        icon: <ExportOutlined aria-hidden="true" />,
        label: (
          <a
            href={buildGoogleCalendarUrl(calPayload)}
            target="_blank"
            rel="noopener noreferrer"
          >
            Thêm vào Google Calendar
          </a>
        ),
      },
    ];
  }, [event]);

  if (loading) {
    return (
      <Row gutter={[24, 24]}>
        <Col xs={24} lg={16}>
          <Card>
            <Skeleton.Image active style={{ width: '100%', height: 240, marginBottom: 16 }} />
            <Skeleton active paragraph={{ rows: 6 }} />
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card>
            <Skeleton active paragraph={{ rows: 5 }} />
          </Card>
        </Col>
      </Row>
    );
  }

  if (!event) {
    return (
      <Card>
        <Result
          status="404"
          title="Không tìm thấy sự kiện"
          subTitle="Sự kiện này không tồn tại hoặc đã bị gỡ bỏ khỏi hệ thống."
          extra={
            <Button type="primary" onClick={() => navigate('/events')}>
              Quay lại Cổng sự kiện
            </Button>
          }
        />
      </Card>
    );
  }

  const isFull = event.availableSlots <= 0;
  const fillPercent = Math.min(
    100,
    Math.round((event.registeredCount / Math.max(1, event.maxCapacity)) * 100)
  );
  const myStatus = event.currentUserRegistrationStatus;
  const isRegisteredActive = myStatus === 'Confirmed' || myStatus === 'Waitlisted';
  const hasGpsCoords = event.latitude != null && event.longitude != null;

  const isStaff = user?.role === 'Admin' || user?.role === 'EventManager';
  const staffPrefix = user?.role === 'Admin' ? '/admin' : '/manager';
  const myPerms = event.myEffectivePermissions ?? [];
  const canProjectLiveQr =
    (event.status === 'Approved' || event.status === 'Completed') &&
    (isStaff || hasEventPermission(myPerms, 'ProjectLiveQr'));
  const canOpenManageHub =
    isStaff ||
    hasEventPermission(myPerms, 'ManageRegistrationsAndAppeals') ||
    hasEventPermission(myPerms, 'ManageVip') ||
    hasEventPermission(myPerms, 'ManagePermissions');
  const canOperateScanner =
    user?.role === 'TicketScanner' ||
    isStaff ||
    hasEventPermission(myPerms, 'OperateScanner');

  const liveQrPath = isStaff
    ? `${staffPrefix}/events/${event.id}/live-qr`
    : `/scoped-events/${event.id}/live-qr`;
  const managePath = isStaff
    ? `${staffPrefix}/events/${event.id}/registrations`
    : `/scoped-events/${event.id}/manage`;
  const scannerPath =
    user?.role === 'TicketScanner'
      ? `/scanner?eventId=${event.id}`
      : isStaff
        ? `${staffPrefix}/scan-ticket?eventId=${event.id}`
        : `/scoped-events/scan-ticket?eventId=${event.id}`;

  const statusMeta = EVENT_STATUS_META[event.status];

  const detailDescriptions: DescriptionsProps['items'] = [
    {
      key: 'time',
      label: 'Thời gian tổ chức',
      span: 2,
      children: (
        <span className="tabular-nums font-medium">
          {formatDateTime(event.startTime)} — {formatDateTime(event.endTime)}
        </span>
      ),
    },
    {
      key: 'deadline',
      label: 'Hạn đăng ký',
      children: <span className="tabular-nums">{formatDateTime(event.registrationDeadline)}</span>,
    },
    {
      key: 'checkinRule',
      label: 'Quy định điểm danh',
      children: event.requireCheckOut ? (
        <Tag color="warning" bordered={false} style={{ marginInlineEnd: 0 }}>
          Điểm danh 2 lượt (Vào &amp; Ra)
        </Tag>
      ) : (
        <Tag color="success" bordered={false} style={{ marginInlineEnd: 0 }}>
          Điểm danh 1 lượt (Vào)
        </Tag>
      ),
    },
    {
      key: 'location',
      label: 'Địa điểm tổ chức',
      span: 2,
      children: (
        <span>
          <Text strong>{event.locationName}</Text>{' '}
          <Text type="secondary" style={{ fontSize: 12 }}>
            (bán kính GPS: {event.checkInRadiusMeters}m)
          </Text>
        </span>
      ),
    },
    {
      key: 'faculty',
      label: 'Khoa / Đơn vị chủ trì',
      children: (
        <Link to={`/faculties/${event.facultyId}`} className="inline-flex items-center gap-1 font-medium">
          <BankOutlined aria-hidden="true" />
          <span>{event.facultyName}</span>
        </Link>
      ),
    },
    {
      key: 'manager',
      label: 'Chủ nhiệm sự kiện',
      children: <Text strong>{event.managerName}</Text>,
    },
    ...(event.vipCapacity && event.vipCapacity > 0
      ? [
          {
            key: 'vipCapacity',
            label: 'Quỹ ghế Đại biểu VIP',
            span: 2,
            children: (
              <Tag color="gold" bordered={false} icon={<CrownOutlined aria-hidden="true" />}>
                {event.vipOccupiedCount ?? 0} / {event.vipCapacity} ghế VIP đã phân bổ
              </Tag>
            ),
          },
        ]
      : []),
    ...(isStaff && event.assignedScanners && event.assignedScanners.length > 0
      ? [
          {
            key: 'scanners',
            label: `Tổ Soát vé (${event.assignedScanners.length})`,
            span: 2,
            children: (
              <Space size={[6, 6]} wrap>
                {event.assignedScanners.map((sc) => (
                  <Tag key={sc.userId} bordered={false} style={{ marginInlineEnd: 0 }}>
                    {sc.fullName}
                    {sc.staffCode ? ` (${sc.staffCode})` : ''}
                  </Tag>
                ))}
              </Space>
            ),
          },
        ]
      : []),
  ];

  const contentTabs: TabsProps['items'] = [
    {
      key: 'content',
      label: (
        <Space size={6}>
          <FileTextOutlined aria-hidden="true" />
          <span>Nội dung &amp; Yêu cầu tham dự</span>
        </Space>
      ),
      children: (
        <div className="space-y-4 pt-1">
          <Paragraph
            style={{
              whiteSpace: 'pre-line',
              marginBottom: 0,
              lineHeight: 1.7,
              color: token.colorText,
            }}
          >
            {event.description}
          </Paragraph>

          <Alert
            type="info"
            showIcon
            message="Quy định tích lũy Điểm rèn luyện & Điểm danh"
            description={`Sinh viên tham dự hoàn chỉnh sự kiện sẽ được cộng +${event.drlPoints} điểm rèn luyện thuộc nhóm tiêu chí "${event.drlCategoryName}". ${
              event.requireCheckOut
                ? 'Sự kiện yêu cầu điểm danh cả lượt vào và lượt ra cuối giờ.'
                : 'Sự kiện yêu cầu xác thực điểm danh qua Người Soát Vé tại cổng hoặc quét mã QR động 30 giây tại hội trường.'
            }`}
          />
        </div>
      ),
    },
    {
      key: 'map',
      label: (
        <Space size={6}>
          <EnvironmentOutlined aria-hidden="true" />
          <span>Bản đồ GPS &amp; Bán kính điểm danh</span>
        </Space>
      ),
      children: hasGpsCoords ? (
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Text type="secondary" style={{ fontSize: 12.5 }}>
              Sinh viên cần ở trong bán kính <strong>{event.checkInRadiusMeters}m</strong> quanh vị trí
              hội trường để tự quét mã QR động hợp lệ.
            </Text>
            <Button
              size="small"
              icon={<AimOutlined aria-hidden="true" />}
              loading={locatingStudent}
              onClick={handleLocateMeOnMap}
            >
              {realStudentPos ? 'Cập nhật vị trí của tôi' : 'Đối chiếu vị trí của tôi'}
            </Button>
          </div>
          <EventLocationMap
            latitude={event.latitude}
            longitude={event.longitude}
            radiusMeters={event.checkInRadiusMeters}
            locationName={event.locationName}
            editable={false}
            studentPosition={realStudentPos}
            heightClass="h-72"
          />
        </div>
      ) : (
        <Alert
          type="warning"
          showIcon
          message="Sự kiện chưa gắn tọa độ GPS cụ thể"
          description={`Địa điểm tổ chức: ${event.locationName}. Vui lòng xuất trình vé QR cá nhân cho Người Soát Vé tại cổng hội trường.`}
        />
      ),
    },
  ];

  const actionCard = (
    <Card>
      <div className="space-y-4">
        {/* Capacity Statistics */}
        <Row gutter={12}>
          <Col span={12}>
            <Statistic
              title="Đã đăng ký"
              value={event.registeredCount}
              suffix={`/ ${event.maxCapacity}`}
              valueStyle={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
            />
          </Col>
          <Col span={12}>
            <Statistic
              title="Chỗ còn trống"
              value={Math.max(0, event.availableSlots)}
              valueStyle={{
                fontSize: 22,
                fontWeight: 700,
                color: isFull ? token.colorWarning : token.colorSuccess,
                fontVariantNumeric: 'tabular-nums',
              }}
            />
          </Col>
        </Row>

        <Progress
          percent={fillPercent}
          size="small"
          strokeColor={isFull ? token.colorWarning : token.colorPrimary}
        />

        {/* Current User Registration Status */}
        {myStatus ? (
          <Alert
            type={myStatus === 'Confirmed' || myStatus === 'Attended' ? 'success' : 'warning'}
            showIcon
            message={`Trạng thái của bạn: ${getRegistrationStatusLabel(myStatus)}`}
            description={
              event.currentUserTicketTier === 'Vip'
                ? `Hạng vé: ★ VÉ VIP${event.currentUserSeatLabel ? ` · Ghế ${event.currentUserSeatLabel}` : ''}`
                : undefined
            }
          />
        ) : null}

        {/* Student Actions */}
        {(!user || user.role === 'Student') && event.status === 'Approved' ? (
          <Space direction="vertical" size={10} style={{ width: '100%' }}>
            {!myStatus ? (
              <Button
                type="primary"
                size="large"
                block
                loading={submitting}
                onClick={() => void handleRegister()}
              >
                {isFull
                  ? 'Vào danh sách chờ (Waitlist)'
                  : `Đăng ký tham gia (+${event.drlPoints} ĐRL)`}
              </Button>
            ) : null}

            {myStatus === 'Confirmed' && event.currentUserTicketCode ? (
              <>
                <Button
                  type="primary"
                  size="large"
                  block
                  icon={<QrcodeOutlined aria-hidden="true" />}
                  onClick={() => setTicketModalOpen(true)}
                >
                  Xem vé QR
                </Button>
                <Link to={`/student/checkin?eventId=${event.id}`} className="block">
                  <Button size="large" block icon={<ScanOutlined aria-hidden="true" />}>
                    Quét QR màn chiếu
                  </Button>
                </Link>
              </>
            ) : null}

            <Dropdown menu={{ items: calendarMenuItems }} trigger={['click']}>
              <Button block icon={<CalendarOutlined aria-hidden="true" />}>
                <Space size={6}>
                  <span>Lưu vào lịch</span>
                  <DownOutlined aria-hidden="true" style={{ fontSize: 11 }} />
                </Space>
              </Button>
            </Dropdown>

            {isRegisteredActive ? (
              <Popconfirm
                title="Xác nhận hủy đăng ký vé?"
                description="Suất trống sẽ được tự động nhường cho sinh viên tiếp theo trong danh sách chờ."
                okText="Xác nhận hủy vé"
                cancelText="Giữ lại"
                okButtonProps={{ danger: true, loading: submitting }}
                onConfirm={() => void handleConfirmCancel()}
              >
                <Button
                  danger
                  block
                  disabled={submitting}
                  icon={<DeleteOutlined aria-hidden="true" />}
                >
                  Hủy đăng ký
                </Button>
              </Popconfirm>
            ) : null}
          </Space>
        ) : null}

        {/* Staff / Scoped Permission Actions */}
        {user && (canProjectLiveQr || canOpenManageHub || canOperateScanner) ? (
          <>
            {user.role === 'Student' ? <Divider style={{ marginBlock: 8 }} /> : null}
            <div className="space-y-2.5">
              <Text type="secondary" strong style={{ fontSize: 12 }}>
                Tác nghiệp Điều hành Sự kiện
              </Text>
              <Space direction="vertical" size={8} style={{ width: '100%' }}>
                {canProjectLiveQr ? (
                  <Link to={liveQrPath} className="block">
                    <Button
                      type={user.role === 'Student' ? 'default' : 'primary'}
                      size="large"
                      block
                      icon={<QrcodeOutlined aria-hidden="true" />}
                    >
                      Chiếu QR Hội trường
                    </Button>
                  </Link>
                ) : null}

                {canOpenManageHub ? (
                  <Link to={managePath} className="block">
                    <Button block icon={<ControlOutlined aria-hidden="true" />}>
                      Điều hành &amp; Danh sách tham dự
                    </Button>
                  </Link>
                ) : null}

                {canOperateScanner ? (
                  <Link to={scannerPath} className="block">
                    <Button block icon={<ScanOutlined aria-hidden="true" />}>
                      Mở Trạm Soát Vé
                    </Button>
                  </Link>
                ) : null}
              </Space>
            </div>
          </>
        ) : null}

        {user && user.role !== 'Student' ? (
          <Dropdown menu={{ items: calendarMenuItems }} trigger={['click']}>
            <Button block icon={<CalendarOutlined aria-hidden="true" />}>
              <Space size={6}>
                <span>Lưu lịch sự kiện</span>
                <DownOutlined aria-hidden="true" style={{ fontSize: 11 }} />
              </Space>
            </Button>
          </Dropdown>
        ) : null}
      </div>
    </Card>
  );

  return (
    <div className="space-y-4">
      <div>
        <Button
          type="text"
          size="small"
          icon={<ArrowLeftOutlined aria-hidden="true" />}
          onClick={() => navigate(isStaff ? `${staffPrefix}/events` : '/events')}
          style={{ paddingInline: 4 }}
        >
          {isStaff ? 'Quay lại Quản lý sự kiện' : 'Quay lại danh sách sự kiện'}
        </Button>
      </div>

      <Row gutter={[24, 24]} align="top">
        {/* Left Main Content Column */}
        <Col xs={24} lg={16}>
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Card
              styles={{ body: { padding: 20 } }}
              cover={
                <div
                  className="aspect-video max-h-[340px] w-full overflow-hidden"
                  style={{ background: token.colorBgLayout }}
                >
                  <EventCover
                    posterUrl={event.posterUrl}
                    title={event.title}
                    drlCategoryName={event.drlCategoryName}
                    facultyName={event.facultyName}
                    size="hero"
                    priority
                  />
                </div>
              }
            >
              <div className="space-y-4">
                <Space size={[6, 6]} wrap>
                  <Tag color={statusMeta.color} bordered={false} style={{ marginInlineEnd: 0 }}>
                    {statusMeta.label}
                  </Tag>
                  <Tag
                    color="orange"
                    bordered={false}
                    style={{ marginInlineEnd: 0, fontWeight: 600 }}
                  >
                    +{event.drlPoints} điểm RL
                  </Tag>
                  <Tag bordered={false} style={{ marginInlineEnd: 0 }}>
                    {event.drlCategoryName}
                  </Tag>
                  {event.semesterCode ? (
                    <Tag color="blue" bordered={false} style={{ marginInlineEnd: 0 }}>
                      HK {event.semesterCode}
                    </Tag>
                  ) : null}
                  {event.currentUserTicketTier === 'Vip' ? (
                    <Tag
                      color="gold"
                      icon={<CrownOutlined aria-hidden="true" />}
                      style={{ marginInlineEnd: 0, fontWeight: 600 }}
                    >
                      ★ VÉ VIP{event.currentUserSeatLabel ? ` · ${event.currentUserSeatLabel}` : ''}
                    </Tag>
                  ) : null}
                </Space>

                <Title level={2} style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>
                  {event.title}
                </Title>

                <Descriptions
                  bordered
                  size="small"
                  column={{ xs: 1, sm: 2 }}
                  items={detailDescriptions}
                />
              </div>
            </Card>

            <Card>
              <Tabs defaultActiveKey="content" items={contentTabs} />
            </Card>
          </Space>
        </Col>

        {/* Right Sticky Action Column */}
        <Col xs={24} lg={8}>
          {screens.lg ? <Affix offsetTop={76}>{actionCard}</Affix> : actionCard}
        </Col>
      </Row>

      {event.currentUserTicketCode ? (
        <TicketQrModal
          open={ticketModalOpen}
          onClose={() => setTicketModalOpen(false)}
          eventId={event.id}
          eventTitle={event.title}
          ticketCode={event.currentUserTicketCode}
          eventStartTime={event.startTime}
          eventEndTime={event.endTime}
          eventLocation={event.locationName}
          tier={event.currentUserTicketTier ?? 'Standard'}
          seatLabel={event.currentUserSeatLabel}
        />
      ) : null}
    </div>
  );
}

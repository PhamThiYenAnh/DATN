import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BarsOutlined,
  CalendarOutlined,
  CrownOutlined,
  DeleteOutlined,
  EnvironmentOutlined,
  FileProtectOutlined,
  QrcodeOutlined,
  SafetyCertificateOutlined,
  ScanOutlined,
  ScheduleOutlined,
  StarOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Badge,
  Button,
  Card,
  Empty,
  List,
  Popconfirm,
  Segmented,
  Skeleton,
  Space,
  Tabs,
  Tag,
  Typography,
  theme,
} from 'antd';
import type { TabsProps } from 'antd';
import { CalendarDisplayEvent, EventCalendar } from '@/components/ui/EventCalendar';
import { SubmitAppealModal } from '@/features/appeals/components/SubmitAppealModal';
import { certificatesApi } from '@/features/certificates/api';
import { FeedbackModal } from '@/features/certificates/components/FeedbackModal';
import { registrationsApi } from '@/features/registrations/api';
import { TicketQrModal } from '@/features/registrations/components/TicketQrModal';
import { RegistrationItem, RegistrationStatus } from '@/features/registrations/types';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';

const { Title, Text } = Typography;

type TabKey = 'upcoming' | 'waitlist' | 'history';

const APPEAL_WINDOW_MS = 72 * 60 * 60 * 1000;

const STATUS_META: Record<RegistrationStatus, { label: string; color: string }> = {
  Confirmed: { label: 'Đã xác nhận', color: 'success' },
  Waitlisted: { label: 'Danh sách chờ', color: 'warning' },
  Cancelled: { label: 'Đã hủy', color: 'default' },
  Attended: { label: 'Đã tham dự', color: 'blue' },
  NoShow: { label: 'Vắng mặt', color: 'error' },
  Excused: { label: 'Vắng có phép', color: 'orange' },
};

export function MyRegistrationsPage() {
  const navigate = useNavigate();
  const { token } = theme.useToken();

  const [items, setItems] = useState<RegistrationItem[]>([]);
  const [activeTab, setActiveTab] = useState<TabKey>('upcoming');
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [loading, setLoading] = useState(true);
  const [qrTicket, setQrTicket] = useState<RegistrationItem | null>(null);
  const [feedbackReg, setFeedbackReg] = useState<RegistrationItem | null>(null);
  const [appealReg, setAppealReg] = useState<RegistrationItem | null>(null);
  const [cancellingEventId, setCancellingEventId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await registrationsApi.getMyRegistrations());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được danh sách vé.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCancelRegistration(reg: RegistrationItem) {
    setCancellingEventId(reg.eventId);
    try {
      await registrationsApi.cancel(reg.eventId);
      toast.success('Đã hủy đăng ký sự kiện.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể hủy đăng ký.');
    } finally {
      setCancellingEventId(null);
    }
  }

  async function handleDownloadCert(certId: string, code: string) {
    try {
      await certificatesApi.downloadPdf(certId, `Certificate_${code}.pdf`);
      toast.success('Đang tải tệp PDF chứng nhận.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được chứng nhận.');
    }
  }

  const upcomingItems = useMemo(
    () => items.filter((r) => r.status === 'Confirmed'),
    [items]
  );
  const waitlistItems = useMemo(
    () => items.filter((r) => r.status === 'Waitlisted'),
    [items]
  );
  const historyItems = useMemo(
    () =>
      items.filter(
        (r) =>
          r.status === 'Attended' ||
          r.status === 'Cancelled' ||
          r.status === 'NoShow' ||
          r.status === 'Excused'
      ),
    [items]
  );

  const visibleItems =
    activeTab === 'upcoming'
      ? upcomingItems
      : activeTab === 'waitlist'
        ? waitlistItems
        : historyItems;

  const myCalendarEvents = useMemo<CalendarDisplayEvent[]>(() => {
    return items
      .filter((r) => r.status !== 'Cancelled')
      .map((r) => ({
        id: r.id,
        eventId: r.eventId,
        title: r.eventTitle,
        startTime: r.eventStartTime,
        endTime: r.eventEndTime,
        locationName: r.eventLocation,
        badgeText: `${STATUS_META[r.status].label} · +${r.drlPoints} ĐRL`,
        tone: r.status === 'Confirmed' || r.status === 'Attended' ? 'registered' : 'default',
      }));
  }, [items]);

  const tabItems: TabsProps['items'] = [
    {
      key: 'upcoming',
      label: (
        <Space size={6}>
          <button
            type="button"
            tabIndex={-1}
            className="cursor-pointer border-0 bg-transparent p-0 font-inherit text-inherit"
            onClick={() => setActiveTab('upcoming')}
          >
            Sắp diễn ra
          </button>
          <Badge
            count={upcomingItems.length}
            showZero
            color={activeTab === 'upcoming' ? token.colorPrimary : token.colorTextQuaternary}
          />
        </Space>
      ),
    },
    {
      key: 'waitlist',
      label: (
        <Space size={6}>
          <button
            type="button"
            tabIndex={-1}
            className="cursor-pointer border-0 bg-transparent p-0 font-inherit text-inherit"
            onClick={() => setActiveTab('waitlist')}
          >
            Danh sách chờ
          </button>
          <Badge
            count={waitlistItems.length}
            showZero
            color={activeTab === 'waitlist' ? token.colorWarning : token.colorTextQuaternary}
          />
        </Space>
      ),
    },
    {
      key: 'history',
      label: (
        <Space size={6}>
          <button
            type="button"
            tabIndex={-1}
            className="cursor-pointer border-0 bg-transparent p-0 font-inherit text-inherit"
            onClick={() => setActiveTab('history')}
          >
            Lịch sử
          </button>
          <Badge
            count={historyItems.length}
            showZero
            color={activeTab === 'history' ? token.colorPrimary : token.colorTextQuaternary}
          />
        </Space>
      ),
    },
  ];

  if (loading) {
    return (
      <Card>
        <Skeleton active paragraph={{ rows: 6 }} />
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Title level={3} style={{ margin: 0, fontWeight: 700 }}>
            Vé sự kiện của tôi
          </Title>
          <Text type="secondary" style={{ fontSize: 13.5 }}>
            Quản lý vé điện tử QR xuất trình tại cổng hội trường, vị trí hàng chờ và lịch sử tham dự.
          </Text>
        </div>

        <Segmented<'list' | 'calendar'>
          value={viewMode}
          onChange={(val) => setViewMode(val)}
          options={[
            {
              value: 'list',
              label: 'Danh sách',
              icon: <BarsOutlined aria-hidden="true" />,
            },
            {
              value: 'calendar',
              label: 'Thời khóa biểu',
              icon: <ScheduleOutlined aria-hidden="true" />,
            },
          ]}
        />
      </div>

      {viewMode === 'calendar' ? (
        <EventCalendar
          events={myCalendarEvents}
          onEventClick={(eventId) => navigate(`/events/${eventId}`)}
          initialView="month"
          showLegend={false}
        />
      ) : (
        <Card styles={{ body: { paddingTop: 6 } }}>
          <Tabs
            activeKey={activeTab}
            onChange={(key) => setActiveTab(key as TabKey)}
            items={tabItems}
          />

          {visibleItems.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="Không có lượt đăng ký nào trong mục này."
              style={{ marginBlock: 28 }}
            >
              <Link to="/events">
                <Button type="primary">Khám phá sự kiện đang mở</Button>
              </Link>
            </Empty>
          ) : (
            <List<RegistrationItem>
              itemLayout="vertical"
              dataSource={visibleItems}
              renderItem={(reg) => {
                const meta = STATUS_META[reg.status];
                const isVip = reg.tier === 'Vip';
                const noShowRefMs = new Date(reg.updatedAt || reg.eventEndTime).getTime();
                const canSubmitAppeal =
                  reg.status === 'NoShow' &&
                  !reg.appealId &&
                  Date.now() - noShowRefMs <= APPEAL_WINDOW_MS;

                return (
                  <List.Item
                    key={reg.id}
                    style={{
                      paddingBlock: 16,
                      paddingInline: 4,
                      borderBlockEnd: `1px solid ${token.colorBorderSecondary}`,
                    }}
                  >
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <Space size={[6, 6]} wrap>
                          <Tag color={meta.color} bordered={false} style={{ marginInlineEnd: 0 }}>
                            {meta.label}
                          </Tag>
                          {isVip ? (
                            <Tag
                              color="gold"
                              icon={<CrownOutlined aria-hidden="true" />}
                              style={{ marginInlineEnd: 0, fontWeight: 600 }}
                            >
                              ★ VÉ VIP{reg.seatLabel ? ` · Ghế ${reg.seatLabel}` : ''}
                            </Tag>
                          ) : (
                            <Tag bordered={false} style={{ marginInlineEnd: 0 }}>
                              Vé Sinh viên Phổ thông
                            </Tag>
                          )}
                          <Tag
                            color="orange"
                            bordered={false}
                            style={{ marginInlineEnd: 0, fontWeight: 600 }}
                          >
                            +{reg.drlPoints} ĐRL
                          </Tag>
                          {reg.ticketCode ? (
                            <Text code style={{ fontSize: 12 }}>
                              {reg.ticketCode}
                            </Text>
                          ) : null}
                          {reg.appealStatus === 'Pending' ? (
                            <Tag color="warning" bordered={false} style={{ marginInlineEnd: 0 }}>
                              Đang chờ xét duyệt xin vắng
                            </Tag>
                          ) : null}
                          {reg.appealStatus === 'Approved' ? (
                            <Tag color="success" bordered={false} style={{ marginInlineEnd: 0 }}>
                              Đã duyệt hoàn điểm uy tín
                            </Tag>
                          ) : null}
                          {reg.appealStatus === 'Rejected' ? (
                            <Tag color="error" bordered={false} style={{ marginInlineEnd: 0 }}>
                              Đơn xin vắng bị từ chối
                            </Tag>
                          ) : null}
                        </Space>

                        <div>
                          <Link
                            to={`/events/${reg.eventId}`}
                            className="text-[15px] font-semibold no-underline hover:underline"
                            style={{ color: token.colorText }}
                          >
                            {reg.eventTitle}
                          </Link>
                        </div>

                        <Space size={12} wrap style={{ fontSize: 12.5 }}>
                          <Text type="secondary" style={{ fontSize: 12.5 }}>
                            <CalendarOutlined aria-hidden="true" style={{ marginRight: 5 }} />
                            <span className="tabular-nums">{formatDateTime(reg.eventStartTime)}</span>
                          </Text>
                          <Text type="secondary" style={{ fontSize: 12.5 }}>
                            <EnvironmentOutlined aria-hidden="true" style={{ marginRight: 5 }} />
                            {reg.eventLocation}
                          </Text>
                        </Space>

                        {reg.checkInTime ? (
                          <Text
                            type="success"
                            style={{ display: 'block', fontSize: 12 }}
                            className="tabular-nums"
                          >
                            Điểm danh vào: {formatDateTime(reg.checkInTime)}
                            {reg.checkOutTime
                              ? ` · Điểm danh ra: ${formatDateTime(reg.checkOutTime)}`
                              : ''}
                          </Text>
                        ) : null}

                        {reg.appealStatus === 'Rejected' && reg.appealReviewNote ? (
                          <Alert
                            type="error"
                            showIcon
                            message={`Phản hồi từ Chủ nhiệm / CTSV: ${reg.appealReviewNote}`}
                            style={{ marginTop: 6 }}
                          />
                        ) : null}

                        {reg.appealStatus === 'Approved' && reg.appealReviewNote ? (
                          <Alert
                            type="success"
                            showIcon
                            message={`Ghi chú duyệt: ${reg.appealReviewNote}`}
                            style={{ marginTop: 6 }}
                          />
                        ) : null}
                      </div>

                      <Space size={8} wrap className="shrink-0">
                        {reg.status === 'Confirmed' && reg.ticketCode ? (
                          <>
                            <Button
                              type="primary"
                              icon={<QrcodeOutlined aria-hidden="true" />}
                              onClick={() => setQrTicket(reg)}
                            >
                              Xem vé QR
                            </Button>
                            <Link to={`/student/checkin?eventId=${reg.eventId}`}>
                              <Button icon={<ScanOutlined aria-hidden="true" />}>
                                Quét QR màn chiếu
                              </Button>
                            </Link>
                          </>
                        ) : null}

                        {reg.status === 'Confirmed' || reg.status === 'Waitlisted' ? (
                          <Popconfirm
                            title="Xác nhận hủy đăng ký vé?"
                            description={`Hủy vé "${reg.eventTitle}" sẽ tự động nhường suất trống cho sinh viên tiếp theo trong danh sách chờ.`}
                            okText="Xác nhận hủy vé"
                            cancelText="Giữ lại"
                            okButtonProps={{
                              danger: true,
                              loading: cancellingEventId === reg.eventId,
                            }}
                            onConfirm={() => void handleCancelRegistration(reg)}
                          >
                            <Button
                              danger
                              type="text"
                              icon={<DeleteOutlined aria-hidden="true" />}
                              loading={cancellingEventId === reg.eventId}
                            >
                              Hủy vé
                            </Button>
                          </Popconfirm>
                        ) : null}

                        {canSubmitAppeal ? (
                          <Button
                            icon={<FileProtectOutlined aria-hidden="true" />}
                            onClick={() => setAppealReg(reg)}
                          >
                            Gửi minh chứng xin vắng
                          </Button>
                        ) : null}

                        {reg.status === 'NoShow' && !reg.appealId && !canSubmitAppeal ? (
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            Quá hạn 72h gửi minh chứng
                          </Text>
                        ) : null}

                        {reg.status === 'Attended' && !reg.hasFeedback ? (
                          <Button
                            type="primary"
                            icon={<StarOutlined aria-hidden="true" />}
                            onClick={() => setFeedbackReg(reg)}
                          >
                            Đánh giá &amp; Nhận chứng nhận
                          </Button>
                        ) : null}

                        {reg.status === 'Attended' && reg.certificateId ? (
                          <Button
                            icon={<SafetyCertificateOutlined aria-hidden="true" />}
                            onClick={() =>
                              void handleDownloadCert(
                                reg.certificateId!,
                                reg.certificateVerificationCode || 'CERT'
                              )
                            }
                          >
                            Tải PDF Chứng nhận
                          </Button>
                        ) : null}
                      </Space>
                    </div>
                  </List.Item>
                );
              }}
            />
          )}
        </Card>
      )}

      {qrTicket && qrTicket.ticketCode ? (
        <TicketQrModal
          open={Boolean(qrTicket)}
          onClose={() => setQrTicket(null)}
          eventId={qrTicket.eventId}
          eventTitle={qrTicket.eventTitle}
          ticketCode={qrTicket.ticketCode}
          eventStartTime={qrTicket.eventStartTime}
          eventEndTime={qrTicket.eventEndTime}
          eventLocation={qrTicket.eventLocation}
          tier={qrTicket.tier}
          seatLabel={qrTicket.seatLabel}
        />
      ) : null}

      {feedbackReg ? (
        <FeedbackModal
          open={Boolean(feedbackReg)}
          eventId={feedbackReg.eventId}
          eventTitle={feedbackReg.eventTitle}
          onClose={() => setFeedbackReg(null)}
          onSuccess={async () => {
            setFeedbackReg(null);
            await load();
          }}
        />
      ) : null}

      {appealReg ? (
        <SubmitAppealModal
          open={Boolean(appealReg)}
          registrationId={appealReg.id}
          eventTitle={appealReg.eventTitle}
          onClose={() => setAppealReg(null)}
          onSuccess={async () => {
            setAppealReg(null);
            await load();
          }}
        />
      ) : null}
    </div>
  );
}

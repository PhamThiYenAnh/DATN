import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  CalendarOutlined,
  CrownOutlined,
  DownloadOutlined,
  DownOutlined,
  EnvironmentOutlined,
  ExportOutlined,
  PrinterOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Descriptions,
  Divider,
  Dropdown,
  QRCode,
  Result,
  Row,
  Space,
  Spin,
  Tag,
  Typography,
  Watermark,
  theme,
} from 'antd';
import type { DescriptionsProps, MenuProps } from 'antd';
import { DnuBrandMark } from '@/components/ui/DnuBrandMark';
import { EventLocationMap } from '@/components/ui/EventLocationMap';
import { vipGuestsApi } from '@/features/vip-guests/api';
import { PublicVipTicket, VipGuestStatus } from '@/features/vip-guests/types';
import { buildGoogleCalendarUrl, downloadEventIcs } from '@/utils/calendarExport';
import { formatDateTime } from '@/utils/formatDate';

const { Title, Text } = Typography;

const STATUS_META: Record<
  VipGuestStatus,
  {
    label: string;
    shortLabel: string;
    badgeStatus: 'processing' | 'success' | 'default' | 'error';
    tagColor: string;
  }
> = {
  Invited: {
    label: 'Thiệp mời Hợp lệ · Sẵn sàng đón tiếp',
    shortLabel: 'Sẵn sàng đón tiếp',
    badgeStatus: 'processing',
    tagColor: 'gold',
  },
  CheckedIn: {
    label: 'Đã đón tiếp điểm danh tại sự kiện',
    shortLabel: 'Đã đón tiếp',
    badgeStatus: 'success',
    tagColor: 'success',
  },
  CheckedOut: {
    label: 'Đã hoàn tất tham dự sự kiện',
    shortLabel: 'Đã hoàn tất',
    badgeStatus: 'default',
    tagColor: 'processing',
  },
  Cancelled: {
    label: 'Thiệp mời đã bị hủy',
    shortLabel: 'Đã hủy',
    badgeStatus: 'error',
    tagColor: 'error',
  },
};

export function PublicVipTicketPage() {
  const { code } = useParams<{ code: string }>();
  const { token } = theme.useToken();
  const [ticket, setTicket] = useState<PublicVipTicket | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!code) {
      setError('Mã thiệp mời VIP không hợp lệ.');
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    vipGuestsApi
      .getPublicByCode(code)
      .then((res) => {
        if (cancelled) return;
        setTicket(res);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setTicket(null);
        setError(err instanceof Error ? err.message : 'Không tìm thấy thiệp mời VIP.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [code]);

  const calendarInfo = useMemo(() => {
    if (!ticket) return null;
    return {
      id: ticket.ticketCode,
      title: `[VIP] ${ticket.eventTitle}`,
      location: `${ticket.locationName} (Ghế ${ticket.seatLabel})`,
      startTime: ticket.startTime,
      endTime: ticket.endTime,
      description: `Thiệp mời Đại biểu VIP Trường Đại học Đại Nam\nĐại biểu: ${ticket.fullName} (${ticket.titleOrOrganization})\nVị trí ghế: ${ticket.seatLabel}\nMã vé: ${ticket.ticketCode}${ticket.receptionNote ? `\nGhi chú đón tiếp: ${ticket.receptionNote}` : ''}`,
    };
  }, [ticket]);

  const calendarMenuItems: MenuProps['items'] = useMemo(() => {
    if (!calendarInfo) return [];
    return [
      {
        key: 'ics',
        icon: <DownloadOutlined aria-hidden="true" />,
        label: 'Tải tệp lịch (.ics)',
        onClick: () => downloadEventIcs(calendarInfo),
      },
      {
        key: 'google',
        icon: <ExportOutlined aria-hidden="true" />,
        label: (
          <a
            href={buildGoogleCalendarUrl(calendarInfo)}
            target="_blank"
            rel="noopener noreferrer"
          >
            Thêm vào Google Calendar
          </a>
        ),
      },
    ];
  }, [calendarInfo]);

  if (loading) {
    return (
      <div className="flex min-h-[340px] items-center justify-center">
        <Spin size="large" tip="Đang tải Thiệp mời Đại biểu VIP..." />
      </div>
    );
  }

  if (!ticket || error) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <Card>
          <Result
            status="error"
            title="Không tìm thấy Thiệp mời VIP"
            subTitle={
              error ||
              'Mã thiệp mời không tồn tại hoặc đã hết hiệu lực trên hệ thống Trường Đại học Đại Nam.'
            }
          />
        </Card>
      </div>
    );
  }

  const statusMeta = STATUS_META[ticket.status];

  const descriptionItems: DescriptionsProps['items'] = [
    {
      key: 'guest',
      label: 'Kính mời Đại biểu',
      children: <Text strong>{ticket.fullName}</Text>,
    },
    {
      key: 'organization',
      label: 'Chức danh / Đơn vị',
      children: ticket.titleOrOrganization,
    },
    {
      key: 'event',
      label: 'Sự kiện',
      children: <Text strong>{ticket.eventTitle}</Text>,
    },
    {
      key: 'faculty',
      label: 'Đơn vị chủ trì',
      children: ticket.facultyName,
    },
    {
      key: 'time',
      label: 'Thời gian',
      children: (
        <span className="tabular-nums">
          {formatDateTime(ticket.startTime)} — {formatDateTime(ticket.endTime)}
        </span>
      ),
    },
    {
      key: 'location',
      label: 'Địa điểm',
      children: ticket.locationName,
    },
    {
      key: 'seat',
      label: 'Khu vực / Số ghế ưu tiên',
      children: (
        <Tag
          color="gold"
          icon={<CrownOutlined aria-hidden="true" />}
          style={{ fontWeight: 600, marginInlineEnd: 0 }}
        >
          KHU ĐẠI BIỂU VIP · GHẾ {ticket.seatLabel}
        </Tag>
      ),
    },
    ...(ticket.receptionNote
      ? [
          {
            key: 'reception',
            label: 'Hướng dẫn đón tiếp',
            children: ticket.receptionNote,
          },
        ]
      : []),
    {
      key: 'status',
      label: 'Trạng thái đón tiếp',
      children: (
        <Space direction="vertical" size={2}>
          <Badge status={statusMeta.badgeStatus} text={statusMeta.label} />
          {ticket.checkInTime ? (
            <Text type="secondary" style={{ fontSize: 12 }}>
              Điểm danh vào: {formatDateTime(ticket.checkInTime)}
            </Text>
          ) : null}
        </Space>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-5 py-2 print:max-w-none print:py-0">
      <Badge.Ribbon text="KHÁCH MỜI ĐẠI BIỂU VIP" color="#D97706">
        <Card
          styles={{ body: { padding: 0 } }}
          style={{
            borderColor: '#D97706',
            overflow: 'hidden',
          }}
        >
          <Watermark
            content={['ĐẠI HỌC ĐẠI NAM', 'DNU VIP PASS']}
            font={{ color: 'rgba(217, 119, 6, 0.08)', fontSize: 14 }}
            gap={[96, 96]}
          >
            {/* Formal Institutional Letterhead */}
            <div
              className="px-6 py-6 sm:px-8"
              style={{
                borderBottom: `1px solid ${token.colorBorderSecondary}`,
                borderTop: '4px solid #D97706',
                background: token.colorBgContainer,
              }}
            >
              <div className="flex flex-wrap items-center gap-3 pr-36">
                <DnuBrandMark size="md" variant="orange" />
                <div className="leading-tight">
                  <Text
                    type="secondary"
                    style={{
                      display: 'block',
                      fontSize: 11,
                      fontWeight: 600,
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                    }}
                  >
                    Trường Đại học Đại Nam · {ticket.facultyName}
                  </Text>
                  <Text strong style={{ fontSize: 15 }}>
                    Giấy mời Đại biểu Điện tử — DNU UniEvent
                  </Text>
                </div>
              </div>

              <Divider style={{ marginBlock: 16 }} />

              <div className="space-y-1.5">
                <Text type="secondary" style={{ fontSize: 12.5 }}>
                  Trân trọng kính mời Quý Đại biểu / Khách mời danh dự
                </Text>
                <Title level={2} style={{ margin: 0, fontWeight: 700 }}>
                  {ticket.fullName}
                </Title>
                <Space size={8} wrap>
                  <Text type="secondary" style={{ fontSize: 14, fontWeight: 500 }}>
                    {ticket.titleOrOrganization}
                  </Text>
                  <Tag
                    color={statusMeta.tagColor}
                    bordered={false}
                    style={{ marginInlineEnd: 0 }}
                  >
                    {statusMeta.shortLabel}
                  </Tag>
                </Space>
              </div>
            </div>

            {/* Formal Invitation Content: Descriptions + Official Antd QRCode */}
            <div className="p-6 sm:p-8">
              {ticket.status === 'Cancelled' ? (
                <Alert
                  type="error"
                  showIcon
                  message="Thiệp mời này đã bị hủy trên hệ thống Ban tổ chức."
                  style={{ marginBottom: 20 }}
                />
              ) : null}

              <Row gutter={[24, 24]} align="middle">
                <Col xs={24} md={15}>
                  <Descriptions
                    bordered
                    column={1}
                    size="middle"
                    labelStyle={{ width: 176, fontWeight: 600 }}
                    items={descriptionItems}
                  />
                </Col>

                <Col xs={24} md={9}>
                  <div
                    className="flex flex-col items-center rounded-lg p-5 text-center"
                    style={{
                      border: `1px dashed ${token.colorBorder}`,
                      background: token.colorBgLayout,
                    }}
                  >
                    <div
                      className="inline-flex rounded-lg bg-white p-3"
                      style={{ border: `1px solid ${token.colorBorderSecondary}` }}
                    >
                      <QRCode
                        type="svg"
                        value={ticket.ticketCode}
                        size={208}
                        errorLevel="H"
                        bordered={false}
                        bgColor="#FFFFFF"
                        color="#111827"
                      />
                    </div>

                    <div className="mt-4">
                      <Text
                        code
                        copyable
                        strong
                        style={{ fontSize: 13, letterSpacing: '0.04em' }}
                      >
                        {ticket.ticketCode}
                      </Text>
                    </div>

                    <Text
                      type="secondary"
                      style={{ marginTop: 8, fontSize: 12, lineHeight: 1.55 }}
                    >
                      Quý Đại biểu vui lòng xuất trình mã QR này tại cổng lễ tân VIP để Ban tổ chức
                      đón tiếp và hướng dẫn vị trí ghế ưu tiên.
                    </Text>
                  </div>
                </Col>
              </Row>

              {/* Actions (Hidden when printing) */}
              <div
                className="mt-6 flex flex-wrap items-center justify-between gap-3 pt-5 print:hidden"
                style={{ borderTop: `1px solid ${token.colorBorderSecondary}` }}
              >
                <Dropdown menu={{ items: calendarMenuItems }} trigger={['click']}>
                  <Button icon={<CalendarOutlined aria-hidden="true" />}>
                    <Space size={6}>
                      <span>Lưu vào lịch</span>
                      <DownOutlined aria-hidden="true" style={{ fontSize: 11 }} />
                    </Space>
                  </Button>
                </Dropdown>

                <Button
                  type="primary"
                  icon={<PrinterOutlined aria-hidden="true" />}
                  onClick={() => window.print()}
                >
                  In / Lưu Thiệp mời PDF
                </Button>
              </div>
            </div>
          </Watermark>
        </Card>
      </Badge.Ribbon>

      {/* Interactive DNU Campus Map (Hidden when printing) */}
      <Card
        className="print:hidden"
        title={
          <Space size={8}>
            <EnvironmentOutlined
              aria-hidden="true"
              style={{ color: token.colorPrimary }}
            />
            <span>Chỉ đường đến Trường Đại học Đại Nam</span>
          </Space>
        }
        extra={
          <Text type="secondary" style={{ fontSize: 12 }}>
            Số 1 Phố Xốm, Phú Lãm, Hà Đông, Hà Nội
          </Text>
        }
      >
        <div className="space-y-3">
          <Text type="secondary" style={{ display: 'block', fontSize: 13 }}>
            Địa điểm cụ thể: <Text strong>{ticket.locationName}</Text>
          </Text>
          <EventLocationMap
            latitude={ticket.latitude}
            longitude={ticket.longitude}
            radiusMeters={ticket.checkInRadiusMeters || 150}
            locationName={ticket.locationName}
            editable={false}
            heightClass="h-64"
          />
        </div>
      </Card>
    </div>
  );
}

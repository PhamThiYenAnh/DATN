import { useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarOutlined,
  CopyOutlined,
  CrownOutlined,
  DownloadOutlined,
  DownOutlined,
  ExportOutlined,
  ScanOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Dropdown,
  Modal,
  QRCode,
  Space,
  Tag,
  Tooltip,
  Typography,
  theme,
} from 'antd';
import type { MenuProps } from 'antd';
import { TicketTier } from '@/features/vip-guests/types';
import { toast } from '@/store/toastStore';
import { buildGoogleCalendarUrl, downloadEventIcs } from '@/utils/calendarExport';
import { formatDateTime } from '@/utils/formatDate';

const { Title, Text } = Typography;

interface TicketQrModalProps {
  open: boolean;
  onClose: () => void;
  eventId?: string;
  eventTitle: string;
  ticketCode: string;
  eventStartTime?: string;
  eventEndTime?: string;
  eventLocation?: string;
  tier?: TicketTier;
  seatLabel?: string | null;
}

export function TicketQrModal({
  open,
  onClose,
  eventId,
  eventTitle,
  ticketCode,
  eventStartTime,
  eventEndTime,
  eventLocation,
  tier = 'Standard',
  seatLabel,
}: TicketQrModalProps) {
  const { token } = theme.useToken();
  const qrContainerRef = useRef<HTMLDivElement>(null);

  const isVip = tier === 'Vip';
  const selfScanUrl = eventId ? `/student/checkin?eventId=${eventId}` : '/student/checkin';

  const calendarInfo = useMemo(
    () =>
      eventStartTime
        ? {
            id: ticketCode,
            title: isVip ? `[VIP] ${eventTitle}` : eventTitle,
            location: seatLabel ? `${eventLocation ?? ''} (Ghế ${seatLabel})` : eventLocation,
            startTime: eventStartTime,
            endTime: eventEndTime,
            description: `Mã vé điện tử UniEvent: ${ticketCode}${isVip ? ` · Hạng VIP (${seatLabel || 'Khu VIP'})` : ''}`,
          }
        : null,
    [eventEndTime, eventLocation, eventStartTime, eventTitle, isVip, seatLabel, ticketCode]
  );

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

  function handleDownloadQrPng() {
    const canvas = qrContainerRef.current?.querySelector<HTMLCanvasElement>('canvas');
    if (!canvas) {
      toast.error('Không thể xuất ảnh QR lúc này.');
      return;
    }
    const url = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = url;
    link.download = `Ticket_${ticketCode}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    toast.success('Đã tải ảnh vé QR PNG.');
  }

  function handleCopyCode() {
    if (!navigator.clipboard) return;
    navigator.clipboard
      .writeText(ticketCode)
      .then(() => toast.success('Đã sao chép mã vé.'))
      .catch(() => {});
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      centered
      width={420}
      destroyOnClose
      title={
        isVip ? (
          <Tag
            color="gold"
            icon={<CrownOutlined aria-hidden="true" />}
            style={{ fontWeight: 600, marginInlineEnd: 0 }}
          >
            ★ Vé Ưu tiên Hạng VIP{seatLabel ? ` (${seatLabel})` : ''}
          </Tag>
        ) : (
          <Tag color="success" bordered={false} style={{ marginInlineEnd: 0 }}>
            Vé Sinh viên Phổ thông
          </Tag>
        )
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            {calendarInfo ? (
              <Dropdown menu={{ items: calendarMenuItems }} trigger={['click']}>
                <Button size="small" icon={<CalendarOutlined aria-hidden="true" />}>
                  <Space size={4}>
                    <span>Lưu lịch</span>
                    <DownOutlined aria-hidden="true" style={{ fontSize: 10 }} />
                  </Space>
                </Button>
              </Dropdown>
            ) : null}
          </div>
          <Space size={8}>
            <Button onClick={onClose}>Đóng</Button>
            <Button
              type="primary"
              icon={<DownloadOutlined aria-hidden="true" />}
              onClick={handleDownloadQrPng}
            >
              Tải ảnh QR PNG
            </Button>
          </Space>
        </div>
      }
    >
      <div className="space-y-4 pt-2 text-center">
        <div>
          <Title level={5} style={{ margin: 0, fontWeight: 700 }}>
            {eventTitle}
          </Title>
          {eventStartTime ? (
            <Text type="secondary" style={{ display: 'block', marginTop: 4, fontSize: 12.5 }}>
              {formatDateTime(eventStartTime)}
              {eventLocation ? ` · ${eventLocation}` : ''}
            </Text>
          ) : null}
        </div>

        {isVip ? (
          <Alert
            type="warning"
            showIcon
            icon={<CrownOutlined aria-hidden="true" />}
            message={`Vị trí ưu tiên: ${seatLabel || 'Khu Đại biểu VIP'}`}
          />
        ) : null}

        <div
          ref={qrContainerRef}
          className="mx-auto inline-flex rounded-lg bg-white p-3"
          style={{
            border: `2px solid ${isVip ? '#D97706' : token.colorBorderSecondary}`,
          }}
        >
          <QRCode
            type="canvas"
            value={ticketCode}
            size={220}
            errorLevel="H"
            bordered={false}
            bgColor="#FFFFFF"
            color="#111827"
          />
        </div>

        <div className="flex items-center justify-center gap-1.5">
          <code
            className="rounded px-2.5 py-1 font-mono text-sm font-bold tracking-wider"
            style={{
              background: token.colorBgLayout,
              color: isVip ? '#B45309' : token.colorPrimary,
              border: `1px solid ${token.colorBorderSecondary}`,
            }}
          >
            {ticketCode}
          </code>
          <Tooltip title="Sao chép mã vé">
            <Button
              type="text"
              size="small"
              aria-label="Sao chép mã vé"
              icon={<CopyOutlined aria-hidden="true" />}
              onClick={handleCopyCode}
            />
          </Tooltip>
        </div>

        <Alert
          type="info"
          showIcon
          icon={<ScanOutlined aria-hidden="true" />}
          style={{ textAlign: 'left' }}
          message="Hướng dẫn 2 phương thức điểm danh"
          description={
            <div className="space-y-1 text-xs">
              <div>
                <strong>Cách 1:</strong> Đưa mã QR này cho Người Soát Vé tại cổng vào
                {isVip ? ' (Lối ưu tiên VIP)' : ''}.
              </div>
              <div>
                <strong>Cách 2:</strong>{' '}
                <Link to={selfScanUrl} onClick={onClose} className="font-semibold">
                  Chuyển sang tự quét mã QR động 30s trên màn chiếu hội trường
                </Link>
                .
              </div>
            </div>
          }
        />
      </div>
    </Modal>
  );
}

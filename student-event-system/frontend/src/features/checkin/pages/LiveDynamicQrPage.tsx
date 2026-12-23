import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Progress,
  QRCode,
  Result,
  Row,
  Segmented,
  Skeleton,
  Space,
  Statistic,
  Tag,
  Typography,
} from 'antd';
import {
  CheckCircleOutlined,
  CheckOutlined,
  CopyOutlined,
  DesktopOutlined,
  FullscreenExitOutlined,
  FullscreenOutlined,
  LockOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { checkInApi } from '@/features/checkin/api';
import { DynamicQrCheckType, DynamicQrData } from '@/features/checkin/types';
import { RealtimeAttendancePayload, realtimeClient } from '@/services/realtimeClient';
import { toast } from '@/store/toastStore';

const { Text } = Typography;

export function LiveDynamicQrPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const [checkType, setCheckType] = useState<DynamicQrCheckType>('CheckIn');
  const [qrData, setQrData] = useState<DynamicQrData | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [loading, setLoading] = useState(true);
  const [kioskMode, setKioskMode] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);
  const [welcomeBanner, setWelcomeBanner] = useState<RealtimeAttendancePayload | null>(null);

  const fetchQr = useCallback(async () => {
    if (!eventId) return;
    try {
      const data = await checkInApi.getDynamicQr(eventId, checkType);
      setQrData(data);
      setSecondsLeft(data.expiresInSeconds);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không lấy được mã QR động.');
    } finally {
      setLoading(false);
    }
  }, [eventId, checkType]);

  useEffect(() => {
    void fetchQr();
  }, [fetchQr]);

  useEffect(() => {
    if (!eventId) return;
    let clearTimer: number | undefined;

    const unsubscribe = realtimeClient.subscribeEventAttendance(eventId, (payload) => {
      setQrData((prev) =>
        prev
          ? {
              ...prev,
              totalConfirmed: payload.totalEligible,
              checkedInCount: payload.checkedInCount,
              completedCount: payload.completedCount,
            }
          : prev
      );
      setWelcomeBanner(payload);
      if (clearTimer) {
        window.clearTimeout(clearTimer);
      }
      clearTimer = window.setTimeout(() => {
        setWelcomeBanner(null);
      }, 6500);
    });

    return () => {
      if (clearTimer) window.clearTimeout(clearTimer);
      unsubscribe();
    };
  }, [eventId]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          void fetchQr();
          return 30;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [fetchQr]);

  useEffect(() => {
    function handleFsChange() {
      if (!document.fullscreenElement) {
        setKioskMode(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && kioskMode) {
        setKioskMode(false);
      }
    }
    document.addEventListener('fullscreenchange', handleFsChange);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [kioskMode]);

  function toggleKioskProjection() {
    if (!kioskMode) {
      setKioskMode(true);
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {
          // Overlay kiosk still works cleanly if Fullscreen API is blocked
        });
      }
    } else {
      setKioskMode(false);
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    }
  }

  async function handleCopyQrToken() {
    if (!qrData?.qrToken) return;
    try {
      await navigator.clipboard.writeText(qrData.qrToken);
      setCopiedToken(true);
      toast.success('Đã sao chép chuỗi mã QR động (hiệu lực 30 giây).');
      window.setTimeout(() => setCopiedToken(false), 2000);
    } catch {
      toast.error('Không thể sao chép vào bộ nhớ tạm.');
    }
  }

  if (loading && !qrData) {
    return (
      <div className="mx-auto max-w-5xl">
        <Card>
          <Skeleton active paragraph={{ rows: 8 }} />
        </Card>
      </div>
    );
  }

  if (!qrData) {
    return (
      <Card>
        <Result
          status="error"
          title="Không tải được dữ liệu QR sự kiện"
          subTitle="Vui lòng kiểm tra lại quyền điều hành sự kiện hoặc thử tải lại."
          extra={
            <Button type="primary" onClick={() => void fetchQr()}>
              Thử lại
            </Button>
          }
        />
      </Card>
    );
  }

  const attendancePct =
    qrData.totalConfirmed > 0
      ? Math.min(100, Math.round((qrData.checkedInCount / qrData.totalConfirmed) * 100))
      : 0;

  const countdownPct = Math.max(
    0,
    Math.min(100, Math.round((secondsLeft / Math.max(1, qrData.windowSeconds)) * 100))
  );

  const countdownColor =
    secondsLeft <= 5 ? '#DC2626' : secondsLeft <= 10 ? '#D97706' : '#F36F21';

  const checkTypeOptions = [
    { value: 'CheckIn' as DynamicQrCheckType, label: 'QR Check-in Đầu giờ' },
    {
      value: 'CheckOut' as DynamicQrCheckType,
      label: (
        <span className="inline-flex items-center gap-1">
          {!qrData.requireCheckOut && <LockOutlined aria-hidden="true" />}
          QR Check-out Cuối giờ
        </span>
      ),
      disabled: !qrData.requireCheckOut,
    },
  ];

  // Fullscreen Auditorium Kiosk Mode
  if (kioskMode) {
    return (
      <div className="fixed inset-0 z-[1000] flex flex-col justify-between overflow-y-auto bg-[#0F1115] p-6 text-gray-100 sm:p-10">
        {/* Top Kiosk Header */}
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 border-b border-[#282D37] pb-4">
          <div className="space-y-1.5">
            <Space wrap size={8}>
              <Tag color={checkType === 'CheckIn' ? 'success' : 'warning'} className="font-bold">
                <DesktopOutlined aria-hidden="true" className="mr-1" />
                {checkType === 'CheckIn' ? 'MÀN CHIẾU CHECK-IN ĐẦU GIỜ' : 'MÀN CHIẾU CHECK-OUT CUỐI GIỜ'}
              </Tag>
              <Tag color="orange">
                <Badge status="processing" color="#16A34A" text={<span className="text-xs">Trực tuyến thời gian thực</span>} />
              </Tag>
            </Space>
            <h1 className="m-0 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {qrData.eventTitle}
            </h1>
          </div>

          <Space wrap>
            {qrData.requireCheckOut && (
              <Segmented<DynamicQrCheckType>
                value={checkType}
                onChange={(val) => setCheckType(val)}
                options={[
                  { value: 'CheckIn', label: 'Check-in' },
                  { value: 'CheckOut', label: 'Check-out' },
                ]}
              />
            )}
            <Button
              size="large"
              icon={<FullscreenExitOutlined aria-hidden="true" />}
              onClick={toggleKioskProjection}
            >
              Thoát toàn màn hình (ESC)
            </Button>
          </Space>
        </div>

        {/* Realtime Welcome Banner */}
        {welcomeBanner && (
          <div className="mx-auto my-4 w-full max-w-4xl">
            <Alert
              type="success"
              showIcon
              banner
              message={
                <span className="text-base font-bold sm:text-lg">
                  Chào mừng {welcomeBanner.studentFullName}
                  {welcomeBanner.studentCode ? ` — ${welcomeBanner.studentCode}` : ''} vừa{' '}
                  {welcomeBanner.checkType === 'CheckOut' ? 'điểm danh ra' : 'điểm danh vào'} thành
                  công!
                </span>
              }
            />
          </div>
        )}

        {/* Main Kiosk Stage */}
        <div className="mx-auto my-auto w-full max-w-6xl py-6">
          <Row gutter={[32, 24]} align="middle">
            {/* High-Contrast 440px QR Code on Pure White */}
            <Col xs={24} lg={12} className="flex flex-col items-center">
              <div className="rounded-xl border-4 border-[#F36F21] bg-white p-5 shadow-2xl">
                <QRCode
                  value={qrData.qrToken}
                  size={440}
                  errorLevel="M"
                  bordered={false}
                  bgColor="#FFFFFF"
                  color="#111827"
                />
              </div>
              <div className="mt-4 flex items-center gap-2 text-sm text-gray-300">
                <SafetyCertificateOutlined aria-hidden="true" className="text-green-400" />
                <span>
                  Mở <strong>DNU UniEvent → Quét QR Hội trường</strong> trên điện thoại để điểm danh
                </span>
              </div>
            </Col>

            {/* Right: 30s Countdown Progress + Live SignalR Counters */}
            <Col xs={24} lg={12}>
              <div className="space-y-5">
                <div className="flex flex-col items-center gap-5 rounded-xl border border-[#282D37] bg-[#161920] p-6 sm:flex-row">
                  <Progress
                    type="circle"
                    percent={countdownPct}
                    size={132}
                    strokeWidth={9}
                    strokeColor={countdownColor}
                    trailColor="#282D37"
                    format={() => (
                      <div className="flex flex-col items-center">
                        <span className="text-3xl font-bold tabular-nums text-white">
                          {secondsLeft}s
                        </span>
                        <span className="text-[10px] uppercase tracking-wider text-gray-400">
                          Đổi mã
                        </span>
                      </div>
                    )}
                  />
                  <div className="space-y-1.5 text-center sm:text-left">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#F36F21]">
                      Mã hóa động chống gian lận
                    </div>
                    <div className="text-lg font-bold text-white">
                      Mã QR tự xoay vòng mỗi {qrData.windowSeconds} giây
                    </div>
                    <div className="text-sm text-gray-400">
                      Chống chụp ảnh gửi hộ từ xa, kết hợp xác thực bán kính GPS và dấu vân tay thiết bị.
                    </div>
                  </div>
                </div>

                <Row gutter={12}>
                  <Col span={8}>
                    <div className="rounded-xl border border-[#282D37] bg-[#161920] p-4 text-center">
                      <Statistic
                        title={<span className="text-gray-400">Tổng xác nhận</span>}
                        value={qrData.totalConfirmed}
                        valueStyle={{ color: '#F3F4F6', fontSize: 32, fontWeight: 700 }}
                      />
                    </div>
                  </Col>
                  <Col span={8}>
                    <div className="rounded-xl border border-[#282D37] bg-[#161920] p-4 text-center">
                      <Statistic
                        title={<span className="text-gray-400">Đã Check-in</span>}
                        value={qrData.checkedInCount}
                        valueStyle={{ color: '#22C55E', fontSize: 32, fontWeight: 700 }}
                      />
                    </div>
                  </Col>
                  <Col span={8}>
                    <div className="rounded-xl border border-[#282D37] bg-[#161920] p-4 text-center">
                      <Statistic
                        title={<span className="text-gray-400">Hoàn thành</span>}
                        value={qrData.completedCount}
                        valueStyle={{ color: '#F36F21', fontSize: 32, fontWeight: 700 }}
                      />
                    </div>
                  </Col>
                </Row>

                <div className="rounded-xl border border-[#282D37] bg-[#161920] p-4">
                  <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-gray-300">
                    <span>Tiến độ sinh viên vào hội trường</span>
                    <span className="tabular-nums text-green-400">{attendancePct}%</span>
                  </div>
                  <Progress
                    percent={attendancePct}
                    strokeColor="#F36F21"
                    trailColor="#282D37"
                    showInfo={false}
                  />
                </div>
              </div>
            </Col>
          </Row>
        </div>

        {/* Footer */}
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between border-t border-[#282D37] pt-3 text-xs text-gray-400">
          <span>Chế độ trình chiếu giảng đường DNU UniEvent · Đồng bộ SignalR thời gian thực</span>
          <Button
            size="small"
            icon={
              copiedToken ? (
                <CheckOutlined aria-hidden="true" />
              ) : (
                <CopyOutlined aria-hidden="true" />
              )
            }
            onClick={() => void handleCopyQrToken()}
          >
            {copiedToken ? 'Đã sao chép mã QR' : 'Sao chép mã QR'}
          </Button>
        </div>
      </div>
    );
  }

  // Standard Control View
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Space wrap size={6} className="mb-1">
            <Tag color={checkType === 'CheckIn' ? 'success' : 'warning'} className="font-semibold">
              {checkType === 'CheckIn' ? 'ĐIỂM DANH VÀO (CHECK-IN)' : 'ĐIỂM DANH RA (CHECK-OUT)'}
            </Tag>
            <Tag color="orange">
              <Badge status="processing" text="Trực tuyến SignalR" />
            </Tag>
          </Space>
          <h1 className="m-0 text-xl font-bold text-gray-900 dark:text-gray-100">
            {qrData.eventTitle}
          </h1>
        </div>

        <Space wrap>
          <Button
            icon={<ReloadOutlined aria-hidden="true" />}
            onClick={() => void fetchQr()}
          >
            Làm mới
          </Button>
          <Button
            icon={
              copiedToken ? (
                <CheckOutlined aria-hidden="true" />
              ) : (
                <CopyOutlined aria-hidden="true" />
              )
            }
            onClick={() => void handleCopyQrToken()}
          >
            {copiedToken ? 'Đã sao chép' : 'Sao chép mã QR'}
          </Button>
          <Button
            type="primary"
            icon={<FullscreenOutlined aria-hidden="true" />}
            onClick={toggleKioskProjection}
          >
            Trình chiếu toàn màn hình
          </Button>
        </Space>
      </div>

      {/* Mode Selector Bar */}
      <Card size="small">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented<DynamicQrCheckType>
            value={checkType}
            onChange={(val) => {
              if (val === 'CheckOut' && !qrData.requireCheckOut) return;
              setCheckType(val);
            }}
            options={checkTypeOptions}
          />
          <Text type="secondary" className="text-xs">
            Nhấn <strong>Trình chiếu toàn màn hình</strong> để phóng đại mã QR 440px cho màn chiếu hội trường.
          </Text>
        </div>
      </Card>

      {/* Live Welcome Alert */}
      {welcomeBanner && (
        <Alert
          type="success"
          showIcon
          message={
            <span className="font-semibold">
              Chào mừng {welcomeBanner.studentFullName}
              {welcomeBanner.studentCode ? ` — ${welcomeBanner.studentCode}` : ''} vừa{' '}
              {welcomeBanner.checkType === 'CheckOut' ? 'điểm danh ra' : 'điểm danh vào'} thành công!
            </span>
          }
        />
      )}

      {/* Main QR Stage Card */}
      <Card>
        <Row gutter={[28, 24]} align="middle">
          <Col xs={24} md={12} className="flex flex-col items-center">
            <div className="rounded-xl border-2 border-[#F36F21]/30 bg-white p-4 shadow-sm">
              <QRCode
                value={qrData.qrToken}
                size={340}
                errorLevel="M"
                bordered={false}
                bgColor="#FFFFFF"
                color="#111827"
              />
            </div>
            <Text type="secondary" className="mt-3 text-center text-xs">
              Độ tương phản chuẩn hội trường · Sinh viên quét từ mục <strong>Quét QR Hội trường</strong>.
            </Text>
          </Col>

          <Col xs={24} md={12}>
            <div className="space-y-5">
              {/* Countdown Card */}
              <Card size="small">
                <div className="flex flex-col items-center gap-4 sm:flex-row">
                  <Progress
                    type="circle"
                    percent={countdownPct}
                    size={104}
                    strokeWidth={8}
                    strokeColor={countdownColor}
                    format={() => (
                      <div className="flex flex-col items-center">
                        <span className="text-2xl font-bold tabular-nums">{secondsLeft}s</span>
                        <span className="text-[10px] uppercase text-gray-500">Đổi mã</span>
                      </div>
                    )}
                  />
                  <div className="space-y-1 text-center sm:text-left">
                    <div className="text-xs font-bold uppercase tracking-wide text-[#F36F21]">
                      Mã QR Động {qrData.windowSeconds} Giây
                    </div>
                    <div className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                      Tự động xoay vòng sau {secondsLeft} giây
                    </div>
                    <Text type="secondary" className="text-xs">
                      Kết hợp xác thực bán kính GPS hội trường và dấu vân tay thiết bị chống điểm danh hộ.
                    </Text>
                  </div>
                </div>
              </Card>

              {/* Real-time Counters */}
              <Row gutter={12}>
                <Col span={8}>
                  <Card size="small">
                    <Statistic
                      title="Tổng xác nhận"
                      value={qrData.totalConfirmed}
                      valueStyle={{ fontSize: 22, fontWeight: 700 }}
                    />
                  </Card>
                </Col>
                <Col span={8}>
                  <Card size="small">
                    <Statistic
                      title="Đã Check-in"
                      value={qrData.checkedInCount}
                      prefix={<TeamOutlined aria-hidden="true" />}
                      valueStyle={{ fontSize: 22, fontWeight: 700, color: '#16A34A' }}
                    />
                  </Card>
                </Col>
                <Col span={8}>
                  <Card size="small">
                    <Statistic
                      title="Hoàn thành"
                      value={qrData.completedCount}
                      prefix={<CheckCircleOutlined aria-hidden="true" />}
                      valueStyle={{ fontSize: 22, fontWeight: 700, color: '#F36F21' }}
                    />
                  </Card>
                </Col>
              </Row>

              {/* Attendance Fill Bar */}
              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <Text type="secondary">Tỷ lệ đã điểm danh</Text>
                  <Text strong className="tabular-nums text-green-600 dark:text-green-400">
                    {attendancePct}%
                  </Text>
                </div>
                <Progress percent={attendancePct} strokeColor="#F36F21" showInfo={false} />
              </div>
            </div>
          </Col>
        </Row>
      </Card>
    </div>
  );
}

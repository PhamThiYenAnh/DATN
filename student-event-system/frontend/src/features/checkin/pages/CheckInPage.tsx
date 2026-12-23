import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AimOutlined,
  CheckCircleOutlined,
  EnvironmentOutlined,
  IdcardOutlined,
  QrcodeOutlined,
  ReloadOutlined,
  SafetyOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Col,
  Divider,
  Form,
  Input,
  Result,
  Row,
  Select,
  Space,
  Tag,
  Typography,
  theme,
} from 'antd';
import { EventLocationMap, StudentMapPosition } from '@/components/ui/EventLocationMap';
import { checkInApi } from '@/features/checkin/api';
import { QrCameraScanner } from '@/features/checkin/components/QrCameraScanner';
import { CheckInActionResult } from '@/features/checkin/types';
import { eventsApi } from '@/features/events/api';
import { EventDetail } from '@/features/events/types';
import { registrationsApi } from '@/features/registrations/api';
import { toast } from '@/store/toastStore';
import { getDeviceFingerprintHash } from '@/utils/deviceFingerprint';
import { formatDateTime } from '@/utils/formatDate';
import { DEFAULT_CAMPUS_COORDS } from '@/utils/geo';
import { getCheckTypeLabel, getRegistrationStatusLabel } from '@/utils/labels';

const { Title, Text } = Typography;

interface ReferenceEventOption {
  id: string;
  title: string;
  isRegistered: boolean;
}

interface ManualQrFormValues {
  qrToken: string;
}

export function CheckInPage() {
  const { token } = theme.useToken();
  const [searchParams] = useSearchParams();
  const initialEventId = searchParams.get('eventId') ?? '';
  const [form] = Form.useForm<ManualQrFormValues>();

  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy?: number } | null>(
    null
  );
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [result, setResult] = useState<CheckInActionResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Reference event for visual GPS map verification
  const [refOptions, setRefOptions] = useState<ReferenceEventOption[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>(initialEventId);
  const [selectedEventDetail, setSelectedEventDetail] = useState<EventDetail | null>(null);

  useEffect(() => {
    if (initialEventId) {
      setSelectedEventId(initialEventId);
    }
  }, [initialEventId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      registrationsApi.getMyRegistrations().catch(() => []),
      eventsApi.list({ status: 'Approved', pageSize: 15 }).catch(() => ({ items: [] })),
    ]).then(([regs, evRes]) => {
      if (!active) return;
      const optionMap = new Map<string, ReferenceEventOption>();

      regs
        .filter((r) => r.status === 'Confirmed' || r.status === 'Attended')
        .forEach((r) => {
          if (!optionMap.has(r.eventId)) {
            optionMap.set(r.eventId, {
              id: r.eventId,
              title: r.eventTitle,
              isRegistered: true,
            });
          }
        });

      evRes.items.forEach((ev) => {
        if (!optionMap.has(ev.id)) {
          optionMap.set(ev.id, {
            id: ev.id,
            title: ev.title,
            isRegistered: false,
          });
        }
      });

      const list = Array.from(optionMap.values());
      setRefOptions(list);
      if (initialEventId && optionMap.has(initialEventId)) {
        setSelectedEventId(initialEventId);
      } else if (list.length > 0 && !initialEventId) {
        setSelectedEventId((prev) => prev || list[0].id);
      }
    });

    return () => {
      active = false;
    };
  }, [initialEventId]);

  useEffect(() => {
    if (!selectedEventId) {
      setSelectedEventDetail(null);
      return;
    }
    let active = true;
    eventsApi
      .getById(selectedEventId)
      .then((detail) => {
        if (active) setSelectedEventDetail(detail);
      })
      .catch(() => {
        if (active) setSelectedEventDetail(null);
      });
    return () => {
      active = false;
    };
  }, [selectedEventId]);

  const captureLocation = useCallback(() => {
    setGpsError(null);
    if (!navigator.geolocation) {
      setGpsError('Trình duyệt không hỗ trợ định vị GPS.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        });
      },
      () => {
        setGpsError('Chưa lấy được tọa độ GPS. Vui lòng cấp quyền vị trí cho trình duyệt.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }, []);

  useEffect(() => {
    captureLocation();
  }, [captureLocation]);

  const venueLat = selectedEventDetail?.latitude ?? DEFAULT_CAMPUS_COORDS.lat;
  const venueLng = selectedEventDetail?.longitude ?? DEFAULT_CAMPUS_COORDS.lng;
  const venueRadius = selectedEventDetail?.checkInRadiusMeters ?? 150;
  const venueName = selectedEventDetail?.locationName ?? DEFAULT_CAMPUS_COORDS.label;

  const studentMapPos = useMemo<StudentMapPosition | null>(() => {
    if (!coords) return null;
    return {
      lat: coords.lat,
      lng: coords.lng,
      accuracy: coords.accuracy,
      label: 'Vị trí GPS của bạn',
    };
  }, [coords]);

  const selectOptions = useMemo(
    () =>
      refOptions.map((opt) => ({
        value: opt.id,
        label: opt.isRegistered ? `[Đã đăng ký] ${opt.title}` : opt.title,
      })),
    [refOptions]
  );

  async function submitToken(tokenValue: string) {
    if (!tokenValue.trim()) return;
    setLoading(true);
    setErrorMsg(null);
    setResult(null);
    try {
      const deviceFingerprintHash = await getDeviceFingerprintHash();
      const res = await checkInApi.scanDynamic({
        qrToken: tokenValue.trim(),
        latitude: coords?.lat,
        longitude: coords?.lng,
        deviceFingerprintHash,
        gpsAccuracyMeters: coords?.accuracy,
      });
      setResult(res);
      form.resetFields();
      if (res.eventId) {
        setSelectedEventId(res.eventId);
      }
      toast.success(
        `${getCheckTypeLabel(res.actionPerformed)} thành công sự kiện "${res.eventTitle}"!`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Điểm danh thất bại.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <Title level={3} style={{ margin: 0, fontWeight: 700 }}>
          Quét QR Hội trường (+ GPS)
        </Title>
        <Text type="secondary" style={{ fontSize: 13.5 }}>
          Mở camera quét mã QR động 30 giây chiếu trên màn hình hội trường và xác thực vị trí GPS.
        </Text>
      </div>

      {/* Mode Distinction Guide */}
      <Alert
        type="info"
        showIcon
        icon={<IdcardOutlined aria-hidden="true" />}
        message="Phân biệt 2 phương thức điểm danh"
        description={
          <span>
            Trang này dành cho tự quét <strong>mã QR động 30 giây</strong> chiếu tại hội trường. Nếu
            cổng vào có Người Soát Vé, vui lòng mở mục{' '}
            <Link to="/student/registrations" className="font-semibold">
              Vé của tôi
            </Link>{' '}
            để xuất trình mã QR vé cá nhân.
          </span>
        }
      />

      <Row gutter={[20, 20]} align="top">
        {/* Left: GPS + Camera Scanner + Manual Fallback */}
        <Col xs={24} lg={12}>
          <Card
            title={
              <Space size={8}>
                <QrcodeOutlined aria-hidden="true" style={{ color: token.colorPrimary }} />
                <span>Máy quét QR Động</span>
              </Space>
            }
          >
            <div className="space-y-4">
              {/* GPS Readiness Banner */}
              <Alert
                type={coords ? 'success' : gpsError ? 'warning' : 'info'}
                showIcon
                icon={<AimOutlined aria-hidden="true" />}
                message={
                  coords ? (
                    <Space size={6} wrap>
                      <span>GPS sẵn sàng:</span>
                      <Text code style={{ fontSize: 12 }}>
                        {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
                      </Text>
                      {coords.accuracy != null ? (
                        <Tag
                          color={coords.accuracy > 250 ? 'error' : 'success'}
                          bordered={false}
                          style={{ marginInlineEnd: 0 }}
                        >
                          ±{coords.accuracy}m
                        </Tag>
                      ) : null}
                    </Space>
                  ) : (
                    gpsError || 'Đang xác định tọa độ GPS...'
                  )
                }
                action={
                  <Button
                    size="small"
                    icon={<ReloadOutlined aria-hidden="true" />}
                    onClick={captureLocation}
                  >
                    Cập nhật GPS
                  </Button>
                }
              />

              <Alert
                type="warning"
                showIcon
                icon={<SafetyOutlined aria-hidden="true" />}
                message="Chống điểm danh hộ đang bật: mỗi thiết bị chỉ quét QR động cho 1 sinh viên trong cùng sự kiện."
              />

              {/* Camera Scanner */}
              <QrCameraScanner onScan={(decoded) => void submitToken(decoded)} />

              <Divider plain style={{ marginBlock: 12 }}>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Hoặc nhập mã dự phòng
                </Text>
              </Divider>

              {/* Manual Fallback Form */}
              <Form<ManualQrFormValues>
                form={form}
                layout="vertical"
                requiredMark={false}
                onFinish={(values) => void submitToken(values.qrToken)}
              >
                <Form.Item
                  name="qrToken"
                  label="Chuỗi mã QR động thủ công"
                  rules={[{ required: true, message: 'Vui lòng nhập hoặc dán mã QR động.' }]}
                >
                  <Input
                    placeholder="Dán mã QR động từ màn hình chiếu..."
                    disabled={loading}
                    allowClear
                  />
                </Form.Item>
                <Form.Item style={{ marginBottom: 0 }}>
                  <Button
                    type="primary"
                    htmlType="submit"
                    size="large"
                    block
                    loading={loading}
                    icon={<CheckCircleOutlined aria-hidden="true" />}
                  >
                    Xác nhận Điểm danh
                  </Button>
                </Form.Item>
              </Form>

              {result ? (
                <Result
                  status="success"
                  title={`${getCheckTypeLabel(result.actionPerformed)} thành công!`}
                  subTitle={
                    <div className="space-y-1 text-xs">
                      <div className="font-semibold">{result.eventTitle}</div>
                      <div>
                        Trạng thái:{' '}
                        <strong>{getRegistrationStatusLabel(result.registrationStatus)}</strong> ·
                        Thời gian: {formatDateTime(result.checkOutTime || result.checkInTime)}
                        {result.distanceMeters != null
                          ? ` · Khoảng cách: ${result.distanceMeters}m`
                          : ''}
                      </div>
                    </div>
                  }
                  style={{
                    padding: '16px 12px',
                    borderRadius: token.borderRadius,
                    background: token.colorBgLayout,
                    border: `1px solid ${token.colorBorderSecondary}`,
                  }}
                />
              ) : null}

              {errorMsg ? (
                <Alert
                  type="error"
                  showIcon
                  closable
                  message="Điểm danh chưa thành công"
                  description={errorMsg}
                  onClose={() => setErrorMsg(null)}
                />
              ) : null}
            </div>
          </Card>
        </Col>

        {/* Right: Visual GPS Map Verification */}
        <Col xs={24} lg={12}>
          <Card
            title={
              <Space size={8}>
                <EnvironmentOutlined aria-hidden="true" style={{ color: token.colorPrimary }} />
                <span>Bản đồ Đối chiếu Vùng Điểm danh GPS</span>
              </Space>
            }
          >
            <div className="space-y-4">
              <Text type="secondary" style={{ display: 'block', fontSize: 12.5 }}>
                Hiển thị vị trí hội trường, vòng tròn bán kính điểm danh hợp lệ và vị trí GPS hiện
                tại của bạn theo thời gian thực.
              </Text>

              {refOptions.length > 0 ? (
                <div>
                  <Text
                    strong
                    style={{ display: 'block', marginBottom: 6, fontSize: 12.5 }}
                  >
                    Sự kiện đối chiếu trên bản đồ
                  </Text>
                  <Select
                    showSearch
                    optionFilterProp="label"
                    style={{ width: '100%' }}
                    value={selectedEventId || undefined}
                    onChange={(val) => setSelectedEventId(val)}
                    placeholder="Chọn sự kiện cần đối chiếu GPS"
                    options={selectOptions}
                  />
                </div>
              ) : null}

              <EventLocationMap
                latitude={venueLat}
                longitude={venueLng}
                radiusMeters={venueRadius}
                locationName={venueName}
                editable={false}
                studentPosition={studentMapPos}
                heightClass="h-[360px]"
              />
            </div>
          </Card>
        </Col>
      </Row>
    </div>
  );
}

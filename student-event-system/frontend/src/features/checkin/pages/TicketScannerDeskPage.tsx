import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  Col,
  Descriptions,
  Divider,
  Empty,
  Input,
  Progress,
  Row,
  Segmented,
  Space,
  Statistic,
  Switch,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { InputRef } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CheckCircleOutlined,
  CrownOutlined,
  LockOutlined,
  MailOutlined,
  PhoneOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  ScanOutlined,
  SearchOutlined,
  UserOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { DnuPageHeader } from '@/components/ui/DnuPageHeader';
import { eventsApi } from '@/features/events/api';
import { EventSummary } from '@/features/events/types';
import { checkInApi } from '@/features/checkin/api';
import {
  AttendanceItem,
  CheckInActionResult,
  DynamicQrCheckType,
  EventAttendanceSummary,
  SuspiciousCheckInLogItem,
  TicketInspectionResult,
  TicketVerificationVerdict,
} from '@/features/checkin/types';
import { QrCameraScanner } from '@/features/checkin/components/QrCameraScanner';
import { realtimeClient } from '@/services/realtimeClient';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';
import { getCheckTypeLabel, getRegistrationStatusLabel } from '@/utils/labels';

const { Text } = Typography;

const VERDICT_META: Record<
  TicketVerificationVerdict,
  {
    headline: string;
    alertType: 'success' | 'warning' | 'info' | 'error';
  }
> = {
  EligibleForCheckIn: {
    headline: 'VÉ HỢP LỆ — ĐỦ ĐIỀU KIỆN CHECK-IN (CHO QUA CỔNG VÀO)',
    alertType: 'success',
  },
  EligibleForCheckOut: {
    headline: 'VÉ HỢP LỆ — ĐỦ ĐIỀU KIỆN XÁC NHẬN CHECK-OUT (RA CỔNG)',
    alertType: 'success',
  },
  AlreadyCheckedIn: {
    headline: 'ĐÃ ĐIỂM DANH VÀO TRƯỚC ĐÓ',
    alertType: 'warning',
  },
  AlreadyCompleted: {
    headline: 'ĐÃ HOÀN TẤT ĐIỂM DANH',
    alertType: 'info',
  },
  InWaitlist: {
    headline: 'KHÔNG HỢP LỆ — ĐANG Ở HÀNG CHỜ (WAITLIST)',
    alertType: 'error',
  },
  CancelledOrInvalid: {
    headline: 'VÉ KHÔNG HỢP LỆ / SAI SỰ KIỆN / ĐÃ HỦY',
    alertType: 'error',
  },
};

function playGateChime(tier: 'vip' | 'standard') {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, startOffset: number, duration: number, gainPeak: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = tier === 'vip' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (tier === 'vip') {
      playTone(880, 0, 0.16, 0.12);
      playTone(1318.5, 0.14, 0.28, 0.14);
    } else {
      playTone(784, 0, 0.12, 0.08);
    }
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 650);
  } catch {
    // Ignore audio context restrictions on headless browsers or muted devices
  }
}

export function TicketScannerDeskPage() {
  const user = useAuthStore((s) => s.user);
  const [searchParams, setSearchParams] = useSearchParams();
  const canViewSuspicious = user?.role === 'Admin' || user?.role === 'EventManager';
  const ticketInputRef = useRef<InputRef>(null);

  const [events, setEvents] = useState<EventSummary[]>([]);
  const [selectedEventId, setSelectedEventId] = useState(() => searchParams.get('eventId') ?? '');
  const [checkType, setCheckType] = useState<DynamicQrCheckType>('CheckIn');
  const [autoConfirmOnScan, setAutoConfirmOnScan] = useState(false);

  const [queryInput, setQueryInput] = useState('');
  const [feedSearch, setFeedSearch] = useState('');
  const [inspecting, setInspecting] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const [inspection, setInspection] = useState<TicketInspectionResult | null>(null);
  const [inspectionError, setInspectionError] = useState<string | null>(null);
  const [lastConfirmed, setLastConfirmed] = useState<CheckInActionResult | null>(null);

  const [attendance, setAttendance] = useState<EventAttendanceSummary | null>(null);
  const [suspiciousLogs, setSuspiciousLogs] = useState<SuspiciousCheckInLogItem[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoadingEvents(true);
    eventsApi
      .getScannerAssignedEvents()
      .then((list) => {
        if (cancelled) return;
        setEvents(list);
        const paramId = searchParams.get('eventId');
        const matchedParam = paramId ? list.find((e) => e.id === paramId) : undefined;
        const defaultEv = matchedParam ?? list.find((e) => e.status === 'Approved') ?? list[0];
        if (defaultEv) {
          setSelectedEventId((prev) =>
            prev && list.some((e) => e.id === prev) ? prev : defaultEv.id
          );
        }
      })
      .catch((err) => {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : 'Không tải được danh sách sự kiện trực.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingEvents(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadAttendance = useCallback(
    async (evId: string) => {
      if (!evId) return;
      try {
        const [att, sus] = await Promise.all([
          checkInApi.getAttendance(evId),
          canViewSuspicious
            ? checkInApi.getSuspiciousCheckIns(evId).catch(() => [])
            : Promise.resolve([]),
        ]);
        setAttendance(att);
        setSuspiciousLogs(sus);
      } catch {
        // Ignore transient poll errors
      }
    },
    [canViewSuspicious]
  );

  useEffect(() => {
    if (!selectedEventId) return;
    void loadAttendance(selectedEventId);
    const unsubscribe = realtimeClient.subscribeEventAttendance(selectedEventId, () => {
      void loadAttendance(selectedEventId);
    });
    return () => {
      unsubscribe();
    };
  }, [selectedEventId, loadAttendance]);

  function handleSelectEvent(nextId: string) {
    setSelectedEventId(nextId);
    setInspection(null);
    setInspectionError(null);
    setLastConfirmed(null);
    const next = new URLSearchParams(searchParams);
    if (nextId) next.set('eventId', nextId);
    else next.delete('eventId');
    setSearchParams(next, { replace: true });
  }

  async function runConfirmScan(codeOrStudentCode: string, targetCheckType: DynamicQrCheckType) {
    if (!selectedEventId || !codeOrStudentCode.trim()) return;
    setConfirming(true);
    try {
      const res = await checkInApi.confirmScan({
        eventId: selectedEventId,
        ticketCodeOrStudentCode: codeOrStudentCode.trim(),
        checkType: targetCheckType,
      });
      setLastConfirmed(res);
      if (res.ticketTier === 'Vip') {
        playGateChime('vip');
        toast.success(
          `★ Đã đón tiếp VIP ${res.studentName}${res.seatLabel ? ` (Ghế ${res.seatLabel})` : ''}!`
        );
      } else {
        toast.success(
          `Đã xác nhận ${getCheckTypeLabel(targetCheckType).toLowerCase()} cho ${res.studentName} (${res.studentCode || 'SV'})!`
        );
      }
      try {
        const refreshed = await checkInApi.inspectTicket(selectedEventId, codeOrStudentCode.trim());
        setInspection(refreshed);
      } catch {
        // Keep lastConfirmed alert
      }
      setQueryInput('');
      await loadAttendance(selectedEventId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Xác nhận điểm danh thất bại.');
    } finally {
      setConfirming(false);
    }
  }

  async function handleInspect(rawCode: string, allowAutoConfirm = false) {
    const trimmed = rawCode.trim();
    if (!selectedEventId) {
      toast.error('Vui lòng chọn sự kiện trước khi quét vé.');
      return;
    }
    if (!trimmed) return;

    setInspecting(true);
    setInspectionError(null);
    setLastConfirmed(null);
    try {
      const result = await checkInApi.inspectTicket(selectedEventId, trimmed);
      setInspection(result);
      playGateChime(result.ticketTier === 'Vip' ? 'vip' : 'standard');

      if (allowAutoConfirm && autoConfirmOnScan) {
        const canAuto =
          (checkType === 'CheckIn' && result.canConfirmCheckIn) ||
          (checkType === 'CheckOut' && result.canConfirmCheckOut);
        if (canAuto) {
          await runConfirmScan(result.ticketCode || result.studentCode || trimmed, checkType);
        } else {
          toast.warning(result.verdictMessage);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không tìm thấy vé hoặc sinh viên.';
      setInspection(null);
      setInspectionError(msg);
      toast.error(msg);
    } finally {
      setInspecting(false);
    }
  }

  function handleManualSubmit(e: FormEvent) {
    e.preventDefault();
    void handleInspect(queryInput, false);
  }

  const selectedEvent = events.find((e) => e.id === selectedEventId);
  const isCheckOutAllowed = Boolean(selectedEvent?.requireCheckOut);

  useEffect(() => {
    if (selectedEvent && !selectedEvent.requireCheckOut && checkType !== 'CheckIn') {
      setCheckType('CheckIn');
    }
  }, [selectedEvent, checkType]);

  const verdictMeta = inspection ? VERDICT_META[inspection.verdict] : null;
  const canConfirmSelectedMode = Boolean(
    inspection &&
      ((checkType === 'CheckIn' && inspection.canConfirmCheckIn) ||
        (checkType === 'CheckOut' && inspection.canConfirmCheckOut))
  );

  const passedGateCount = attendance
    ? attendance.checkedInOnlyCount + attendance.completedCount
    : 0;

  const attendancePct =
    attendance && attendance.totalEligible > 0
      ? Math.min(100, Math.round((passedGateCount / attendance.totalEligible) * 100))
      : 0;

  const filteredAttendanceItems = useMemo(() => {
    const items = attendance?.items ?? [];
    const q = feedSearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.fullName.toLowerCase().includes(q) ||
        (item.studentCode?.toLowerCase().includes(q) ?? false) ||
        (item.ticketCode?.toLowerCase().includes(q) ?? false) ||
        (item.seatLabel?.toLowerCase().includes(q) ?? false)
    );
  }, [attendance, feedSearch]);

  const attendanceColumns: ColumnsType<AttendanceItem> = [
    {
      title: 'Người tham dự & Mã vé',
      key: 'person',
      render: (_, item) => {
        const isVipRow = item.ticketTier === 'Vip';
        return (
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-gray-900 dark:text-gray-100">{item.fullName}</span>
              {!item.isExternalVipGuest && item.studentCode && (
                <Text type="secondary" className="font-mono text-xs">
                  ({item.studentCode})
                </Text>
              )}
              {isVipRow && (
                <Tag color="gold" className="m-0 text-[11px] font-semibold">
                  ★ VIP{item.seatLabel ? ` · ${item.seatLabel}` : ''}
                </Tag>
              )}
            </div>
            {item.isExternalVipGuest && item.vipTitleOrOrganization && (
              <div className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                {item.vipTitleOrOrganization}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-gray-500 dark:text-gray-400">
              <span className="font-mono">{item.ticketCode || '—'}</span>
              {item.checkInTime && <span>· Vào {formatDateTime(item.checkInTime)}</span>}
              {item.verifiedByName && <span>· {item.verifiedByName}</span>}
            </div>
          </div>
        );
      },
    },
    {
      title: 'Trạng thái',
      key: 'stage',
      width: 120,
      align: 'right',
      render: (_, item) => {
        if (item.attendanceStage === 'Hoàn thành') {
          return <Tag color="success">Hoàn thành</Tag>;
        }
        if (item.attendanceStage === 'Đã Check-in') {
          return <Tag color="warning">Đã Check-in</Tag>;
        }
        return <Tag>Chưa đến</Tag>;
      },
    },
  ];

  const suspiciousColumns: ColumnsType<SuspiciousCheckInLogItem> = [
    {
      title: 'Sinh viên',
      key: 'student',
      width: 210,
      render: (_, log) => (
        <div>
          <div className="font-semibold text-gray-900 dark:text-gray-100">{log.studentName}</div>
          <Text type="secondary" className="font-mono text-xs">
            {log.studentCode || 'SV'}
          </Text>
        </div>
      ),
    },
    {
      title: 'Loại cảnh báo',
      dataIndex: 'attemptType',
      key: 'attemptType',
      width: 160,
      render: (type: SuspiciousCheckInLogItem['attemptType']) =>
        type === 'DeviceSharedAttempt' ? (
          <Tag color="error">Trùng thiết bị</Tag>
        ) : type === 'OutOfGpsRadius' ? (
          <Tag color="warning">Ngoài bán kính GPS</Tag>
        ) : (
          <Tag color="gold">Sai số GPS cao</Tag>
        ),
    },
    {
      title: 'Chi tiết phát hiện',
      dataIndex: 'detailMessage',
      key: 'detailMessage',
    },
    {
      title: 'Thời điểm',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 155,
      render: (v: string) => <span className="text-xs tabular-nums">{formatDateTime(v)}</span>,
    },
  ];

  const renderVerificationPanel = () => {
    if (!inspection || !verdictMeta) return null;
    const isVipTicket = inspection.ticketTier === 'Vip';
    const isExternalVip = Boolean(inspection.isExternalVipGuest);

    const cardContent = (
      <Card
        className={
          isVipTicket
            ? 'border-2 border-amber-500/80 dark:border-amber-500/70'
            : undefined
        }
        styles={{ body: { padding: 18 } }}
      >
        <div className="space-y-4">
          {/* VIP Reception Top Strip */}
          {isVipTicket && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 dark:border-amber-600/50 dark:bg-amber-950/35">
              <div className="flex items-center gap-2">
                <CrownOutlined className="text-lg text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wide text-amber-900 dark:text-amber-200">
                    {isExternalVip
                      ? 'CHÀO ĐÓN ĐẠI BIỂU / KHÁCH MỜI VIP'
                      : 'CHÀO ĐÓN SINH VIÊN HẠNG VIP'}
                  </div>
                  <div className="text-[11px] text-amber-800 dark:text-amber-300">
                    Mời lễ tân tiếp đón ưu tiên & dẫn vào khu vực Đại biểu
                  </div>
                </div>
              </div>
              <Tag color="gold" className="m-0 font-bold">
                KHU ĐẠI BIỂU · GHẾ {inspection.seatLabel || 'VIP'}
              </Tag>
            </div>
          )}

          {/* Verdict Alert */}
          <Alert
            type={verdictMeta.alertType}
            showIcon
            message={<span className="font-bold">{verdictMeta.headline}</span>}
            description={inspection.verdictMessage}
          />

          {/* Identity Header */}
          <div className="flex flex-wrap items-center gap-4">
            <Avatar
              size={64}
              src={inspection.avatarUrl || undefined}
              icon={
                isVipTicket ? (
                  <CrownOutlined aria-hidden="true" />
                ) : (
                  <UserOutlined aria-hidden="true" />
                )
              }
              style={{
                backgroundColor: isVipTicket ? '#D97706' : '#F36F21',
                flexShrink: 0,
              }}
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="m-0 text-lg font-bold text-gray-900 dark:text-gray-100">
                  {inspection.fullName}
                </h2>
                {isVipTicket && (
                  <Tag color="gold" icon={<CrownOutlined aria-hidden="true" />}>
                    {isExternalVip ? 'KHÁCH MỜI VIP' : 'VÉ HẠNG VIP'}
                  </Tag>
                )}
                {!isExternalVip && inspection.studentCode && (
                  <Tag color="orange">MSSV: {inspection.studentCode}</Tag>
                )}
                {!isExternalVip && !inspection.studentIsActive && (
                  <Tag color="error">Tài khoản bị khóa</Tag>
                )}
              </div>

              {isExternalVip ? (
                <div className="text-sm font-semibold text-amber-700 dark:text-amber-300">
                  {inspection.vipTitleOrOrganization || 'Đại biểu / Khách mời danh dự'}
                </div>
              ) : (
                <Space wrap size="middle" className="text-xs text-gray-600 dark:text-gray-300">
                  <span>{inspection.facultyName || 'Chưa phân khoa'}</span>
                  <span className="font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                    Uy tín: {inspection.reputationScore}/100
                  </span>
                </Space>
              )}

              <Space wrap size="middle" className="text-xs text-gray-500 dark:text-gray-400">
                {inspection.email && (
                  <span className="inline-flex items-center gap-1">
                    <MailOutlined aria-hidden="true" />
                    {inspection.email}
                  </span>
                )}
                {inspection.phoneNumber && (
                  <span className="inline-flex items-center gap-1">
                    <PhoneOutlined aria-hidden="true" />
                    {inspection.phoneNumber}
                  </span>
                )}
              </Space>
            </div>
          </div>

          {/* VIP Reception Protocol Note */}
          {isVipTicket && (
            <Alert
              type="warning"
              showIcon
              icon={<CrownOutlined aria-hidden="true" />}
              message={`KHU ĐẠI BIỂU · GHẾ ${inspection.seatLabel || 'VIP'}`}
              description={
                inspection.receptionNote ||
                'Đón tiếp ưu tiên tại sảnh chính và hướng dẫn vào hàng ghế VIP.'
              }
            />
          )}

          {/* Structured Ticket Descriptions */}
          <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
            <Descriptions.Item label="Mã vé điện tử">
              <Text code strong>
                {inspection.ticketCode || 'Không có mã vé'}
              </Text>
            </Descriptions.Item>
            <Descriptions.Item label="Trạng thái đăng ký">
              <Space size={6}>
                <Text strong>{getRegistrationStatusLabel(inspection.registrationStatus)}</Text>
                {!inspection.isAssignedEventMatch && <Tag color="error">SAI SỰ KIỆN</Tag>}
              </Space>
            </Descriptions.Item>
            <Descriptions.Item label="Sự kiện trên vé" span={2}>
              {inspection.eventTitle}
            </Descriptions.Item>
            <Descriptions.Item label="Giờ Check-in">
              <span className="tabular-nums">
                {inspection.checkInTime ? formatDateTime(inspection.checkInTime) : 'Chưa điểm danh vào'}
              </span>
            </Descriptions.Item>
            <Descriptions.Item
              label={inspection.requireCheckOut ? 'Giờ Check-out' : 'Người xác nhận'}
            >
              <span className="tabular-nums">
                {inspection.requireCheckOut
                  ? inspection.checkOutTime
                    ? formatDateTime(inspection.checkOutTime)
                    : 'Chưa điểm danh ra'
                  : inspection.verifiedByName || '—'}
              </span>
            </Descriptions.Item>
          </Descriptions>

          {/* Primary Gate Confirmation CTA */}
          <div className="flex flex-wrap items-center gap-2.5">
            {canConfirmSelectedMode ? (
              <Button
                type="primary"
                size="large"
                loading={confirming}
                style={
                  isVipTicket
                    ? {
                        backgroundColor: '#D97706',
                        borderColor: '#D97706',
                        height: 46,
                        fontSize: 15,
                        fontWeight: 700,
                        flex: 1,
                      }
                    : { height: 46, fontSize: 15, fontWeight: 700, flex: 1 }
                }
                icon={
                  isVipTicket ? (
                    <CrownOutlined aria-hidden="true" />
                  ) : (
                    <CheckCircleOutlined aria-hidden="true" />
                  )
                }
                onClick={() =>
                  void runConfirmScan(
                    inspection.ticketCode || inspection.studentCode || queryInput,
                    checkType
                  )
                }
              >
                {checkType === 'CheckIn'
                  ? isVipTicket
                    ? '★ Xác nhận Cho Qua Cổng · Đón Khách VIP (Check-in)'
                    : 'Xác nhận Cho Qua Cổng (Check-in)'
                  : isVipTicket
                    ? '★ Xác nhận Tiễn Khách VIP Ra Cổng (Check-out)'
                    : 'Xác nhận Ra Cổng (Check-out)'}
              </Button>
            ) : inspection.canConfirmCheckIn && checkType !== 'CheckIn' ? (
              <Button
                type="primary"
                size="large"
                loading={confirming}
                style={{ flex: 1 }}
                icon={<CheckCircleOutlined aria-hidden="true" />}
                onClick={() =>
                  void runConfirmScan(
                    inspection.ticketCode || inspection.studentCode || queryInput,
                    'CheckIn'
                  )
                }
              >
                Chuyển sang Xác nhận vào cổng (Check-in)
              </Button>
            ) : inspection.canConfirmCheckOut && checkType !== 'CheckOut' ? (
              <Button
                type="primary"
                size="large"
                loading={confirming}
                style={{ flex: 1 }}
                icon={<CheckCircleOutlined aria-hidden="true" />}
                onClick={() =>
                  void runConfirmScan(
                    inspection.ticketCode || inspection.studentCode || queryInput,
                    'CheckOut'
                  )
                }
              >
                Xác nhận điểm danh ra cuối giờ (Check-out)
              </Button>
            ) : null}

            <Button
              size="large"
              style={{ height: 46 }}
              onClick={() => {
                setInspection(null);
                setInspectionError(null);
                setLastConfirmed(null);
                setQueryInput('');
                ticketInputRef.current?.focus();
              }}
            >
              Quét vé tiếp theo
            </Button>
          </div>

          {lastConfirmed && (
            <Alert
              type="success"
              showIcon
              message={`Đã lưu thành công (${getCheckTypeLabel(lastConfirmed.actionPerformed)})`}
              description={
                <span>
                  Trạng thái:{' '}
                  <strong>{getRegistrationStatusLabel(lastConfirmed.registrationStatus)}</strong>
                  {lastConfirmed.seatLabel ? ` · Ghế: ${lastConfirmed.seatLabel}` : ''}
                  {lastConfirmed.verifiedByName
                    ? ` · Xác nhận bởi: ${lastConfirmed.verifiedByName}`
                    : ''}
                </span>
              }
            />
          )}
        </div>
      </Card>
    );

    if (isVipTicket) {
      return (
        <Badge.Ribbon
          text={isExternalVip ? '★ KHÁCH MỜI ĐẠI BIỂU VIP' : '★ VÉ SINH VIÊN HẠNG VIP'}
          color="#D97706"
        >
          {cardContent}
        </Badge.Ribbon>
      );
    }

    return cardContent;
  };

  return (
    <div className="space-y-5">
      <DnuPageHeader
        title="Trạm Soát Vé QR Hội Trường"
        tags={
          <Tag color="success" bordered={false}>
            <Badge status="processing" text="Trực tuyến" />
          </Tag>
        }
        subtitle="Quét mã QR vé Sinh viên hoặc Thiệp mời Đại biểu VIP (DNU-VIP-...) để đối chiếu và xác nhận cho qua cổng."
        extra={
          selectedEventId ? (
            <Button
              icon={<ReloadOutlined aria-hidden="true" />}
              onClick={() => void loadAttendance(selectedEventId)}
            >
              Làm mới danh sách
            </Button>
          ) : undefined
        }
      />

      {/* Top Gate Control Bar */}
      <Card size="small">
        <Row gutter={[16, 12]} align="top">
          <Col xs={24} lg={9}>
            <label
              htmlFor="scanner-event-select"
              className="mb-1.5 block text-xs font-semibold text-gray-700 dark:text-gray-300"
            >
              Sự kiện được phân công ({events.length})
            </label>
            <select
              id="scanner-event-select"
              disabled={loadingEvents || events.length === 0}
              value={selectedEventId}
              onChange={(e) => handleSelectEvent(e.target.value)}
              className="h-9 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm font-medium text-gray-900 transition-colors focus:border-[#F36F21] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#282D37] dark:bg-[#161920] dark:text-gray-100"
            >
              {events.length === 0 ? (
                <option value="">Chưa có sự kiện nào được phân công</option>
              ) : (
                events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} ({ev.facultyName})
                  </option>
                ))
              )}
            </select>
          </Col>

          <Col xs={24} lg={9}>
            <span className="mb-1.5 block text-xs font-semibold text-gray-700 dark:text-gray-300">
              Chế độ cổng kiểm soát
            </span>
            <Segmented<DynamicQrCheckType>
              block
              value={checkType}
              onChange={(val) => {
                if (val === 'CheckOut' && !isCheckOutAllowed) return;
                setCheckType(val);
              }}
              options={[
                { value: 'CheckIn', label: 'Vào · Check-in' },
                {
                  value: 'CheckOut',
                  label: (
                    <span className="inline-flex items-center gap-1">
                      {!isCheckOutAllowed && <LockOutlined aria-hidden="true" />}
                      Ra · Check-out
                    </span>
                  ),
                  disabled: !isCheckOutAllowed,
                },
              ]}
            />
            {selectedEvent && !selectedEvent.requireCheckOut && (
              <div className="mt-1.5">
                <Tag icon={<LockOutlined aria-hidden="true" />} className="m-0 text-[11px]">
                  Chỉ Check-in đầu giờ
                </Tag>
              </div>
            )}
          </Col>

          <Col xs={24} lg={6}>
            <span className="mb-1.5 block text-xs font-semibold text-gray-700 dark:text-gray-300">
              Tự động duyệt khi quét Camera
            </span>
            <div className="flex h-9 items-center justify-between gap-2 rounded-lg border border-gray-200 px-3 dark:border-[#282D37]">
              <Text className="text-xs font-medium">
                {autoConfirmOnScan ? 'Tự động xác nhận' : 'Chỉ kiểm tra vé'}
              </Text>
              <Switch
                size="small"
                checked={autoConfirmOnScan}
                onChange={setAutoConfirmOnScan}
              />
            </div>
            <Text type="secondary" className="mt-1 block text-[11px]">
              {autoConfirmOnScan
                ? 'Vé hợp lệ qua Camera sẽ được ghi nhận ngay.'
                : 'An toàn: xem thẻ đối chiếu trước khi cho qua cổng.'}
            </Text>
          </Col>
        </Row>
      </Card>

      {/* Main Workstation Split (14/10 Golden Ratio) */}
      <Row gutter={[24, 24]} align="top">
        {/* Left: Scan & Ticket Verification */}
        <Col xs={24} lg={14} className="space-y-4">
          <Card size="small">
            <form onSubmit={handleManualSubmit} className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="scanner-ticket-input"
                  className="text-xs font-semibold text-gray-700 dark:text-gray-300"
                >
                  Tra cứu nhanh Mã vé QR / Thiệp VIP hoặc MSSV
                </label>
                <Text type="secondary" className="font-mono text-[11px]">
                  VD: DNU-VIP-26AI-0001, DNU-26AI-0001 hoặc MSSV
                </Text>
              </div>

              <div className="flex flex-wrap gap-2 sm:flex-nowrap">
                <Input
                  ref={ticketInputRef}
                  id="scanner-ticket-input"
                  size="large"
                  allowClear
                  autoFocus
                  prefix={<SearchOutlined aria-hidden="true" className="text-gray-400" />}
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  placeholder="Quét mã QR hoặc nhập Mã vé VIP (DNU-VIP-...) / Mã vé SV / MSSV..."
                />
                <Button
                  type="primary"
                  htmlType="submit"
                  size="large"
                  loading={inspecting}
                  disabled={!selectedEventId}
                  icon={<ScanOutlined aria-hidden="true" />}
                >
                  Kiểm tra vé
                </Button>
              </div>
            </form>

            <Divider className="my-3.5" />

            <QrCameraScanner
              onScan={(decoded) => {
                setQueryInput(decoded);
                void handleInspect(decoded, true);
              }}
            />
          </Card>

          {inspectionError && (
            <Alert
              type="error"
              showIcon
              message="KHÔNG TÌM THẤY THÔNG TIN VÉ HỢP LỆ"
              description={inspectionError}
            />
          )}

          {renderVerificationPanel()}
        </Col>

        {/* Right: Live Progress & Real-Time Gate Feed */}
        <Col xs={24} lg={10}>
          <Card
            size="small"
            title={
              <Space>
                <SafetyCertificateOutlined aria-hidden="true" className="text-[#F36F21]" />
                <span>Tiến độ & Nhật ký Cổng Trực tiếp</span>
              </Space>
            }
            extra={
              <Text strong className="tabular-nums text-[#F36F21]">
                {attendancePct}%
              </Text>
            }
          >
            <div className="space-y-3">
              {selectedEvent && (
                <Text type="secondary" className="block truncate text-xs">
                  {selectedEvent.locationName} · {formatDateTime(selectedEvent.startTime)}
                </Text>
              )}

              <Row gutter={10}>
                <Col span={8}>
                  <Card size="small" styles={{ body: { padding: '8px 10px' } }}>
                    <Statistic
                      title={<span className="text-[11px]">Tổng vé hợp lệ</span>}
                      value={attendance?.totalEligible ?? 0}
                      valueStyle={{ fontSize: 18, fontWeight: 700 }}
                    />
                  </Card>
                </Col>
                <Col span={8}>
                  <Card size="small" styles={{ body: { padding: '8px 10px' } }}>
                    <Statistic
                      title={<span className="text-[11px]">Đã qua cổng</span>}
                      value={passedGateCount}
                      valueStyle={{ fontSize: 18, fontWeight: 700, color: '#16A34A' }}
                    />
                  </Card>
                </Col>
                <Col span={8}>
                  <Card size="small" styles={{ body: { padding: '8px 10px' } }}>
                    <Statistic
                      title={<span className="text-[11px]">Chưa đến</span>}
                      value={attendance?.notArrivedCount ?? 0}
                      valueStyle={{ fontSize: 18, fontWeight: 700, color: '#D97706' }}
                    />
                  </Card>
                </Col>
              </Row>

              <Progress
                percent={attendancePct}
                strokeColor="#F36F21"
                size="small"
                showInfo={false}
              />

              <Input.Search
                size="small"
                allowClear
                value={feedSearch}
                onChange={(e) => setFeedSearch(e.target.value)}
                placeholder="Lọc nhanh tên, MSSV, mã vé, số ghế..."
              />

              <Table<AttendanceItem>
                rowKey="registrationId"
                size="small"
                columns={attendanceColumns}
                dataSource={filteredAttendanceItems}
                scroll={{ y: 420 }}
                pagination={{ pageSize: 15, simple: true, hideOnSinglePage: true }}
                onRow={(record) => ({
                  onClick: () => {
                    const code = record.ticketCode || record.studentCode || '';
                    if (code) {
                      setQueryInput(code);
                      void handleInspect(code, false);
                    }
                  },
                  style: { cursor: 'pointer' },
                })}
                locale={{
                  emptyText: (
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description="Chưa có người tham dự đủ điều kiện điểm danh."
                    />
                  ),
                }}
              />
            </div>
          </Card>
        </Col>
      </Row>

      {/* Anti-Buddy Suspicious Check-In Alerts (Admin & EventManager only) */}
      {canViewSuspicious && (
        <Card
          size="small"
          title={
            <Space>
              <WarningOutlined aria-hidden="true" className="text-red-600" />
              <span>Cảnh báo Gian lận Điểm danh (Chống điểm danh hộ)</span>
            </Space>
          }
          extra={
            <Badge
              count={suspiciousLogs.length}
              showZero
              color={suspiciousLogs.length > 0 ? '#DC2626' : '#16A34A'}
            />
          }
        >
          <Table<SuspiciousCheckInLogItem>
            rowKey="id"
            size="small"
            columns={suspiciousColumns}
            dataSource={suspiciousLogs}
            pagination={{ pageSize: 6, hideOnSinglePage: true }}
            scroll={{ x: 700 }}
            locale={{
              emptyText: (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="Chưa ghi nhận lượt quét trùng thiết bị hoặc ngoài bán kính GPS nào cho sự kiện này."
                />
              ),
            }}
          />
        </Card>
      )}
    </div>
  );
}

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Armchair,
  Building2,
  CheckCircle2,
  Clock,
  Crown,
  Lock,
  Mail,
  Phone,
  Radio,
  RefreshCw,
  ScanLine,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Ticket,
  UserCircle2,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { eventsApi } from '@/features/events/api';
import { EventSummary } from '@/features/events/types';
import { checkInApi } from '@/features/checkin/api';
import {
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
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/formatDate';
import { getCheckTypeLabel, getRegistrationStatusLabel } from '@/utils/labels';

const VERDICT_META: Record<
  TicketVerificationVerdict,
  {
    headline: string;
    containerClass: string;
    icon: typeof CheckCircle2;
  }
> = {
  EligibleForCheckIn: {
    headline: 'VÉ HỢP LỆ — SẴN SÀNG CHO QUA CỔNG (VÀO)',
    containerClass:
      'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700/70 dark:bg-emerald-950/50 dark:text-emerald-200',
    icon: CheckCircle2,
  },
  EligibleForCheckOut: {
    headline: 'VÉ HỢP LỆ — SẴN SÀNG XÁC NHẬN RA CỔNG',
    containerClass:
      'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700/70 dark:bg-emerald-950/50 dark:text-emerald-200',
    icon: CheckCircle2,
  },
  AlreadyCheckedIn: {
    headline: 'ĐÃ ĐIỂM DANH VÀO TRƯỚC ĐÓ',
    containerClass:
      'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-200',
    icon: Clock,
  },
  AlreadyCompleted: {
    headline: 'ĐÃ HOÀN TẤT ĐIỂM DANH',
    containerClass:
      'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-700/70 dark:bg-sky-950/50 dark:text-sky-200',
    icon: ShieldCheck,
  },
  InWaitlist: {
    headline: 'KHÔNG HỢP LỆ — ĐANG Ở HÀNG CHỜ',
    containerClass:
      'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-700/70 dark:bg-rose-950/50 dark:text-rose-200',
    icon: AlertTriangle,
  },
  CancelledOrInvalid: {
    headline: 'VÉ KHÔNG HỢP LỆ / SAI SỰ KIỆN / ĐÃ HỦY',
    containerClass:
      'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-700/70 dark:bg-rose-950/50 dark:text-rose-200',
    icon: XCircle,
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
      // Gentle royal dual-chime for VIP reception
      playTone(880, 0, 0.16, 0.12);
      playTone(1318.5, 0.14, 0.28, 0.14);
    } else {
      // Crisp single beep for standard ticket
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

  const [events, setEvents] = useState<EventSummary[]>([]);
  const [selectedEventId, setSelectedEventId] = useState(() => searchParams.get('eventId') ?? '');
  const [checkType, setCheckType] = useState<DynamicQrCheckType>('CheckIn');
  const [autoConfirmOnScan, setAutoConfirmOnScan] = useState(false);

  const [queryInput, setQueryInput] = useState('');
  const [inspecting, setInspecting] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const [inspection, setInspection] = useState<TicketInspectionResult | null>(null);
  const [inspectionError, setInspectionError] = useState<string | null>(null);
  const [lastConfirmed, setLastConfirmed] = useState<CheckInActionResult | null>(null);

  const [attendance, setAttendance] = useState<EventAttendanceSummary | null>(null);
  const [suspiciousLogs, setSuspiciousLogs] = useState<SuspiciousCheckInLogItem[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);

  useEffect(() => {
    setLoadingEvents(true);
    eventsApi
      .getScannerAssignedEvents()
      .then((list) => {
        setEvents(list);
        const paramId = searchParams.get('eventId');
        const matchedParam = paramId ? list.find((e) => e.id === paramId) : undefined;
        const defaultEv = matchedParam ?? list.find((e) => e.status === 'Approved') ?? list[0];
        if (defaultEv) {
          setSelectedEventId(defaultEv.id);
        }
      })
      .catch((err) => {
        toast.error(err instanceof Error ? err.message : 'Không tải được danh sách sự kiện trực.');
      })
      .finally(() => setLoadingEvents(false));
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
      // Re-inspect so the verification card updates immediately to show CheckInTime / Verifier
      try {
        const refreshed = await checkInApi.inspectTicket(selectedEventId, codeOrStudentCode.trim());
        setInspection(refreshed);
      } catch {
        // Keep last confirmed banner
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

  // Automatically lock Gate Mode to CheckIn when the selected event does not require Check-out
  useEffect(() => {
    if (selectedEvent && !selectedEvent.requireCheckOut && checkType !== 'CheckIn') {
      setCheckType('CheckIn');
    }
  }, [selectedEvent, checkType]);

  const verdictMeta = inspection ? VERDICT_META[inspection.verdict] : null;
  const VerdictIcon = verdictMeta?.icon ?? CheckCircle2;

  const canConfirmSelectedMode = Boolean(
    inspection &&
      ((checkType === 'CheckIn' && inspection.canConfirmCheckIn) ||
        (checkType === 'CheckOut' && inspection.canConfirmCheckOut))
  );

  const attendancePct =
    attendance && attendance.totalEligible > 0
      ? Math.min(
          100,
          Math.round(
            ((attendance.checkedInOnlyCount + attendance.completedCount) /
              attendance.totalEligible) *
              100
          )
        )
      : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#181512] dark:text-[#FAF6F3]">
              Trạm Soát Vé QR Hội Trường
            </h1>
            <Badge tone="brand">
              <span className="inline-flex items-center gap-1">
                <Radio className="h-3 w-3 animate-pulse" />
                Trực tuyến
              </span>
            </Badge>
          </div>
          <p className="mt-0.5 text-sm text-[#6B615A] dark:text-[#A89E96]">
            Quét mã QR vé Sinh viên hoặc Thiệp mời Đại biểu VIP (DNU-VIP-...) để đối chiếu và xác nhận cho qua cổng.
          </p>
        </div>
        {selectedEventId && (
          <Button variant="outline" size="sm" onClick={() => void loadAttendance(selectedEventId)}>
            <RefreshCw className="h-3.5 w-3.5" />
            Làm mới danh sách
          </Button>
        )}
      </div>

      {/* Event Selector & Gate Mode Bar */}
      <Card className="space-y-4 p-4">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-5">
            <label
              htmlFor="scanner-event-select"
              className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]"
            >
              Sự kiện được phân công ({events.length})
            </label>
            <select
              id="scanner-event-select"
              disabled={loadingEvents || events.length === 0}
              value={selectedEventId}
              onChange={(e) => handleSelectEvent(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#E2DAD1] bg-white px-3 text-sm font-medium text-[#181512] focus:border-[#F36F21] focus:outline-none dark:border-[#38322D] dark:bg-[#161412] dark:text-[#FAF6F3]"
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
          </div>

          {/* Gate Mode Toggle */}
          <div className="lg:col-span-4">
            <span className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
              Chế độ cổng kiểm soát
            </span>
            <div className="grid grid-cols-2 rounded-xl border border-[#EFEAE4] bg-[#F7F4F0] p-1 dark:border-[#2B2623] dark:bg-[#211E1B]">
              <button
                type="button"
                onClick={() => setCheckType('CheckIn')}
                className={cn(
                  'cursor-pointer rounded-lg py-1.5 text-xs font-bold transition-colors',
                  checkType === 'CheckIn'
                    ? 'bg-[#F36F21] text-white shadow-sm'
                    : 'text-[#5C534D] hover:text-[#181512] dark:text-[#C7BEB6]'
                )}
              >
                Cổng Vào · Điểm danh vào
              </button>
              <button
                type="button"
                disabled={!isCheckOutAllowed}
                title={
                  isCheckOutAllowed
                    ? 'Chuyển sang chế độ xác nhận điểm danh ra cuối giờ'
                    : 'Sự kiện này chỉ yêu cầu điểm danh vào đầu giờ'
                }
                onClick={() => {
                  if (isCheckOutAllowed) setCheckType('CheckOut');
                }}
                className={cn(
                  'inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-bold transition-colors',
                  !isCheckOutAllowed
                    ? 'cursor-not-allowed text-[#A89E96] opacity-60 dark:text-[#6B615A]'
                    : checkType === 'CheckOut'
                      ? 'cursor-pointer bg-amber-500 text-white shadow-sm'
                      : 'cursor-pointer text-[#5C534D] hover:text-[#181512] dark:text-[#C7BEB6]'
                )}
              >
                {!isCheckOutAllowed && <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />}
                <span>Cổng Ra · Điểm danh ra</span>
              </button>
            </div>
            {selectedEvent && !selectedEvent.requireCheckOut && (
              <p className="mt-1 flex items-center gap-1 text-[11px] text-[#7A7068] dark:text-[#9C9289]">
                <Lock className="h-3 w-3 shrink-0 text-[#8A8078]" aria-hidden="true" />
                <span>Sự kiện này chỉ yêu cầu điểm danh vào đầu giờ</span>
              </p>
            )}
          </div>

          {/* Safe Camera Auto-Confirm Toggle */}
          <div className="lg:col-span-3">
            <span className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
              Tự động cho qua cổng khi quét Camera
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={autoConfirmOnScan}
              onClick={() => setAutoConfirmOnScan((prev) => !prev)}
              className={cn(
                'flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors',
                autoConfirmOnScan
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700/70 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-[#E2DAD1] bg-white text-[#3F3832] dark:border-[#38322D] dark:bg-[#161412] dark:text-[#D5CCC4]'
              )}
            >
              <span className="truncate">
                {autoConfirmOnScan ? 'Bật · Tự xác nhận' : 'Chỉ kiểm tra vé'}
              </span>
              <span
                className={cn(
                  'inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors',
                  autoConfirmOnScan
                    ? 'justify-end bg-emerald-600'
                    : 'justify-start bg-[#D5CCC4] dark:bg-[#38322D]'
                )}
              >
                <span className="h-4 w-4 rounded-full bg-white shadow-sm" />
              </span>
            </button>
            <p className="mt-1 text-[11px] text-[#7A7068] dark:text-[#9C9289]">
              {autoConfirmOnScan
                ? 'Camera quét vé hợp lệ sẽ tự động ghi nhận.'
                : 'An toàn: đối chiếu thông tin SV trước khi bấm xác nhận.'}
            </p>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN (7 cols): Camera + Search + Large Student Verification Card */}
        <div className="space-y-5 lg:col-span-7">
          {/* Manual Search & Camera Box */}
          <Card className="space-y-4">
            <form onSubmit={handleManualSubmit} className="space-y-2.5">
              <label
                htmlFor="scanner-ticket-input"
                className="flex items-center justify-between text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]"
              >
                <span>Tra cứu nhanh Mã vé QR / Thiệp VIP hoặc MSSV</span>
                <span className="font-mono text-[11px] font-normal text-[#8A8078]">
                  VD: DNU-VIP-26AI-0001, DNU-26AI-0001 hoặc SINHVIEN
                </span>
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A8078]" />
                  <input
                    id="scanner-ticket-input"
                    type="text"
                    value={queryInput}
                    onChange={(e) => setQueryInput(e.target.value)}
                    placeholder="Quét mã QR hoặc nhập Mã vé VIP (DNU-VIP-...) / Mã vé SV / MSSV..."
                    className="h-11 w-full rounded-xl border border-[#E2DAD1] bg-white pl-9 pr-3 text-sm font-medium text-[#181512] placeholder:text-[#8A8078] focus:border-[#F36F21] focus:outline-none focus:ring-2 focus:ring-[#F36F21]/15 dark:border-[#38322D] dark:bg-[#161412] dark:text-[#FAF6F3]"
                  />
                </div>
                <Button type="submit" size="lg" disabled={inspecting || !selectedEventId}>
                  <ScanLine className="h-4 w-4" />
                  {inspecting ? 'Đang tra...' : 'Kiểm tra vé'}
                </Button>
              </div>
            </form>

            {/* Camera Scanner */}
            <QrCameraScanner
              onScan={(decoded) => {
                setQueryInput(decoded);
                void handleInspect(decoded, true);
              }}
            />
          </Card>

          {/* Inspection Error */}
          {inspectionError && (
            <Card className="flex items-start gap-3 border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200">
              <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-rose-600 dark:text-rose-400" />
              <div>
                <p className="text-sm font-extrabold">KHÔNG TÌM THẤY THÔNG TIN VÉ HỢP LỆ</p>
                <p className="mt-0.5 text-xs">{inspectionError}</p>
              </div>
            </Card>
          )}

          {/* Large, High-Contrast Student / VIP Guest & Ticket Verification Card */}
          {inspection && verdictMeta && (() => {
            const isVipTicket = inspection.ticketTier === 'Vip';
            const isExternalVip = Boolean(inspection.isExternalVipGuest);
            return (
            <Card
              className={cn(
                'overflow-hidden p-0',
                isVipTicket &&
                  'border-2 border-amber-400 shadow-lg shadow-amber-500/15 ring-2 ring-amber-400/25 dark:border-amber-500/80 dark:ring-amber-500/20'
              )}
            >
              {/* VIP Royal Reception Banner */}
              {isVipTicket && (
                <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#F36F21] px-5 py-3 text-white">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/20 backdrop-blur-sm">
                      <Crown className="h-4 w-4 text-white" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-xs font-black uppercase tracking-wider">
                        {isExternalVip
                          ? 'CHÀO ĐÓN ĐẠI BIỂU / KHÁCH MỜI VIP'
                          : 'CHÀO ĐÓN SINH VIÊN HẠNG VIP'}
                      </p>
                      <p className="text-[11px] font-medium text-amber-50/95">
                        Mời lễ tân tiếp đón ưu tiên & dẫn vào khu vực Đại biểu
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#181512]/85 px-3 py-1 text-xs font-extrabold tracking-wide text-amber-300 shadow-sm">
                    <Armchair className="h-3.5 w-3.5" aria-hidden="true" />
                    KHU ĐẠI BIỂU · GHẾ {inspection.seatLabel || 'VIP'}
                  </span>
                </div>
              )}

              {/* Verdict Header Banner */}
              <div
                className={cn(
                  'flex items-start gap-3 border-b px-5 py-4',
                  verdictMeta.containerClass
                )}
              >
                <VerdictIcon className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold tracking-tight">{verdictMeta.headline}</p>
                  <p className="mt-0.5 text-xs opacity-90">{inspection.verdictMessage}</p>
                </div>
              </div>

              {/* Guest / Student Identity Block */}
              <div className="space-y-4 p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  {inspection.avatarUrl ? (
                    <img
                      src={inspection.avatarUrl}
                      alt={inspection.fullName}
                      className={cn(
                        'h-20 w-20 shrink-0 rounded-2xl object-cover ring-2',
                        isVipTicket
                          ? 'ring-amber-400 dark:ring-amber-500'
                          : 'ring-[#FDEEE3] dark:ring-[#F36F21]/30'
                      )}
                    />
                  ) : (
                    <div
                      className={cn(
                        'flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl',
                        isVipTicket
                          ? 'bg-gradient-to-br from-amber-100 to-orange-100 text-amber-700 ring-2 ring-amber-300 dark:from-amber-500/25 dark:to-[#F36F21]/20 dark:text-amber-300 dark:ring-amber-500/40'
                          : 'bg-[#FDEEE3] text-[#E05A10] dark:bg-[#F36F21]/18 dark:text-[#FF944D]'
                      )}
                    >
                      {isVipTicket ? (
                        <Crown className="h-10 w-10" aria-hidden="true" />
                      ) : (
                        <UserCircle2 className="h-11 w-11" />
                      )}
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-extrabold text-[#181512] dark:text-[#FAF6F3]">
                        {inspection.fullName}
                      </h2>
                      {isVipTicket && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-900 dark:bg-amber-500/25 dark:text-amber-200">
                          <Crown className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" aria-hidden="true" />
                          {isExternalVip ? 'KHÁCH MỜI VIP' : 'VÉ HẠNG VIP'}
                        </span>
                      )}
                      {!isExternalVip && inspection.studentCode && (
                        <Badge tone="brand">MSSV: {inspection.studentCode}</Badge>
                      )}
                      {!isExternalVip && !inspection.studentIsActive && (
                        <Badge tone="danger">Tài khoản bị khóa</Badge>
                      )}
                    </div>

                    {isExternalVip ? (
                      <p className="text-sm font-bold text-amber-800 dark:text-amber-300">
                        {inspection.vipTitleOrOrganization || 'Đại biểu / Khách mời danh dự'}
                      </p>
                    ) : (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5C534D] dark:text-[#C7BEB6]">
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="h-3.5 w-3.5 text-[#F36F21]" />
                          {inspection.facultyName || 'Chưa phân khoa'}
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                          <Crown className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                          Uy tín: {inspection.reputationScore}/100
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#7A7068] dark:text-[#9C9289]">
                      {inspection.email && (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3.5 w-3.5" />
                          {inspection.email}
                        </span>
                      )}
                      {inspection.phoneNumber && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5" />
                          {inspection.phoneNumber}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* VIP Seat & Reception Note Box */}
                {isVipTicket && (
                  <div className="grid grid-cols-1 gap-3 rounded-xl border border-amber-300/90 bg-amber-50/90 p-3.5 dark:border-amber-500/40 dark:bg-amber-950/35 sm:grid-cols-2">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                        Khu vực & Số ghế Đại biểu
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-base font-black text-[#181512] dark:text-amber-100">
                        <Armchair className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                        KHU ĐẠI BIỂU · GHẾ {inspection.seatLabel || 'VIP'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                        Ghi chú Lễ tân đón tiếp
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-[#3F3832] dark:text-amber-100/90">
                        {inspection.receptionNote ||
                          'Đón tiếp ưu tiên tại sảnh chính và hướng dẫn vào hàng ghế VIP.'}
                      </p>
                    </div>
                  </div>
                )}

                {/* Ticket & Event Details */}
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#EFEAE4] bg-[#FAF7F4] p-3.5 text-xs dark:border-[#2B2623] dark:bg-[#211E1B] sm:grid-cols-2">
                  <div>
                    <p className="text-[#7A7068] dark:text-[#9C9289]">Mã vé điện tử</p>
                    <p className="mt-0.5 flex items-center gap-1.5 font-mono text-sm font-bold text-[#181512] dark:text-[#FAF6F3]">
                      <Ticket className="h-4 w-4 text-[#F36F21]" />
                      {inspection.ticketCode || 'Không có mã vé'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#7A7068] dark:text-[#9C9289]">Trạng thái đăng ký</p>
                    <p className="mt-0.5 font-bold text-[#181512] dark:text-[#FAF6F3]">
                      {getRegistrationStatusLabel(inspection.registrationStatus)}
                      {!inspection.isAssignedEventMatch && (
                        <span className="ml-1.5 text-rose-600 dark:text-rose-400">
                          (SAI SỰ KIỆN!)
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="sm:col-span-2">
                    <p className="text-[#7A7068] dark:text-[#9C9289]">Sự kiện ghi trên vé</p>
                    <p className="mt-0.5 font-semibold text-[#181512] dark:text-[#FAF6F3]">
                      {inspection.eventTitle}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#7A7068] dark:text-[#9C9289]">Thời điểm điểm danh vào</p>
                    <p className="mt-0.5 font-medium text-[#181512] dark:text-[#FAF6F3]">
                      {inspection.checkInTime ? formatDateTime(inspection.checkInTime) : 'Chưa điểm danh vào'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#7A7068] dark:text-[#9C9289]">
                      {inspection.requireCheckOut ? 'Thời điểm điểm danh ra' : 'Người xác nhận'}
                    </p>
                    <p className="mt-0.5 font-medium text-[#181512] dark:text-[#FAF6F3]">
                      {inspection.requireCheckOut
                        ? inspection.checkOutTime
                          ? formatDateTime(inspection.checkOutTime)
                          : 'Chưa điểm danh ra'
                        : inspection.verifiedByName || '—'}
                    </p>
                  </div>
                </div>

                {/* Big Primary Confirmation CTA */}
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  {canConfirmSelectedMode ? (
                    <Button
                      size="lg"
                      className={cn(
                        'flex-1 py-3 text-sm font-extrabold',
                        isVipTicket &&
                          'bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#F36F21] text-white shadow-md shadow-amber-500/25 hover:brightness-105'
                      )}
                      disabled={confirming}
                      onClick={() =>
                        void runConfirmScan(
                          inspection.ticketCode || inspection.studentCode || queryInput,
                          checkType
                        )
                      }
                    >
                      {isVipTicket ? (
                        <Sparkles className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="h-5 w-5" />
                      )}
                      {confirming
                        ? 'Đang ghi nhận...'
                        : checkType === 'CheckIn'
                          ? isVipTicket
                            ? '★ Xác nhận Cho Qua Cổng · Đón Khách VIP'
                            : 'Xác nhận Cho Qua Cổng (Vào)'
                          : isVipTicket
                            ? '★ Xác nhận Tiễn Khách VIP Ra Cổng'
                            : 'Xác nhận Ra Cổng'}
                    </Button>
                  ) : inspection.canConfirmCheckIn && checkType !== 'CheckIn' ? (
                    <Button
                      size="lg"
                      className="flex-1"
                      disabled={confirming}
                      onClick={() =>
                        void runConfirmScan(
                          inspection.ticketCode || inspection.studentCode || queryInput,
                          'CheckIn'
                        )
                      }
                    >
                      <CheckCircle2 className="h-5 w-5" />
                      Chuyển sang Xác nhận vào cổng ngay
                    </Button>
                  ) : inspection.canConfirmCheckOut && checkType !== 'CheckOut' ? (
                    <Button
                      size="lg"
                      variant="secondary"
                      className="flex-1"
                      disabled={confirming}
                      onClick={() =>
                        void runConfirmScan(
                          inspection.ticketCode || inspection.studentCode || queryInput,
                          'CheckOut'
                        )
                      }
                    >
                      <CheckCircle2 className="h-5 w-5" />
                      Xác nhận điểm danh ra cuối giờ
                    </Button>
                  ) : null}

                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => {
                      setInspection(null);
                      setInspectionError(null);
                      setQueryInput('');
                    }}
                  >
                    Quét vé tiếp theo
                  </Button>
                </div>

                {lastConfirmed && (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      Đã lưu thành công ({getCheckTypeLabel(lastConfirmed.actionPerformed)}) · Trạng thái:{' '}
                      <strong>{getRegistrationStatusLabel(lastConfirmed.registrationStatus)}</strong>
                      {lastConfirmed.seatLabel ? ` · Ghế: ${lastConfirmed.seatLabel}` : ''}
                      {lastConfirmed.verifiedByName
                        ? ` · Xác nhận bởi: ${lastConfirmed.verifiedByName}`
                        : ''}
                    </span>
                  </div>
                )}
              </div>
            </Card>
            );
          })()}
        </div>

        {/* RIGHT COLUMN (5 cols): Live Attendance Progress & Recent Scanned Feed */}
        <Card className="flex flex-col space-y-4 lg:col-span-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#181512] dark:text-[#FAF6F3]">
                Tiến độ Soát vé Hội trường
              </h2>
              <span className="text-xs font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {attendancePct}%
              </span>
            </div>
            {selectedEvent && (
              <p className="truncate text-xs text-[#7A7068] dark:text-[#9C9289]">
                {selectedEvent.locationName} · {formatDateTime(selectedEvent.startTime)}
              </p>
            )}
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFEAE4] dark:bg-[#2B2623]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#F36F21] to-emerald-500 transition-all duration-500"
                style={{ width: `${attendancePct}%` }}
              />
            </div>

            {attendance && (
              <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                <div className="rounded-xl bg-[#FAF7F4] p-2.5 dark:bg-[#211E1B]">
                  <p className="text-[11px] text-[#7A7068] dark:text-[#9C9289]">Chưa đến</p>
                  <p className="mt-0.5 text-lg font-extrabold tabular-nums text-[#181512] dark:text-[#FAF6F3]">
                    {attendance.notArrivedCount}
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50 p-2.5 dark:bg-amber-500/15">
                  <p className="text-[11px] text-amber-700 dark:text-amber-300">Đã vào cổng</p>
                  <p className="mt-0.5 text-lg font-extrabold tabular-nums text-amber-700 dark:text-amber-300">
                    {attendance.checkedInOnlyCount}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50 p-2.5 dark:bg-emerald-500/15">
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300">Hoàn thành</p>
                  <p className="mt-0.5 text-lg font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">
                    {attendance.completedCount}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto border-t border-[#EFEAE4] pt-3 dark:border-[#2B2623] max-h-[460px]">
            {!attendance || attendance.items.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#8A8078] dark:text-[#8E847C]">
                Chưa có sinh viên đủ điều kiện điểm danh cho sự kiện này.
              </p>
            ) : (
              attendance.items.map((item) => {
                const isVipRow = item.ticketTier === 'Vip';
                return (
                <button
                  key={item.registrationId}
                  type="button"
                  onClick={() => {
                    const code = item.ticketCode || item.studentCode || '';
                    if (code) {
                      setQueryInput(code);
                      void handleInspect(code, false);
                    }
                  }}
                  className={cn(
                    'flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs transition-colors',
                    isVipRow
                      ? 'border-amber-300/80 bg-amber-50/70 hover:border-amber-400 hover:bg-amber-50 dark:border-amber-500/40 dark:bg-amber-950/25 dark:hover:border-amber-500/70'
                      : 'border-[#EFEAE4] bg-[#FAF7F4] hover:border-[#F36F21]/40 hover:bg-[#FFF5EE] dark:border-[#2B2623] dark:bg-[#211E1B] dark:hover:border-[#F36F21]/40'
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate font-bold text-[#181512] dark:text-[#FAF6F3]">
                        {item.fullName}{' '}
                        {!item.isExternalVipGuest && (
                          <span className="font-mono font-normal text-[#7A7068] dark:text-[#9C9289]">
                            ({item.studentCode || 'SV'})
                          </span>
                        )}
                      </p>
                      {isVipRow && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-900 dark:bg-amber-500/25 dark:text-amber-200">
                          <Crown className="h-2.5 w-2.5" aria-hidden="true" />
                          VIP{item.seatLabel ? ` · ${item.seatLabel}` : ''}
                        </span>
                      )}
                    </div>
                    {item.isExternalVipGuest && item.vipTitleOrOrganization && (
                      <p className="mt-0.5 truncate text-[11px] font-medium text-amber-800 dark:text-amber-300">
                        {item.vipTitleOrOrganization}
                      </p>
                    )}
                    <p className="mt-0.5 truncate font-mono text-[11px] text-[#7A7068] dark:text-[#9C9289]">
                      {item.ticketCode || '—'}
                      {item.checkInTime ? ` · Vào ${formatDateTime(item.checkInTime)}` : ''}
                    </p>
                    {item.verifiedByName && (
                      <p className="mt-0.5 truncate text-[10px] text-[#8A8078]">
                        Duyệt bởi: {item.verifiedByName}
                      </p>
                    )}
                  </div>
                  <Badge
                    tone={
                      item.attendanceStage === 'Hoàn thành'
                        ? 'success'
                        : item.attendanceStage === 'Đã Check-in'
                          ? 'warning'
                          : 'neutral'
                    }
                  >
                    {item.attendanceStage === 'Đã Check-in' ? 'Đã điểm danh vào' : item.attendanceStage}
                  </Badge>
                </button>
                );
              })
            )}
          </div>
        </Card>
      </div>

      {/* Anti-Buddy Suspicious Check-In Alerts (Admin & EventManager only) */}
      {canViewSuspicious && (
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-bold text-[#181512] dark:text-[#FAF6F3]">
              <ShieldAlert className="h-5 w-5 text-rose-600" />
              Cảnh báo Gian lận Điểm danh (Chống điểm danh hộ)
            </h2>
            <Badge tone={suspiciousLogs.length > 0 ? 'danger' : 'success'}>
              {suspiciousLogs.length} lượt cảnh báo
            </Badge>
          </div>

          {suspiciousLogs.length === 0 ? (
            <p className="py-2 text-xs text-[#7A7068] dark:text-[#9C9289]">
              Chưa ghi nhận lượt quét trùng thiết bị hoặc ngoài bán kính GPS nào cho sự kiện đang chọn.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {suspiciousLogs.slice(0, 10).map((log) => (
                <div
                  key={log.id}
                  className="space-y-1 rounded-xl border border-rose-200 bg-rose-50/50 p-3 text-xs dark:border-rose-900/60 dark:bg-rose-950/35"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-bold text-[#181512] dark:text-[#FAF6F3]">
                      {log.studentName} ({log.studentCode || 'SV'})
                    </span>
                    <Badge tone={log.attemptType === 'DeviceSharedAttempt' ? 'danger' : 'warning'}>
                      {log.attemptType === 'DeviceSharedAttempt'
                        ? 'Trùng thiết bị'
                        : log.attemptType === 'OutOfGpsRadius'
                          ? 'Ngoài bán kính GPS'
                          : 'Sai số GPS cao'}
                    </Badge>
                  </div>
                  <p className="text-[#3F3832] dark:text-[#D5CCC4]">{log.detailMessage}</p>
                  <p className="text-[11px] text-[#8A8078] dark:text-[#8E847C]">
                    {formatDateTime(log.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

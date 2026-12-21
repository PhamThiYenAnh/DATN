import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  CheckCircle2,
  Copy,
  Maximize2,
  Minimize2,
  Monitor,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { checkInApi } from '@/features/checkin/api';
import { DynamicQrCheckType, DynamicQrData } from '@/features/checkin/types';
import { RealtimeAttendancePayload, realtimeClient } from '@/services/realtimeClient';
import { toast } from '@/store/toastStore';
import { cn } from '@/utils/cn';

function CountdownRing({
  secondsLeft,
  windowSeconds,
  kiosk,
}: {
  secondsLeft: number;
  windowSeconds: number;
  kiosk: boolean;
}) {
  const size = kiosk ? 148 : 116;
  const strokeWidth = kiosk ? 10 : 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.max(0, Math.min(1, secondsLeft / Math.max(1, windowSeconds)));
  const dashOffset = circumference * (1 - progress);

  const ringColor =
    secondsLeft <= 5
      ? '#f43f5e'
      : secondsLeft <= 10
        ? '#f59e0b'
        : kiosk
          ? '#ff8b42'
          : '#F36F21';

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90 transform">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={kiosk ? 'rgba(255,255,255,0.12)' : 'currentColor'}
          strokeWidth={strokeWidth}
          className={kiosk ? undefined : 'text-[#EFEAE4] dark:text-[#2B2623]'}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={ringColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset,stroke] duration-1000 ease-linear"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span
          className={cn(
            'font-extrabold tabular-nums leading-none',
            kiosk ? 'text-4xl' : 'text-3xl',
            secondsLeft <= 5
              ? 'animate-pulse text-rose-500'
              : secondsLeft <= 10
                ? 'text-amber-500'
                : kiosk
                  ? 'text-white'
                  : 'text-brand-700 dark:text-brand-400'
          )}
        >
          {secondsLeft}s
        </span>
        <span
          className={cn(
            'mt-1 text-[10px] font-semibold uppercase tracking-wider',
            kiosk ? 'text-[#B5AAA0]' : 'text-[#7A7068] dark:text-[#9C9289]'
          )}
        >
          Đổi mã mới
        </span>
      </div>
    </div>
  );
}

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

  // Realtime SignalR subscription for live attendance counts & auditorium welcome banner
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

  // Sync Esc / browser fullscreen exit with Kiosk state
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
          // Kiosk overlay still activates cleanly even if Fullscreen API is restricted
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
      <div className="mx-auto max-w-4xl space-y-5">
        <Skeleton className="h-8 w-80" />
        <Card className="flex flex-col items-center space-y-6 py-10">
          <Skeleton className="h-72 w-72 rounded-3xl" />
          <Skeleton className="h-24 w-24 rounded-full" />
          <div className="grid w-full max-w-lg grid-cols-3 gap-3">
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
          </div>
        </Card>
      </div>
    );
  }

  if (!qrData) {
    return <Card className="text-sm text-rose-600 dark:text-rose-400">Không tải được dữ liệu QR sự kiện.</Card>;
  }

  const attendancePct =
    qrData.totalConfirmed > 0
      ? Math.min(100, Math.round((qrData.checkedInCount / qrData.totalConfirmed) * 100))
      : 0;

  // Fullscreen Auditorium Kiosk Presentation Mode
  if (kioskMode) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col justify-between overflow-y-auto bg-gradient-to-br from-[#181512] via-[#2C1810] to-[#181512] p-6 text-white sm:p-10">
        {/* Top Kiosk Bar */}
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide',
                  checkType === 'CheckIn'
                    ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                    : 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40'
                )}
              >
                <Monitor className="h-3.5 w-3.5" />
                {checkType === 'CheckIn' ? 'MÀN CHIẾU ĐIỂM DANH VÀO' : 'MÀN CHIẾU ĐIỂM DANH RA'}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F36F21]/20 px-3 py-1 text-xs font-semibold text-[#FFD0AD] ring-1 ring-[#F36F21]/40">
                <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-400" />
                Trực tuyến theo thời gian thực
              </span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
              {qrData.eventTitle}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {qrData.requireCheckOut && (
              <div className="inline-flex rounded-xl border border-white/15 bg-white/5 p-1">
                <button
                  type="button"
                  onClick={() => setCheckType('CheckIn')}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                    checkType === 'CheckIn' ? 'bg-[#F36F21] text-white' : 'text-stone-300 hover:text-white'
                  )}
                >
                  Điểm danh vào
                </button>
                <button
                  type="button"
                  onClick={() => setCheckType('CheckOut')}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                    checkType === 'CheckOut' ? 'bg-amber-500 text-white' : 'text-[#B5AAA0] hover:text-white'
                  )}
                >
                  Điểm danh ra
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={toggleKioskProjection}
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur hover:bg-white/20"
            >
              <Minimize2 className="h-4 w-4" />
              Thoát toàn màn hình (ESC)
            </button>
          </div>
        </div>

        {/* Realtime Welcome Banner */}
        {welcomeBanner && (
          <div
            role="status"
            aria-live="polite"
            className="mx-auto my-4 flex w-full max-w-4xl items-center justify-center gap-3 rounded-2xl border border-emerald-400/60 bg-emerald-500/20 px-6 py-4 text-center shadow-xl backdrop-blur"
          >
            <Sparkles className="h-7 w-7 shrink-0 text-emerald-300" />
            <p className="text-lg font-bold text-white sm:text-2xl">
              Chào mừng{' '}
              <span className="text-emerald-300">
                {welcomeBanner.studentFullName}
                {welcomeBanner.studentCode ? ` — ${welcomeBanner.studentCode}` : ''}
              </span>{' '}
              vừa {welcomeBanner.checkType === 'CheckOut' ? 'điểm danh ra' : 'điểm danh vào'} thành công!
            </p>
          </div>
        )}

        {/* Main Kiosk Stage */}
        <div className="mx-auto my-auto grid w-full max-w-6xl grid-cols-1 items-center gap-8 py-6 lg:grid-cols-12">
          {/* Giant Ultra-Sharp QR Box */}
          <div className="flex flex-col items-center justify-center lg:col-span-6">
            <div className="relative rounded-[2rem] bg-white p-7 shadow-[0_0_80px_rgba(243,111,33,0.4)] ring-8 ring-white/15">
              <QRCodeSVG value={qrData.qrToken} size={340} level="M" includeMargin />
            </div>
            <p className="mt-4 flex items-center gap-2 text-sm text-[#FFD0AD]">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              Mở <strong>DNU UniEvent → Quét QR Hội trường</strong> trên điện thoại và quét mã QR động này
            </p>
          </div>

          {/* Right: 30s SVG Ring + Live Stats */}
          <div className="space-y-6 lg:col-span-6">
            <div className="flex flex-col items-center gap-5 rounded-3xl border border-white/10 bg-white/5 p-6 backdrop-blur-md sm:flex-row sm:items-center">
              <CountdownRing
                secondsLeft={secondsLeft}
                windowSeconds={qrData.windowSeconds}
                kiosk
              />
              <div className="space-y-1.5 text-center sm:text-left">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#FFB07A]">
                  Mã hóa động chống gian lận
                </p>
                <p className="text-xl font-bold text-white">
                  Mã QR tự xoay vòng mỗi {qrData.windowSeconds} giây
                </p>
                <p className="text-sm text-[#B5AAA0]">
                  Chống chụp ảnh gửi hộ từ xa, kết hợp xác thực bán kính GPS và dấu vân tay thiết bị.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-5 text-center backdrop-blur">
                <p className="text-xs font-medium text-[#B5AAA0]">Tổng đã đăng ký</p>
                <p className="mt-2 text-4xl font-extrabold tabular-nums text-white">
                  {qrData.totalConfirmed}
                </p>
              </div>
              <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/15 p-5 text-center backdrop-blur">
                <p className="flex items-center justify-center gap-1 text-xs font-medium text-emerald-200">
                  <Users className="h-3.5 w-3.5" /> Đã điểm danh vào
                </p>
                <p className="mt-2 text-4xl font-extrabold tabular-nums text-emerald-300">
                  {qrData.checkedInCount}
                </p>
              </div>
              <div className="rounded-2xl border border-[#F36F21]/40 bg-[#F36F21]/15 p-5 text-center backdrop-blur">
                <p className="flex items-center justify-center gap-1 text-xs font-medium text-[#FFD0AD]">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Hoàn thành
                </p>
                <p className="mt-2 text-4xl font-extrabold tabular-nums text-[#FFD0AD]">
                  {qrData.completedCount}
                </p>
              </div>
            </div>

            <div className="space-y-2 rounded-2xl border border-white/10 bg-white/5 p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-stone-300">
                <span>Tiến độ sinh viên vào hội trường</span>
                <span className="text-emerald-300">{attendancePct}%</span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#F36F21] to-emerald-400 transition-all duration-700"
                  style={{ width: `${attendancePct}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between text-xs text-[#8A8078] dark:text-[#8E847C]">
          <span>Chế độ trình chiếu hội trường DNU UniEvent · Tự động đồng bộ thời gian thực</span>
          <button
            type="button"
            onClick={() => void handleCopyQrToken()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-[#B5AAA0] hover:bg-white/10 hover:text-white"
          >
            {copiedToken ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedToken ? 'Đã sao chép mã QR' : 'Sao chép mã QR'}
          </button>
        </div>
      </div>
    );
  }

  // Standard Admin/Organizer Control View
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={checkType === 'CheckIn' ? 'success' : 'warning'}>
              Chế độ: {checkType === 'CheckIn' ? 'ĐIỂM DANH VÀO' : 'ĐIỂM DANH RA'}
            </Badge>
            <Badge tone="brand">
              <span className="inline-flex items-center gap-1">
                <Radio className="h-3 w-3 animate-pulse" />
                Trực tuyến
              </span>
            </Badge>
          </div>
          <h1 className="mt-1 text-2xl font-bold text-[#181512] dark:text-white">{qrData.eventTitle}</h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant={checkType === 'CheckIn' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setCheckType('CheckIn')}
          >
            QR Điểm danh vào
          </Button>
          {qrData.requireCheckOut && (
            <Button
              variant={checkType === 'CheckOut' ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setCheckType('CheckOut')}
            >
              QR Điểm danh ra
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => void fetchQr()}>
            <RefreshCw className="h-4 w-4" />
            Làm mới
          </Button>
          <Button variant="outline" size="sm" onClick={() => void handleCopyQrToken()}>
            {copiedToken ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            {copiedToken ? 'Đã sao chép' : 'Sao chép mã QR'}
          </Button>
          <Button variant="secondary" size="sm" onClick={toggleKioskProjection}>
            <Maximize2 className="h-4 w-4" />
            Trình chiếu toàn màn hình
          </Button>
        </div>
      </div>

      {welcomeBanner && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-center gap-3 rounded-2xl border-2 border-emerald-400 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 px-5 py-4 text-center shadow-md dark:border-emerald-500/70 dark:from-emerald-950/80 dark:via-teal-950/70 dark:to-emerald-950/80"
        >
          <Sparkles className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <p className="text-base font-bold text-emerald-900 dark:text-emerald-100 sm:text-lg">
            Chào mừng{' '}
            <span className="text-brand-700 dark:text-emerald-300">
              {welcomeBanner.studentFullName}
              {welcomeBanner.studentCode ? ` - ${welcomeBanner.studentCode}` : ''}
            </span>{' '}
            vừa {welcomeBanner.checkType === 'CheckOut' ? 'điểm danh ra' : 'điểm danh vào'} thành công!
          </p>
        </div>
      )}

      <Card className="p-6 sm:p-8">
        <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-12">
          {/* QR Box */}
          <div className="flex flex-col items-center md:col-span-6">
            <div className="rounded-3xl border-4 border-brand-100 bg-white p-6 shadow-xl dark:border-brand-500/30">
              <QRCodeSVG value={qrData.qrToken} size={280} level="M" includeMargin />
            </div>
            <p className="mt-3 text-center text-xs text-[#7A7068] dark:text-[#9C9289]">
              Nhấn <strong>Trình chiếu toàn màn hình</strong> để hiển thị sắc nét trên màn chiếu hội trường.
            </p>
          </div>

          {/* Right: Smooth SVG 30s Countdown Ring + Live Counters */}
          <div className="flex flex-col items-center space-y-6 md:col-span-6 md:items-stretch">
            <div className="flex flex-col items-center gap-4 rounded-2xl border border-[#EFEAE4] bg-[#FAF7F4] p-5 dark:border-[#2B2623] dark:bg-[#211E1B]/70 sm:flex-row">
              <CountdownRing
                secondsLeft={secondsLeft}
                windowSeconds={qrData.windowSeconds}
                kiosk={false}
              />
              <div className="space-y-1 text-center sm:text-left">
                <p className="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                  Mã QR Động {qrData.windowSeconds} Giây
                </p>
                <p className="text-sm font-semibold text-[#181512] dark:text-white">
                  Tự động tạo mã mới sau {secondsLeft} giây
                </p>
                <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">
                  Sinh viên mở mục Quét QR Hội trường trên điện thoại hoặc dán mã QR khi thử nghiệm trên máy tính.
                </p>
              </div>
            </div>

            <div className="grid w-full grid-cols-3 gap-3">
              <div className="rounded-xl bg-[#F7F4F0] p-3.5 text-center dark:bg-[#211E1B]">
                <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Tổng xác nhận</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#181512] dark:text-white">
                  {qrData.totalConfirmed}
                </p>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3.5 text-center dark:bg-emerald-950/50">
                <p className="flex items-center justify-center gap-1 text-xs text-emerald-700 dark:text-emerald-300">
                  <Users className="h-3.5 w-3.5" /> Đã điểm danh vào
                </p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">
                  {qrData.checkedInCount}
                </p>
              </div>
              <div className="rounded-xl bg-brand-50 p-3.5 text-center dark:bg-brand-950/50">
                <p className="text-xs text-brand-700 dark:text-brand-300">Hoàn thành</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-brand-700 dark:text-brand-300">
                  {qrData.completedCount}
                </p>
              </div>
            </div>

            <div className="w-full space-y-1.5">
              <div className="flex items-center justify-between text-xs font-medium text-[#5C534D] dark:text-[#9C9289]">
                <span>Tỷ lệ đã điểm danh</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">{attendancePct}%</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F3EFEA] dark:bg-[#211E1B]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-brand-600 to-emerald-500 transition-all duration-700"
                  style={{ width: `${attendancePct}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}

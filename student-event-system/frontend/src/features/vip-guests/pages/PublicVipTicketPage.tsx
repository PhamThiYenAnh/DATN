import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Building2,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Crown,
  ExternalLink,
  MapPin,
  Printer,
  ShieldAlert,
  Sparkles,
  Ticket,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DnuBrandMark } from '@/components/ui/DnuBrandMark';
import { EventLocationMap } from '@/components/ui/EventLocationMap';
import { Spinner } from '@/components/ui/Spinner';
import { vipGuestsApi } from '@/features/vip-guests/api';
import { PublicVipTicket, VipGuestStatus } from '@/features/vip-guests/types';
import { buildGoogleCalendarUrl, downloadEventIcs } from '@/utils/calendarExport';
import { formatDateTime } from '@/utils/formatDate';
import { cn } from '@/utils/cn';

const statusBadgeMap: Record<
  VipGuestStatus,
  { label: string; className: string; icon: typeof CheckCircle2 }
> = {
  Invited: {
    label: 'Thiệp mời Hợp lệ · Sẵn sàng đón tiếp',
    className:
      'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200',
    icon: Sparkles,
  },
  CheckedIn: {
    label: 'Đã đón tiếp điểm danh tại sự kiện',
    className:
      'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200',
    icon: CheckCircle2,
  },
  CheckedOut: {
    label: 'Đã hoàn tất tham dự sự kiện',
    className:
      'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-200',
    icon: CheckCircle2,
  },
  Cancelled: {
    label: 'Thiệp mời đã bị hủy',
    className:
      'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200',
    icon: XCircle,
  },
};

export function PublicVipTicketPage() {
  const { code } = useParams<{ code: string }>();
  const [ticket, setTicket] = useState<PublicVipTicket | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!code) {
      setError('Mã thiệp mời VIP không hợp lệ.');
      setLoading(false);
      return;
    }

    setLoading(true);
    vipGuestsApi
      .getPublicByCode(code)
      .then((res) => {
        setTicket(res);
        setError(null);
      })
      .catch((err) => {
        setTicket(null);
        setError(err instanceof Error ? err.message : 'Không tìm thấy thiệp mời VIP.');
      })
      .finally(() => setLoading(false));
  }, [code]);

  if (loading) {
    return (
      <div className="py-16">
        <Spinner label="Đang tải Thiệp mời Đại biểu VIP..." />
      </div>
    );
  }

  if (!ticket || error) {
    return (
      <div className="mx-auto max-w-lg py-12">
        <Card className="space-y-3 border-rose-200 bg-rose-50/70 text-center dark:border-rose-900/60 dark:bg-rose-950/35">
          <ShieldAlert className="mx-auto h-11 w-11 text-rose-600 dark:text-rose-400" aria-hidden="true" />
          <h1 className="text-lg font-extrabold text-rose-900 dark:text-rose-200">
            Không tìm thấy Thiệp mời VIP
          </h1>
          <p className="text-sm text-rose-700 dark:text-rose-300">
            {error || 'Mã thiệp mời không tồn tại hoặc đã hết hiệu lực trên hệ thống Trường Đại học Đại Nam.'}
          </p>
        </Card>
      </div>
    );
  }

  const statusMeta = statusBadgeMap[ticket.status];
  const StatusIcon = statusMeta.icon;
  const calendarInfo = {
    id: ticket.ticketCode,
    title: `[VIP] ${ticket.eventTitle}`,
    location: `${ticket.locationName} (Ghế ${ticket.seatLabel})`,
    startTime: ticket.startTime,
    endTime: ticket.endTime,
    description: `Thiệp mời Đại biểu VIP Trường Đại học Đại Nam\nĐại biểu: ${ticket.fullName} (${ticket.titleOrOrganization})\nVị trí ghế: ${ticket.seatLabel}\nMã vé: ${ticket.ticketCode}${ticket.receptionNote ? `\nGhi chú đón tiếp: ${ticket.receptionNote}` : ''}`,
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-4 print:max-w-none print:py-0">
      {/* Main Royal DNU VIP Invitation Pass */}
      <article className="overflow-hidden rounded-3xl border-2 border-amber-400/80 bg-white shadow-xl shadow-amber-950/10 dark:border-amber-500/50 dark:bg-[#191613] print:border print:shadow-none">
        {/* Royal Gold & DNU Orange Crest Banner */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#92400E] via-[#D97706] to-[#F36F21] px-6 py-7 text-white sm:px-9">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-white/10 blur-2xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-16 left-12 h-40 w-40 rounded-full bg-amber-300/20 blur-2xl"
          />

          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-white/95 p-1.5 shadow-md">
                <DnuBrandMark size="sm" variant="orange" />
              </div>
              <div>
                <p className="text-[11px] font-bold tracking-[0.18em] text-amber-100 uppercase">
                  DNU UniEvent · Trân trọng kính mời
                </p>
                <p className="text-sm font-extrabold tracking-tight text-white">
                  Trường Đại học Đại Nam — {ticket.facultyName}
                </p>
              </div>
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/60 bg-black/20 px-3.5 py-1.5 text-xs font-extrabold tracking-wide text-amber-100 backdrop-blur-sm">
              <Crown className="h-4 w-4 fill-amber-300 text-amber-200" aria-hidden="true" />
              <span>KHÁCH MỜI VIP · GHẾ {ticket.seatLabel}</span>
            </div>
          </div>

          {/* Guest Name & Title Hero */}
          <div className="relative mt-6 border-t border-white/20 pt-5">
            <p className="text-xs font-semibold text-amber-100/95">Kính gửi Quý Đại biểu / Khách mời danh dự</p>
            <h1 className="mt-1.5 text-2xl font-black tracking-tight text-white sm:text-3xl">
              {ticket.fullName}
            </h1>
            <p className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-semibold text-amber-50">
              <Building2 className="h-4 w-4 shrink-0 text-amber-200" aria-hidden="true" />
              <span>{ticket.titleOrOrganization}</span>
            </p>
          </div>
        </div>

        {/* Invitation Body: QR Pass + Event Details */}
        <div className="space-y-6 p-6 sm:p-9">
          {/* Status Strip */}
          <div
            className={cn(
              'flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs font-bold',
              statusMeta.className
            )}
          >
            <span className="inline-flex items-center gap-2">
              <StatusIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{statusMeta.label}</span>
            </span>
            {ticket.checkInTime && (
              <span className="font-mono text-[11px]">
                Điểm danh vào: {formatDateTime(ticket.checkInTime)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-12 md:items-center">
            {/* Left: Event Info & Reception Note */}
            <div className="space-y-4 md:col-span-7">
              <div>
                <p className="text-xs font-semibold text-[#7A7068] dark:text-[#A89E96]">
                  Chương trình / Sự kiện
                </p>
                <h2 className="mt-1 text-xl font-extrabold leading-snug text-[#181512] dark:text-[#FAF6F3]">
                  {ticket.eventTitle}
                </h2>
              </div>

              <div className="space-y-2.5 rounded-2xl border border-amber-200/80 bg-[#FFFBF2] p-4 text-sm dark:border-amber-500/25 dark:bg-amber-500/10">
                <div className="flex items-start gap-2.5 text-[#3F3832] dark:text-[#EFE9E3]">
                  <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold text-[#7A7068] dark:text-[#A89E96]">Thời gian</p>
                    <p className="font-bold">
                      {formatDateTime(ticket.startTime)} — {formatDateTime(ticket.endTime)}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 text-[#3F3832] dark:text-[#EFE9E3]">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#F36F21]" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold text-[#7A7068] dark:text-[#A89E96]">Địa điểm tổ chức</p>
                    <p className="font-bold">{ticket.locationName}</p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 text-[#3F3832] dark:text-[#EFE9E3]">
                  <Crown className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold text-[#7A7068] dark:text-[#A89E96]">
                      Vị trí ghế Đại biểu
                    </p>
                    <p className="font-extrabold text-[#B45309] dark:text-amber-300">
                      KHU ĐẠI BIỂU VIP · GHẾ {ticket.seatLabel}
                    </p>
                  </div>
                </div>
              </div>

              {ticket.receptionNote && (
                <div className="rounded-2xl border border-[#FAD4B8] bg-[#FFF5EE] px-4 py-3 text-xs leading-relaxed text-[#7C2D12] dark:border-[#F36F21]/30 dark:bg-[#F36F21]/12 dark:text-[#FFD0AD]">
                  <p className="font-extrabold text-[#C2410C] dark:text-[#FF944D]">
                    Hướng dẫn đón tiếp Lễ tân:
                  </p>
                  <p className="mt-0.5">{ticket.receptionNote}</p>
                </div>
              )}
            </div>

            {/* Right: Crisp White VIP QR Code Card */}
            <div className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-amber-300 bg-[#FFFDF8] p-5 text-center dark:border-amber-500/40 dark:bg-[#211D18] md:col-span-5">
              <div className="rounded-2xl border border-amber-200 bg-white p-3.5 shadow-sm">
                <QRCodeSVG value={ticket.ticketCode} size={188} level="M" includeMargin />
              </div>

              <div className="mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 font-mono text-xs font-extrabold tracking-wider text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
                <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{ticket.ticketCode}</span>
              </div>

              <p className="mt-2 text-[11px] leading-relaxed text-[#7A7068] dark:text-[#A89E96]">
                Quý Đại biểu vui lòng xuất trình mã QR này tại cổng đón tiếp VIP để Ban tổ chức tiếp đón nhanh chóng.
              </p>
            </div>
          </div>

          {/* Action Buttons (Hidden in print) */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#EFEAE4] pt-5 dark:border-[#2B2623] print:hidden">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => downloadEventIcs(calendarInfo)}
              >
                <CalendarPlus className="h-4 w-4 text-[#F36F21]" aria-hidden="true" />
                Lưu lịch (.ics)
              </Button>
              <a
                href={buildGoogleCalendarUrl(calendarInfo)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2DAD1] bg-white px-3.5 py-2 text-xs font-semibold text-[#3F3832] transition-colors hover:border-[#F36F21]/50 hover:bg-[#FAF7F4] dark:border-[#38322D] dark:bg-[#1B1917] dark:text-[#E4DDD7] dark:hover:bg-[#24201C]"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#F36F21]" aria-hidden="true" />
                Google Calendar
              </a>
            </div>

            <Button type="button" size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden="true" />
              In / Lưu Thiệp mời PDF
            </Button>
          </div>
        </div>
      </article>

      {/* Interactive DNU Campus Map (Hidden in print) */}
      <Card className="space-y-3 print:hidden">
        <div>
          <h3 className="text-sm font-bold text-[#181512] dark:text-[#FAF6F3]">
            Chỉ đường đến Trường Đại học Đại Nam — Số 1 Phố Xốm, Phú Lãm, Hà Đông, Hà Nội
          </h3>
          <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">
            {ticket.locationName}
          </p>
        </div>
        <EventLocationMap
          latitude={ticket.latitude}
          longitude={ticket.longitude}
          radiusMeters={ticket.checkInRadiusMeters || 150}
          locationName={ticket.locationName}
          editable={false}
          heightClass="h-64"
        />
      </Card>
    </div>
  );
}

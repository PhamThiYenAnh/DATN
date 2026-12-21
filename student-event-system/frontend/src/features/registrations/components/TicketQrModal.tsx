import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowRight, CalendarPlus, ExternalLink, ScanLine, X } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { buildGoogleCalendarUrl, downloadEventIcs } from '@/utils/calendarExport';
import { formatDateTime } from '@/utils/formatDate';

interface TicketQrModalProps {
  open: boolean;
  onClose: () => void;
  eventId?: string;
  eventTitle: string;
  ticketCode: string;
  eventStartTime?: string;
  eventEndTime?: string;
  eventLocation?: string;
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
}: TicketQrModalProps) {
  if (!open) return null;

  const calendarInfo = eventStartTime
    ? {
        id: ticketCode,
        title: eventTitle,
        location: eventLocation,
        startTime: eventStartTime,
        endTime: eventEndTime,
        description: `Mã vé điện tử UniEvent: ${ticketCode}`,
      }
    : null;

  const selfScanUrl = eventId ? `/student/checkin?eventId=${eventId}` : '/student/checkin';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#11100E]/70 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl dark:border dark:border-[#2B2623] dark:bg-[#1B1917]"
      >
        <div className="flex items-center justify-between">
          <Badge tone="success">Vé điện tử hợp lệ</Badge>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1 text-[#7A7068] hover:bg-[#F3EFEA] dark:text-[#9C9289] dark:hover:bg-[#272320]"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <h2 className="mt-3 text-base font-bold text-[#181512] dark:text-[#FAF6F3]">{eventTitle}</h2>
        {eventStartTime && (
          <p className="mt-1 text-xs text-[#7A7068] dark:text-[#9C9289]">
            {formatDateTime(eventStartTime)}
            {eventLocation ? ` · ${eventLocation}` : ''}
          </p>
        )}

        <div className="mx-auto my-4 inline-flex rounded-2xl border-2 border-[#EFEAE4] bg-white p-4 shadow-inner dark:border-[#2B2623]">
          <QRCodeSVG value={ticketCode} size={210} level="M" includeMargin />
        </div>

        <p className="font-mono text-sm font-bold tracking-wider text-brand-700 dark:text-brand-400">
          {ticketCode}
        </p>

        {/* Clear 2-mode check-in guide */}
        <div className="mt-3 space-y-2 rounded-2xl border border-[#FAD4B8] bg-[#FFF5EE] p-3 text-left text-xs dark:border-[#F36F21]/30 dark:bg-[#F36F21]/12">
          <p className="flex items-start gap-2 font-medium text-[#93360C] dark:text-[#FFD0AD]">
            <ScanLine className="mt-0.5 h-4 w-4 shrink-0 text-[#F36F21]" aria-hidden="true" />
            <span>
              <strong>Cách 1:</strong> Đưa mã QR này cho Người Soát Vé tại cổng vào.
            </span>
          </p>
          <Link
            to={selfScanUrl}
            onClick={onClose}
            className="inline-flex items-center gap-1 font-semibold text-[#E05A10] hover:underline dark:text-[#FF944D]"
          >
            <span>Hoặc chuyển sang tự quét mã QR trên màn chiếu hội trường</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </Link>
        </div>

        {calendarInfo && (
          <div className="mt-4 flex flex-wrap justify-center gap-2 border-t border-[#EFEAE4] pt-3 dark:border-[#2B2623]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => downloadEventIcs(calendarInfo)}
            >
              <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Tải lịch (.ics)
            </Button>
            <a
              href={buildGoogleCalendarUrl(calendarInfo)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2DAD1] bg-white px-3 py-1.5 text-xs font-medium text-[#3F3832] hover:bg-[#FAF7F4] dark:border-[#38322D] dark:bg-[#161412] dark:text-[#D5CCC4] dark:hover:bg-[#221F1C]"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Google Calendar
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

import { QRCodeSVG } from 'qrcode.react';
import { CalendarPlus, ExternalLink, X } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { buildGoogleCalendarUrl, downloadEventIcs } from '@/utils/calendarExport';
import { formatDateTime } from '@/utils/formatDate';

interface TicketQrModalProps {
  open: boolean;
  onClose: () => void;
  eventTitle: string;
  ticketCode: string;
  eventStartTime?: string;
  eventEndTime?: string;
  eventLocation?: string;
}

export function TicketQrModal({
  open,
  onClose,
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#11100E]/70 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl dark:bg-[#1B1917]"
      >
        <div className="flex items-center justify-between">
          <Badge tone="success">Vé điện tử hợp lệ</Badge>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#7A7068] hover:bg-[#F3EFEA] dark:text-[#9C9289] dark:hover:bg-[#272320]"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <h2 className="mt-3 text-base font-bold text-[#181512] dark:text-[#FAF6F3]">{eventTitle}</h2>
        {eventStartTime && (
          <p className="mt-1 text-xs text-[#7A7068] dark:text-[#9C9289]">
            {formatDateTime(eventStartTime)}
            {eventLocation ? ` · ${eventLocation}` : ''}
          </p>
        )}

        <div className="mx-auto my-5 inline-flex rounded-2xl border-2 border-[#EFEAE4] bg-white p-4 shadow-inner dark:border-[#2B2623]">
          <QRCodeSVG value={ticketCode} size={220} level="M" includeMargin />
        </div>

        <p className="font-mono text-sm font-bold tracking-wider text-brand-700">{ticketCode}</p>
        <p className="mt-1.5 text-xs text-[#7A7068] dark:text-[#9C9289]">
          Xuất trình mã QR này cho Ban tổ chức tại bàn điểm danh khi tham dự sự kiện.
        </p>

        {calendarInfo && (
          <div className="mt-4 flex flex-wrap justify-center gap-2 border-t border-[#EFEAE4] pt-3 dark:border-[#2B2623]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => downloadEventIcs(calendarInfo)}
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              Tải lịch (.ics)
            </Button>
            <a
              href={buildGoogleCalendarUrl(calendarInfo)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2DAD1] bg-white px-3 py-1.5 text-xs font-medium text-[#3F3832] hover:bg-[#FAF7F4] dark:border-[#38322D] dark:text-[#D5CCC4] dark:hover:bg-[#221F1C] dark:bg-[#161412]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Google Calendar
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

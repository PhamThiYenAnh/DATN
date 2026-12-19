import { QRCodeSVG } from 'qrcode.react';
import { X } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { formatDateTime } from '@/utils/formatDate';

interface TicketQrModalProps {
  open: boolean;
  onClose: () => void;
  eventTitle: string;
  ticketCode: string;
  eventStartTime?: string;
  eventLocation?: string;
}

export function TicketQrModal({
  open,
  onClose,
  eventTitle,
  ticketCode,
  eventStartTime,
  eventLocation,
}: TicketQrModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4">
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl">
        <div className="flex items-center justify-between">
          <Badge tone="success">Vé điện tử hợp lệ</Badge>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <h2 className="mt-3 text-base font-bold text-slate-900">{eventTitle}</h2>
        {eventStartTime && (
          <p className="mt-1 text-xs text-slate-500">
            {formatDateTime(eventStartTime)}
            {eventLocation ? ` · ${eventLocation}` : ''}
          </p>
        )}

        <div className="mx-auto my-5 inline-flex rounded-2xl border-2 border-slate-100 bg-white p-4 shadow-inner">
          <QRCodeSVG value={ticketCode} size={220} level="M" includeMargin />
        </div>

        <p className="font-mono text-sm font-bold tracking-wider text-brand-700">{ticketCode}</p>
        <p className="mt-1.5 text-xs text-slate-500">
          Xuất trình mã QR này cho Ban tổ chức tại bàn điểm danh khi tham dự sự kiện.
        </p>
      </div>
    </div>
  );
}

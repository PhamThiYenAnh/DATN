import { useEffect, useState } from 'react';
import { Award, QrCode, Star, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { registrationsApi } from '@/features/registrations/api';
import { RegistrationItem, RegistrationStatus } from '@/features/registrations/types';
import { TicketQrModal } from '@/features/registrations/components/TicketQrModal';
import { FeedbackModal } from '@/features/certificates/components/FeedbackModal';
import { certificatesApi } from '@/features/certificates/api';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';
import { cn } from '@/utils/cn';

type TabKey = 'upcoming' | 'waitlist' | 'history';

const statusTone: Record<RegistrationStatus, 'success' | 'warning' | 'neutral' | 'brand' | 'danger'> = {
  Confirmed: 'success',
  Waitlisted: 'warning',
  Cancelled: 'neutral',
  Attended: 'brand',
  NoShow: 'danger',
};

export function MyRegistrationsPage() {
  const [items, setItems] = useState<RegistrationItem[]>([]);
  const [activeTab, setActiveTab] = useState<TabKey>('upcoming');
  const [loading, setLoading] = useState(true);
  const [qrTicket, setQrTicket] = useState<RegistrationItem | null>(null);
  const [feedbackReg, setFeedbackReg] = useState<RegistrationItem | null>(null);

  async function load() {
    setLoading(true);
    try {
      setItems(await registrationsApi.getMyRegistrations());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được danh sách vé.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleCancel(eventId: string) {
    try {
      await registrationsApi.cancel(eventId);
      toast.success('Đã hủy đăng ký sự kiện.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể hủy đăng ký.');
    }
  }

  async function handleDownloadCert(certId: string, code: string) {
    try {
      await certificatesApi.downloadPdf(certId, `Certificate_${code}.pdf`);
      toast.success('Đang tải file PDF chứng nhận.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được chứng nhận.');
    }
  }

  const upcomingItems = items.filter((r) => r.status === 'Confirmed');
  const waitlistItems = items.filter((r) => r.status === 'Waitlisted');
  const historyItems = items.filter((r) =>
    r.status === 'Attended' || r.status === 'Cancelled' || r.status === 'NoShow'
  );

  const visibleItems =
    activeTab === 'upcoming'
      ? upcomingItems
      : activeTab === 'waitlist'
        ? waitlistItems
        : historyItems;

  if (loading) return <Spinner label="Đang tải vé đăng ký..." />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Vé sự kiện của tôi</h1>
        <p className="text-sm text-slate-500">
          Quản lý vé điện tử QR, vị trí hàng chờ và lịch sử tham dự sự kiện.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 pb-2">
        {(
          [
            { key: 'upcoming', label: `Sắp tới (${upcomingItems.length})` },
            { key: 'waitlist', label: `Hàng chờ (${waitlistItems.length})` },
            { key: 'history', label: `Lịch sử (${historyItems.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={cn(
              'rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
              activeTab === tab.key
                ? 'bg-brand-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {visibleItems.length === 0 ? (
        <Card className="text-center text-sm text-slate-500">
          Không có lượt đăng ký nào trong mục này.
        </Card>
      ) : (
        <div className="space-y-3">
          {visibleItems.map((reg) => (
            <Card key={reg.id} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={statusTone[reg.status]}>{reg.status}</Badge>
                  <Badge tone="brand">+{reg.drlPoints} ĐRL</Badge>
                  {reg.ticketCode && (
                    <span className="font-mono text-xs font-semibold text-slate-600">{reg.ticketCode}</span>
                  )}
                </div>
                <h2 className="font-semibold text-slate-900">{reg.eventTitle}</h2>
                <p className="text-xs text-slate-500">
                  {formatDateTime(reg.eventStartTime)} · {reg.eventLocation} · Vai trò: {reg.roleType}
                </p>
                {reg.checkInTime && (
                  <p className="text-xs text-emerald-700">
                    Check-in: {formatDateTime(reg.checkInTime)}
                    {reg.checkOutTime ? ` · Check-out: ${formatDateTime(reg.checkOutTime)}` : ''}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {reg.status === 'Confirmed' && reg.ticketCode && (
                  <Button size="sm" onClick={() => setQrTicket(reg)}>
                    <QrCode className="h-4 w-4" />
                    Mã QR vé
                  </Button>
                )}

                {(reg.status === 'Confirmed' || reg.status === 'Waitlisted') && (
                  <Button variant="outline" size="sm" onClick={() => handleCancel(reg.eventId)}>
                    <Trash2 className="h-3.5 w-3.5" />
                    Hủy
                  </Button>
                )}

                {reg.status === 'Attended' && !reg.hasFeedback && (
                  <Button size="sm" onClick={() => setFeedbackReg(reg)}>
                    <Star className="h-4 w-4" />
                    Đánh giá & Nhận chứng nhận
                  </Button>
                )}

                {reg.status === 'Attended' && reg.certificateId && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      handleDownloadCert(reg.certificateId!, reg.certificateVerificationCode || 'CERT')
                    }
                  >
                    <Award className="h-4 w-4" />
                    Tải PDF Chứng nhận
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {qrTicket && qrTicket.ticketCode && (
        <TicketQrModal
          open={Boolean(qrTicket)}
          onClose={() => setQrTicket(null)}
          eventTitle={qrTicket.eventTitle}
          ticketCode={qrTicket.ticketCode}
          eventStartTime={qrTicket.eventStartTime}
          eventLocation={qrTicket.eventLocation}
        />
      )}

      {feedbackReg && (
        <FeedbackModal
          open={Boolean(feedbackReg)}
          eventId={feedbackReg.eventId}
          eventTitle={feedbackReg.eventTitle}
          onClose={() => setFeedbackReg(null)}
          onSuccess={async () => {
            setFeedbackReg(null);
            await load();
          }}
        />
      )}
    </div>
  );
}

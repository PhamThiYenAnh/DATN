import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Award, CalendarDays, Crown, FileCheck2, List, QrCode, ScanLine, Star, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { CalendarDisplayEvent, EventCalendar } from '@/components/ui/EventCalendar';
import { SkeletonRow } from '@/components/ui/Skeleton';
import { registrationsApi } from '@/features/registrations/api';
import { RegistrationItem, RegistrationStatus } from '@/features/registrations/types';
import { TicketQrModal } from '@/features/registrations/components/TicketQrModal';
import { FeedbackModal } from '@/features/certificates/components/FeedbackModal';
import { certificatesApi } from '@/features/certificates/api';
import { SubmitAppealModal } from '@/features/appeals/components/SubmitAppealModal';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';
import { cn } from '@/utils/cn';

type TabKey = 'upcoming' | 'waitlist' | 'history';

const APPEAL_WINDOW_MS = 72 * 60 * 60 * 1000;

const statusTone: Record<RegistrationStatus, 'success' | 'warning' | 'neutral' | 'brand' | 'danger'> = {
  Confirmed: 'success',
  Waitlisted: 'warning',
  Cancelled: 'neutral',
  Attended: 'brand',
  NoShow: 'danger',
  Excused: 'brand',
};

const statusLabel: Record<RegistrationStatus, string> = {
  Confirmed: 'Đã xác nhận',
  Waitlisted: 'Danh sách chờ',
  Cancelled: 'Đã hủy',
  Attended: 'Đã tham dự',
  NoShow: 'Vắng mặt',
  Excused: 'Vắng có phép',
};

export function MyRegistrationsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<RegistrationItem[]>([]);
  const [activeTab, setActiveTab] = useState<TabKey>('upcoming');
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [loading, setLoading] = useState(true);
  const [qrTicket, setQrTicket] = useState<RegistrationItem | null>(null);
  const [feedbackReg, setFeedbackReg] = useState<RegistrationItem | null>(null);
  const [appealReg, setAppealReg] = useState<RegistrationItem | null>(null);
  const [cancelTarget, setCancelTarget] = useState<RegistrationItem | null>(null);
  const [cancelling, setCancelling] = useState(false);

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

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await registrationsApi.cancel(cancelTarget.eventId);
      toast.success('Đã hủy đăng ký sự kiện.');
      setCancelTarget(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể hủy đăng ký.');
    } finally {
      setCancelling(false);
    }
  }

  async function handleDownloadCert(certId: string, code: string) {
    try {
      await certificatesApi.downloadPdf(certId, `Certificate_${code}.pdf`);
      toast.success('Đang tải tệp PDF chứng nhận.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được chứng nhận.');
    }
  }

  const upcomingItems = items.filter((r) => r.status === 'Confirmed');
  const waitlistItems = items.filter((r) => r.status === 'Waitlisted');
  const historyItems = items.filter(
    (r) =>
      r.status === 'Attended' ||
      r.status === 'Cancelled' ||
      r.status === 'NoShow' ||
      r.status === 'Excused'
  );

  const visibleItems =
    activeTab === 'upcoming'
      ? upcomingItems
      : activeTab === 'waitlist'
        ? waitlistItems
        : historyItems;

  const myCalendarEvents = useMemo<CalendarDisplayEvent[]>(() => {
    return items
      .filter((r) => r.status !== 'Cancelled')
      .map((r) => ({
        id: r.id,
        eventId: r.eventId,
        title: r.eventTitle,
        startTime: r.eventStartTime,
        endTime: r.eventEndTime,
        locationName: r.eventLocation,
        badgeText: `${statusLabel[r.status]} · +${r.drlPoints} ĐRL`,
        tone: r.status === 'Confirmed' || r.status === 'Attended' ? 'registered' : 'default',
      }));
  }, [items]);

  if (loading) return <SkeletonRow variant="card" count={4} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#181512] dark:text-white">Vé sự kiện của tôi</h1>
          <p className="text-sm text-[#7A7068] dark:text-[#9C9289]">
            Quản lý vé điện tử QR xuất trình tại cổng hội trường, vị trí hàng chờ và lịch sử tham dự.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[#EFEAE4] bg-white p-1 shadow-sm dark:border-[#38322D] dark:bg-[#1B1917]">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
              viewMode === 'list'
                ? 'bg-brand-600 text-white'
                : 'text-[#5C534D] hover:bg-[#F3EFEA] dark:text-[#C7BEB6] dark:hover:bg-[#221F1C]'
            )}
          >
            <List className="h-3.5 w-3.5" />
            Danh sách
          </button>
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
              viewMode === 'calendar'
                ? 'bg-brand-600 text-white'
                : 'text-[#5C534D] hover:bg-[#F3EFEA] dark:text-[#C7BEB6] dark:hover:bg-[#221F1C]'
            )}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Thời khóa biểu
          </button>
        </div>
      </div>

      {viewMode === 'calendar' ? (
        <EventCalendar
          events={myCalendarEvents}
          onEventClick={(eventId) => navigate(`/events/${eventId}`)}
          initialView="month"
          showLegend={false}
        />
      ) : (
        <>
          <div className="flex gap-2 border-b border-[#EFEAE4] pb-2 dark:border-[#2B2623]">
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
                  'cursor-pointer rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
                  activeTab === tab.key
                    ? 'bg-brand-600 text-white'
                    : 'text-[#5C534D] hover:bg-[#F3EFEA] dark:text-[#C7BEB6] dark:hover:bg-[#221F1C]'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {visibleItems.length === 0 ? (
            <Card className="text-center text-sm text-[#7A7068] dark:text-[#9C9289]">
              Không có lượt đăng ký nào trong mục này.
            </Card>
          ) : (
            <div className="space-y-3">
              {visibleItems.map((reg) => {
                const noShowRefMs = new Date(reg.updatedAt || reg.eventEndTime).getTime();
                const canSubmitAppeal =
                  reg.status === 'NoShow' &&
                  !reg.appealId &&
                  Date.now() - noShowRefMs <= APPEAL_WINDOW_MS;

                return (
                  <Card
                    key={reg.id}
                    className={cn(
                      'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between',
                      reg.tier === 'Vip' &&
                        'border-amber-400/80 bg-gradient-to-r from-[#FFFDF7] to-white dark:border-amber-500/50 dark:from-amber-500/10 dark:to-[#1B1917]'
                    )}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={statusTone[reg.status]}>{statusLabel[reg.status]}</Badge>
                        {reg.tier === 'Vip' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-500 to-[#F36F21] px-2.5 py-0.5 text-xs font-extrabold text-white shadow-sm">
                            <Crown className="h-3 w-3 fill-amber-200" aria-hidden="true" />
                            ★ VÉ ƯU TIÊN HẠNG VIP{reg.seatLabel ? ` · ${reg.seatLabel}` : ''}
                          </span>
                        ) : (
                          <Badge tone="neutral">Vé Sinh viên Phổ thông</Badge>
                        )}
                        <Badge tone="brand">+{reg.drlPoints} ĐRL</Badge>
                        {reg.ticketCode && (
                          <span className="font-mono text-xs font-semibold text-[#5C534D] dark:text-[#C7BEB6]">
                            {reg.ticketCode}
                          </span>
                        )}
                        {reg.appealStatus === 'Pending' && (
                          <Badge tone="warning">Đang chờ xét duyệt xin vắng</Badge>
                        )}
                        {reg.appealStatus === 'Approved' && (
                          <Badge tone="success">Đã duyệt hoàn điểm uy tín</Badge>
                        )}
                        {reg.appealStatus === 'Rejected' && (
                          <Badge tone="danger">Đơn xin vắng bị từ chối</Badge>
                        )}
                      </div>
                      <h2 className="font-semibold text-[#181512] dark:text-white">{reg.eventTitle}</h2>
                      <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">
                        {formatDateTime(reg.eventStartTime)} · {reg.eventLocation}
                      </p>
                      {reg.checkInTime && (
                        <p className="text-xs text-emerald-700 dark:text-emerald-400">
                          Điểm danh vào: {formatDateTime(reg.checkInTime)}
                          {reg.checkOutTime ? ` · Điểm danh ra: ${formatDateTime(reg.checkOutTime)}` : ''}
                        </p>
                      )}
                      {reg.appealStatus === 'Rejected' && reg.appealReviewNote && (
                        <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">
                          Phản hồi từ Chủ nhiệm / CTSV: {reg.appealReviewNote}
                        </p>
                      )}
                      {reg.appealStatus === 'Approved' && reg.appealReviewNote && (
                        <p className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-700">
                          Ghi chú duyệt: {reg.appealReviewNote}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {reg.status === 'Confirmed' && reg.ticketCode && (
                        <>
                          <Button
                            size="sm"
                            title="Mở mã QR vé cá nhân để đưa cho Người Soát Vé tại cổng vào"
                            onClick={() => setQrTicket(reg)}
                          >
                            <QrCode className="h-4 w-4" aria-hidden="true" />
                            Xem vé QR tại cổng
                          </Button>
                          <Link to={`/student/checkin?eventId=${reg.eventId}`}>
                            <Button
                              variant="outline"
                              size="sm"
                              title="Mở camera quét mã QR động 30 giây chiếu trên màn hình hội trường"
                            >
                              <ScanLine className="h-4 w-4 text-[#F36F21]" aria-hidden="true" />
                              Quét QR màn chiếu
                            </Button>
                          </Link>
                        </>
                      )}

                      {(reg.status === 'Confirmed' || reg.status === 'Waitlisted') && (
                        <button
                          type="button"
                          onClick={() => setCancelTarget(reg)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1.5 text-xs font-medium text-[#7A7068] transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:text-[#9C9289] dark:hover:border-rose-500/30 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Hủy vé
                        </button>
                      )}

                      {canSubmitAppeal && (
                        <Button variant="outline" size="sm" onClick={() => setAppealReg(reg)}>
                          <FileCheck2 className="h-4 w-4 text-amber-600" />
                          Gửi minh chứng xin vắng
                        </Button>
                      )}

                      {reg.status === 'NoShow' && !reg.appealId && !canSubmitAppeal && (
                        <span className="text-xs text-[#8A8078] dark:text-[#8E847C]">
                          Quá hạn 72h gửi minh chứng
                        </span>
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
                            handleDownloadCert(
                              reg.certificateId!,
                              reg.certificateVerificationCode || 'CERT'
                            )
                          }
                        >
                          <Award className="h-4 w-4" />
                          Tải PDF Chứng nhận
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {qrTicket && qrTicket.ticketCode && (
        <TicketQrModal
          open={Boolean(qrTicket)}
          onClose={() => setQrTicket(null)}
          eventId={qrTicket.eventId}
          eventTitle={qrTicket.eventTitle}
          ticketCode={qrTicket.ticketCode}
          eventStartTime={qrTicket.eventStartTime}
          eventEndTime={qrTicket.eventEndTime}
          eventLocation={qrTicket.eventLocation}
          tier={qrTicket.tier}
          seatLabel={qrTicket.seatLabel}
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

      {appealReg && (
        <SubmitAppealModal
          open={Boolean(appealReg)}
          registrationId={appealReg.id}
          eventTitle={appealReg.eventTitle}
          onClose={() => setAppealReg(null)}
          onSuccess={async () => {
            setAppealReg(null);
            await load();
          }}
        />
      )}

      <ConfirmModal
        open={Boolean(cancelTarget)}
        title="Xác nhận hủy đăng ký vé"
        description={
          cancelTarget ? (
            <>
              Bạn có chắc chắn muốn hủy đăng ký sự kiện <strong>{cancelTarget.eventTitle}</strong>? Thao tác này sẽ nhường suất trống cho sinh viên tiếp theo trong hàng chờ.
            </>
          ) : null
        }
        confirmLabel="Xác nhận hủy vé"
        confirmVariant="danger"
        loading={cancelling}
        onConfirm={handleConfirmCancel}
        onClose={() => setCancelTarget(null)}
      />
    </div>
  );
}

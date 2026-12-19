import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Calendar, MapPin, QrCode, ShieldAlert, Trash2, Users } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { eventsApi } from '@/features/events/api';
import { EventDetail } from '@/features/events/types';
import { registrationsApi } from '@/features/registrations/api';
import { RegistrationRoleType } from '@/features/registrations/types';
import { TicketQrModal } from '@/features/registrations/components/TicketQrModal';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const [event, setEvent] = useState<EventDetail | null>(null);
  const [roleType, setRoleType] = useState<RegistrationRoleType>('Participant');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [ticketModalOpen, setTicketModalOpen] = useState(false);

  async function loadDetail() {
    if (!id) return;
    try {
      setEvent(await eventsApi.getById(id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được chi tiết sự kiện.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDetail();
  }, [id]);

  async function handleRegister() {
    if (!event) return;
    if (!user) {
      navigate('/login');
      return;
    }

    setSubmitting(true);
    try {
      const reg = await registrationsApi.register(event.id, roleType);
      if (reg.status === 'Confirmed') {
        toast.success(`Đăng ký thành công! Mã vé của bạn: ${reg.ticketCode}`);
      } else {
        toast.info('Sự kiện đã đủ chỗ. Bạn đã được thêm vào danh sách chờ (Waitlist).');
      }
      await loadDetail();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Đăng ký thất bại.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancel() {
    if (!event) return;
    setSubmitting(true);
    try {
      await registrationsApi.cancel(event.id);
      toast.success('Đã hủy đăng ký sự kiện.');
      await loadDetail();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Hủy đăng ký thất bại.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <Spinner />;
  if (!event) return <Card className="text-sm text-rose-600">Không tìm thấy sự kiện.</Card>;

  const isFull = event.availableSlots <= 0;
  const fillPercent = Math.min(100, Math.round((event.registeredCount / Math.max(1, event.maxCapacity)) * 100));
  const myStatus = event.currentUserRegistrationStatus;
  const isRegisteredActive = myStatus === 'Confirmed' || myStatus === 'Waitlisted';

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden p-0">
        {event.posterUrl && (
          <div className="aspect-[21/9] w-full bg-slate-200">
            <img src={event.posterUrl} alt={event.title} className="h-full w-full object-cover" />
          </div>
        )}

        <div className="space-y-5 p-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand">+{event.drlPoints} điểm RL</Badge>
            <Badge tone="neutral">{event.drlCategoryName}</Badge>
            <Badge tone="neutral">{event.organizationName}</Badge>
            {event.requireCheckOut && <Badge tone="warning">Yêu cầu Check-out</Badge>}
            {myStatus && <Badge tone={myStatus === 'Confirmed' || myStatus === 'Attended' ? 'success' : 'warning'}>Trạng thái của bạn: {myStatus}</Badge>}
          </div>

          <h1 className="text-2xl font-bold text-slate-900">{event.title}</h1>
          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-600">{event.description}</p>

          <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
            <div className="flex items-center gap-2 text-slate-700">
              <Calendar className="h-4 w-4 text-brand-600" />
              <span>
                {formatDateTime(event.startTime)} — {formatDateTime(event.endTime)}
              </span>
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <MapPin className="h-4 w-4 text-brand-600" />
              <span>
                {event.locationName} (bán kính GPS: {event.checkInRadiusMeters}m)
              </span>
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <Users className="h-4 w-4 text-brand-600" />
              <span>
                Đã đăng ký: <strong>{event.registeredCount}/{event.maxCapacity}</strong>{' '}
                ({isFull ? 'Đã đầy' : `Còn ${event.availableSlots} chỗ`})
              </span>
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <ShieldAlert className="h-4 w-4 text-brand-600" />
              <span>Hạn đăng ký: {formatDateTime(event.registrationDeadline)}</span>
            </div>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${isFull ? 'bg-amber-500' : 'bg-brand-600'}`}
              style={{ width: `${fillPercent}%` }}
            />
          </div>

          {/* Smart Student Registration Controls */}
          {(!user || user.role === 'Student') && event.status === 'Approved' && (
            <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
              {!myStatus && (
                <div className="flex items-center gap-3 text-sm">
                  <span className="font-medium text-slate-700">Vai trò:</span>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="radio"
                      name="roleType"
                      checked={roleType === 'Participant'}
                      onChange={() => setRoleType('Participant')}
                    />
                    Người tham dự
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="radio"
                      name="roleType"
                      checked={roleType === 'Volunteer'}
                      onChange={() => setRoleType('Volunteer')}
                    />
                    Tình nguyện viên (CTV)
                  </label>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {!myStatus && (
                  <Button onClick={handleRegister} disabled={submitting} size="lg">
                    {submitting
                      ? 'Đang xử lý...'
                      : isFull
                        ? 'Vào danh sách chờ (Waitlist)'
                        : 'Đăng ký ngay'}
                  </Button>
                )}

                {myStatus === 'Confirmed' && event.currentUserTicketCode && (
                  <Button onClick={() => setTicketModalOpen(true)} size="lg">
                    <QrCode className="h-4 w-4" />
                    Xem vé QR
                  </Button>
                )}

                {isRegisteredActive && (
                  <Button variant="danger" onClick={handleCancel} disabled={submitting} size="lg">
                    <Trash2 className="h-4 w-4" />
                    Hủy đăng ký
                  </Button>
                )}

                <Button variant="outline" size="lg" onClick={() => navigate('/events')}>
                  Quay lại
                </Button>
              </div>
            </div>
          )}
        </div>
      </Card>

      {event.currentUserTicketCode && (
        <TicketQrModal
          open={ticketModalOpen}
          onClose={() => setTicketModalOpen(false)}
          eventTitle={event.title}
          ticketCode={event.currentUserTicketCode}
          eventStartTime={event.startTime}
          eventLocation={event.locationName}
        />
      )}
    </div>
  );
}

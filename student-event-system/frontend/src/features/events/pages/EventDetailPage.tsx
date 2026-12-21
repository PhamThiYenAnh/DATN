import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Building2,
  Calendar,
  CalendarPlus,
  Crosshair,
  ExternalLink,
  MapPin,
  QrCode,
  ScanLine,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { EventCover } from '@/components/ui/EventCover';
import { EventLocationMap, StudentMapPosition } from '@/components/ui/EventLocationMap';
import { Skeleton } from '@/components/ui/Skeleton';
import { eventsApi } from '@/features/events/api';
import { EventDetail } from '@/features/events/types';
import { registrationsApi } from '@/features/registrations/api';
import { TicketQrModal } from '@/features/registrations/components/TicketQrModal';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import { buildGoogleCalendarUrl, downloadEventIcs } from '@/utils/calendarExport';
import { formatDateTime } from '@/utils/formatDate';

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);

  const [event, setEvent] = useState<EventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [ticketModalOpen, setTicketModalOpen] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [realStudentPos, setRealStudentPos] = useState<StudentMapPosition | null>(null);
  const [locatingStudent, setLocatingStudent] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    try {
      setEvent(await eventsApi.getById(id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được chi tiết sự kiện.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  function handleLocateMeOnMap() {
    if (!navigator.geolocation) {
      toast.error('Trình duyệt không hỗ trợ định vị GPS.');
      return;
    }
    setLocatingStudent(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setRealStudentPos({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
          label: 'Vị trí GPS của bạn',
        });
        toast.success('Đã xác định vị trí của bạn trên bản đồ.');
        setLocatingStudent(false);
      },
      () => {
        toast.error('Không thể lấy tọa độ GPS. Vui lòng cấp quyền định vị cho trình duyệt.');
        setLocatingStudent(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handleRegister() {
    if (!event) return;
    if (!user) {
      navigate('/login', { state: { from: location } });
      return;
    }

    setSubmitting(true);
    try {
      const reg = await registrationsApi.register(event.id);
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

  async function handleConfirmCancel() {
    if (!event) return;
    setSubmitting(true);
    try {
      await registrationsApi.cancel(event.id);
      toast.success('Đã hủy đăng ký sự kiện.');
      setCancelConfirmOpen(false);
      await loadDetail();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Hủy đăng ký thất bại.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <Card className="overflow-hidden p-0">
        <Skeleton className="aspect-[21/9] w-full rounded-none" />
        <div className="space-y-4 p-6">
          <div className="flex gap-2">
            <Skeleton className="h-6 w-24 rounded-full" />
            <Skeleton className="h-6 w-32 rounded-full" />
            <Skeleton className="h-6 w-40 rounded-full" />
          </div>
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      </Card>
    );
  }

  if (!event) {
    return <Card className="text-sm text-rose-600 dark:text-rose-400">Không tìm thấy sự kiện.</Card>;
  }

  const isFull = event.availableSlots <= 0;
  const fillPercent = Math.min(100, Math.round((event.registeredCount / Math.max(1, event.maxCapacity)) * 100));
  const myStatus = event.currentUserRegistrationStatus;
  const isRegisteredActive = myStatus === 'Confirmed' || myStatus === 'Waitlisted';
  const hasGpsCoords = event.latitude != null && event.longitude != null;
  const isStaff = user?.role === 'Admin' || user?.role === 'EventManager';

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden p-0">
        <div className="aspect-[21/9] max-h-80 w-full bg-[#EFEAE4] dark:bg-[#211E1B]">
          <EventCover
            posterUrl={event.posterUrl}
            title={event.title}
            drlCategoryName={event.drlCategoryName}
            facultyName={event.facultyName}
            size="hero"
            priority
          />
        </div>

        <div className="space-y-5 p-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand">+{event.drlPoints} điểm RL</Badge>
            <Badge tone="neutral">{event.drlCategoryName}</Badge>
            <Link
              to={`/faculties/${event.facultyId}`}
              className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700 hover:bg-brand-100 dark:bg-brand-500/20 dark:text-brand-300 dark:hover:bg-brand-500/30"
            >
              <Building2 className="h-3 w-3" />
              {event.facultyName}
            </Link>
            {event.requireCheckOut && <Badge tone="warning">Yêu cầu Check-out</Badge>}
            {myStatus && (
              <Badge tone={myStatus === 'Confirmed' || myStatus === 'Attended' ? 'success' : 'warning'}>
                Trạng thái của bạn: {myStatus === 'Excused' ? 'Vắng có phép' : myStatus}
              </Badge>
            )}
          </div>

          <h1 className="text-2xl font-bold text-[#181512] dark:text-white">{event.title}</h1>
          <p className="whitespace-pre-line text-sm leading-relaxed text-[#5C534D] dark:text-[#C7BEB6]">
            {event.description}
          </p>

          <div className="grid grid-cols-1 gap-3 rounded-xl bg-[#F7F4F0] p-4 text-sm dark:bg-[#211E1B] sm:grid-cols-2">
            <div className="flex items-center gap-2 text-[#3F3832] dark:text-[#E4DDD7]">
              <Calendar className="h-4 w-4 shrink-0 text-brand-600 dark:text-brand-400" />
              <span>
                {formatDateTime(event.startTime)} — {formatDateTime(event.endTime)}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[#3F3832] dark:text-[#E4DDD7]">
              <MapPin className="h-4 w-4 shrink-0 text-brand-600 dark:text-brand-400" />
              <span>
                {event.locationName} (bán kính GPS: {event.checkInRadiusMeters}m)
              </span>
            </div>
            <div className="flex items-center gap-2 text-[#3F3832] dark:text-[#E4DDD7]">
              <Users className="h-4 w-4 shrink-0 text-brand-600 dark:text-brand-400" />
              <span>
                Đã đăng ký: <strong>{event.registeredCount}/{event.maxCapacity}</strong>{' '}
                ({isFull ? 'Đã đầy' : `Còn ${event.availableSlots} chỗ`})
              </span>
            </div>
            <div className="flex items-center gap-2 text-[#3F3832] dark:text-[#E4DDD7]">
              <UserCheck className="h-4 w-4 shrink-0 text-brand-600 dark:text-brand-400" />
              <span>
                Chủ nhiệm Sự kiện: <strong>{event.managerName}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2 text-[#3F3832] dark:text-[#E4DDD7] sm:col-span-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-brand-600 dark:text-brand-400" />
              <span>Hạn đăng ký: {formatDateTime(event.registrationDeadline)}</span>
            </div>
          </div>

          {/* Assigned Ticket Scanners Info for Admin & EventManager */}
          {isStaff && event.assignedScanners && event.assignedScanners.length > 0 && (
            <div className="rounded-xl border border-[#EFEAE4] bg-[#FAF7F4] p-3.5 dark:border-[#2B2623] dark:bg-[#211E1B]/70">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#3F3832] dark:text-[#E4DDD7]">
                <ScanLine className="h-3.5 w-3.5 text-[#F36F21]" />
                Tổ Người Soát Vé được phân công ({event.assignedScanners.length}):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {event.assignedScanners.map((sc) => (
                  <Badge key={sc.userId} tone="neutral">
                    {sc.fullName} {sc.staffCode ? `(${sc.staffCode})` : ''}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F3EFEA] dark:bg-[#211E1B]">
            <div
              className={`h-full rounded-full transition-all ${isFull ? 'bg-amber-500' : 'bg-brand-600 dark:bg-brand-500'}`}
              style={{ width: `${fillPercent}%` }}
            />
          </div>

          {/* Interactive GPS Location & Valid Check-In Radius Map */}
          {hasGpsCoords && (
            <div className="space-y-3 rounded-2xl border border-[#EFEAE4] bg-[#FAF7F4] p-4 dark:border-[#2B2623] dark:bg-[#211E1B]/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#181512] dark:text-white">
                    Bản đồ Vị trí & Vòng tròn Bán kính Điểm danh GPS
                  </h2>
                  <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">
                    Sinh viên cần có mặt bên trong vùng tròn màu cam để quét mã QR động hợp lệ.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={locatingStudent}
                  onClick={handleLocateMeOnMap}
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  {locatingStudent
                    ? 'Đang định vị...'
                    : realStudentPos
                      ? 'Cập nhật vị trí của tôi'
                      : 'Đối chiếu vị trí của tôi'}
                </Button>
              </div>

              <EventLocationMap
                latitude={event.latitude}
                longitude={event.longitude}
                radiusMeters={event.checkInRadiusMeters}
                locationName={event.locationName}
                editable={false}
                studentPosition={realStudentPos}
                heightClass="h-72"
              />
            </div>
          )}

          {/* Add to Calendar */}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                downloadEventIcs({
                  id: event.id,
                  title: event.title,
                  description: event.description,
                  location: event.locationName,
                  startTime: event.startTime,
                  endTime: event.endTime,
                })
              }
            >
              <CalendarPlus className="h-4 w-4 text-brand-600 dark:text-brand-400" />
              Thêm vào Lịch (.ics)
            </Button>
            <a
              href={buildGoogleCalendarUrl({
                id: event.id,
                title: event.title,
                description: event.description,
                location: event.locationName,
                startTime: event.startTime,
                endTime: event.endTime,
              })}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2DAD1] bg-white px-3 py-1.5 text-xs font-semibold text-[#3F3832] hover:bg-[#FAF7F4] dark:border-[#38322D] dark:bg-[#211E1B] dark:text-[#E4DDD7] dark:hover:bg-[#2A2622]"
            >
              <ExternalLink className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
              Google Calendar
            </a>
          </div>

          {/* Unified Student Registration Controls */}
          {(!user || user.role === 'Student') && event.status === 'Approved' && (
            <div className="space-y-3 border-t border-[#EFEAE4] pt-4 dark:border-[#2B2623]">
              <div className="flex flex-wrap gap-2">
                {!myStatus && (
                  <Button onClick={() => void handleRegister()} disabled={submitting} size="lg">
                    {submitting
                      ? 'Đang xử lý...'
                      : isFull
                        ? 'Vào danh sách chờ (Waitlist)'
                        : `Đăng ký tham gia (+${event.drlPoints} ĐRL)`}
                  </Button>
                )}

                {myStatus === 'Confirmed' && event.currentUserTicketCode && (
                  <Button onClick={() => setTicketModalOpen(true)} size="lg">
                    <QrCode className="h-4 w-4" />
                    Xem vé QR
                  </Button>
                )}

                {isRegisteredActive && (
                  <Button
                    variant="danger"
                    onClick={() => setCancelConfirmOpen(true)}
                    disabled={submitting}
                    size="lg"
                  >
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

          {user && user.role !== 'Student' && (
            <div className="flex flex-wrap gap-2 border-t border-[#EFEAE4] pt-4 dark:border-[#2B2623]">
              {user.role === 'TicketScanner' && (
                <Link to={`/scanner?eventId=${event.id}`}>
                  <Button size="lg">
                    <ScanLine className="h-4 w-4" />
                    Mở Trạm Soát Vé cho sự kiện này
                  </Button>
                </Link>
              )}
              <Button variant="outline" size="lg" onClick={() => navigate('/events')}>
                Quay lại Cổng sự kiện
              </Button>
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
          eventEndTime={event.endTime}
          eventLocation={event.locationName}
        />
      )}

      <ConfirmModal
        open={cancelConfirmOpen}
        title="Xác nhận hủy đăng ký vé"
        description={
          <>
            Bạn có chắc chắn muốn hủy lượt đăng ký sự kiện <strong>{event.title}</strong>? Suất trống sẽ được tự động nhường cho sinh viên tiếp theo trong danh sách chờ.
          </>
        }
        confirmLabel="Xác nhận hủy vé"
        confirmVariant="danger"
        loading={submitting}
        onConfirm={handleConfirmCancel}
        onClose={() => setCancelConfirmOpen(false)}
      />
    </div>
  );
}

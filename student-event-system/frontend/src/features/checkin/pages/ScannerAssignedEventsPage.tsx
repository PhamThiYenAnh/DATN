import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Calendar,
  MapPin,
  ScanLine,
  UserCheck,
  Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EventCover } from '@/components/ui/EventCover';
import { SkeletonCardGrid } from '@/components/ui/Skeleton';
import { eventsApi } from '@/features/events/api';
import { EventSummary } from '@/features/events/types';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';
import { getEventStatusLabel } from '@/utils/labels';

export function ScannerAssignedEventsPage() {
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    eventsApi
      .getScannerAssignedEvents()
      .then(setEvents)
      .catch((err) =>
        toast.error(err instanceof Error ? err.message : 'Không tải được lịch trực soát vé.')
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#181512] dark:text-[#FAF6F3]">
          Sự kiện được Phân công Soát vé
        </h1>
        <p className="mt-0.5 text-sm text-[#6B615A] dark:text-[#A89E96]">
          Danh sách các sự kiện bạn được Phòng CTSV hoặc Chủ nhiệm Sự kiện giao nhiệm vụ kiểm tra vé tại cổng.
        </p>
      </div>

      {loading ? (
        <SkeletonCardGrid count={3} />
      ) : events.length === 0 ? (
        <Card className="py-12 text-center text-sm text-[#7A7068] dark:text-[#9C9289]">
          <ScanLine className="mx-auto mb-2.5 h-8 w-8 text-[#B5AAA0]" />
          Bạn hiện chưa được phân công trực soát vé cho sự kiện nào.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {events.map((ev) => (
            <Card key={ev.id} className="flex h-full flex-col overflow-hidden p-0">
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#F3EFEA] dark:bg-[#272320]">
                <EventCover
                  posterUrl={ev.posterUrl}
                  title={ev.title}
                  drlCategoryName={ev.drlCategoryName}
                  facultyName={ev.facultyName}
                />
                <div className="absolute left-3 top-3 flex gap-1.5">
                  <Badge tone={ev.status === 'Approved' ? 'success' : 'brand'}>
                    {getEventStatusLabel(ev.status)}
                  </Badge>
                  {ev.requireCheckOut && <Badge tone="warning">Điểm danh 2 lượt</Badge>}
                </div>
              </div>

              <div className="flex flex-1 flex-col p-4">
                <p className="flex items-center gap-1 text-[11px] font-semibold text-[#D8530A] dark:text-[#FF944D]">
                  <Building2 className="h-3 w-3 shrink-0" />
                  <span className="truncate">{ev.facultyName}</span>
                </p>

                <h2 className="mt-1 line-clamp-2 text-[15px] font-bold text-[#181512] dark:text-[#FAF6F3]">
                  {ev.title}
                </h2>

                <div className="mt-2.5 space-y-1.5 text-xs text-[#6B615A] dark:text-[#A89E96]">
                  <p className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-[#8A8078]" />
                    <span className="tabular-nums">{formatDateTime(ev.startTime)}</span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#8A8078]" />
                    <span className="truncate">{ev.locationName}</span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#8A8078]" />
                    <span className="truncate">Chủ nhiệm: {ev.managerName}</span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 shrink-0 text-[#8A8078]" />
                    <span className="tabular-nums">
                      {ev.registeredCount}/{ev.maxCapacity} sinh viên đăng ký
                    </span>
                  </p>
                </div>

                <div className="mt-auto pt-4">
                  <Link to={`/scanner?eventId=${ev.id}`} className="block">
                    <Button className="w-full" size="sm">
                      <ScanLine className="h-4 w-4" />
                      Mở Trạm Soát Vé
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

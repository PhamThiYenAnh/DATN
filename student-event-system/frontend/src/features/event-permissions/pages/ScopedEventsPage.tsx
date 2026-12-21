import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  Crown,
  QrCode,
  ScanLine,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SkeletonRow } from '@/components/ui/Skeleton';
import { eventPermissionsApi } from '@/features/event-permissions/api';
import {
  EVENT_PERMISSION_META,
  hasEventPermission,
  ScopedEventSummaryItem,
} from '@/features/event-permissions/types';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';
import { getEventStatusLabel } from '@/utils/labels';

export function ScopedEventsPage() {
  const [items, setItems] = useState<ScopedEventSummaryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    eventPermissionsApi
      .getMyScopedEvents()
      .then(setItems)
      .catch((err) => {
        toast.error(err instanceof Error ? err.message : 'Không tải được danh sách sự kiện được phân quyền.');
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <SkeletonRow variant="card" count={3} />;
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-[#181512] dark:text-white">
          <ShieldCheck className="h-6 w-6 text-[#F36F21]" aria-hidden="true" />
          Sự kiện được phân quyền
        </h1>
        <p className="mt-0.5 text-sm text-[#7A7068] dark:text-[#9C9289]">
          Danh sách các sự kiện mà Ban tổ chức đã giao nhiệm vụ riêng cho bạn. Các thao tác được mở đúng theo phạm vi quyền của từng sự kiện.
        </p>
      </div>

      {items.length === 0 ? (
        <Card className="py-10 text-center text-sm text-[#7A7068] dark:text-[#9C9289]">
          <CalendarDays className="mx-auto mb-2 h-8 w-8 text-[#8A8078]" aria-hidden="true" />
          Bạn hiện chưa được phân quyền điều hành hoặc hỗ trợ riêng trên sự kiện nào.
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map(({ event: ev, staffRoleLabel, myEffectivePermissions }) => {
            const canManageCenter =
              hasEventPermission(myEffectivePermissions, 'ManageRegistrationsAndAppeals') ||
              hasEventPermission(myEffectivePermissions, 'ManageVip') ||
              hasEventPermission(myEffectivePermissions, 'ManagePermissions');
            const canLiveQr = hasEventPermission(myEffectivePermissions, 'ProjectLiveQr');
            const canScan = hasEventPermission(myEffectivePermissions, 'OperateScanner');

            return (
              <Card
                key={ev.id}
                className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="brand">{staffRoleLabel || 'Nhân sự sự kiện'}</Badge>
                    <Badge tone={ev.status === 'Approved' ? 'success' : 'neutral'}>
                      {getEventStatusLabel(ev.status)}
                    </Badge>
                    {(ev.vipCapacity ?? 0) > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
                        <Crown className="h-3 w-3" aria-hidden="true" />
                        VIP: {ev.vipOccupiedCount ?? 0}/{ev.vipCapacity} ghế
                      </span>
                    )}
                  </div>

                  <h2 className="text-base font-bold text-[#181512] dark:text-white">{ev.title}</h2>

                  <p className="text-xs text-[#5C534D] dark:text-[#9C9289]">
                    {formatDateTime(ev.startTime)} · {ev.locationName} · {ev.facultyName}
                  </p>

                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {myEffectivePermissions.map((flag) => {
                      const meta = EVENT_PERMISSION_META.find((m) => m.key === flag);
                      return (
                        <span
                          key={flag}
                          className="rounded-md bg-[#F3EFEA] px-2 py-0.5 text-[11px] font-semibold text-[#3F3832] dark:bg-[#272320] dark:text-[#D5CCC4]"
                        >
                          {meta?.shortLabel ?? flag}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {canManageCenter && (
                    <Link to={`/scoped-events/${ev.id}/manage`}>
                      <Button size="sm">
                        <Users className="h-4 w-4" aria-hidden="true" />
                        Trung tâm Điều hành
                      </Button>
                    </Link>
                  )}
                  {canScan && (
                    <Link to={`/scoped-events/scan-ticket?eventId=${ev.id}`}>
                      <Button variant="outline" size="sm">
                        <ScanLine className="h-4 w-4 text-[#F36F21]" aria-hidden="true" />
                        Trạm Soát Vé
                      </Button>
                    </Link>
                  )}
                  {canLiveQr && (
                    <Link to={`/scoped-events/${ev.id}/live-qr`}>
                      <Button variant="outline" size="sm">
                        <QrCode className="h-4 w-4" aria-hidden="true" />
                        Chiếu QR 30s
                      </Button>
                    </Link>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

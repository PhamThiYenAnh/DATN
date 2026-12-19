import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { QrCode, Search, Users } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { registrationsApi } from '@/features/registrations/api';
import { EventRegistrationsSummary, RegistrationStatus } from '@/features/registrations/types';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';

const statusTone: Record<RegistrationStatus, 'success' | 'warning' | 'neutral' | 'brand' | 'danger'> = {
  Confirmed: 'success',
  Waitlisted: 'warning',
  Cancelled: 'neutral',
  Attended: 'brand',
  NoShow: 'danger',
};

export function EventRegistrationsPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const [summary, setSummary] = useState<EventRegistrationsSummary | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!eventId) return;
    setLoading(true);
    registrationsApi
      .getEventRegistrations(eventId, search || undefined)
      .then(setSummary)
      .catch((err) => toast.error(err instanceof Error ? err.message : 'Không tải được danh sách.'))
      .finally(() => setLoading(false));
  }, [eventId, search]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Danh sách người tham gia {summary ? `— ${summary.eventTitle}` : ''}
          </h1>
          <p className="text-sm text-slate-500">
            Theo dõi suất Confirmed, Waitlisted, trạng thái điểm danh và tra cứu nhanh theo MSSV.
          </p>
        </div>
        {eventId && (
          <Link to={`/admin/events/${eventId}/live-qr`}>
            <Button size="sm">
              <QrCode className="h-4 w-4" />
              Màn hình Chiếu QR động
            </Button>
          </Link>
        )}
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Card className="p-3.5">
            <p className="text-xs text-slate-500">Sức chứa</p>
            <p className="mt-1 text-xl font-bold text-slate-900">{summary.maxCapacity}</p>
          </Card>
          <Card className="p-3.5">
            <p className="text-xs text-slate-500">Confirmed</p>
            <p className="mt-1 text-xl font-bold text-emerald-600">{summary.confirmedCount}</p>
          </Card>
          <Card className="p-3.5">
            <p className="text-xs text-slate-500">Waitlisted</p>
            <p className="mt-1 text-xl font-bold text-amber-600">{summary.waitlistedCount}</p>
          </Card>
          <Card className="p-3.5">
            <p className="text-xs text-slate-500">Attended</p>
            <p className="mt-1 text-xl font-bold text-brand-600">{summary.attendedCount}</p>
          </Card>
          <Card className="p-3.5">
            <p className="text-xs text-slate-500">No-Show</p>
            <p className="mt-1 text-xl font-bold text-rose-600">{summary.noShowCount}</p>
          </Card>
        </div>
      )}

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm theo MSSV, Họ tên hoặc Mã vé..."
          className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none"
        />
      </div>

      {loading ? (
        <Spinner />
      ) : !summary || summary.participants.length === 0 ? (
        <Card className="text-center text-sm text-slate-500">
          <Users className="mx-auto mb-2 h-6 w-6 text-slate-400" />
          Chưa có sinh viên đăng ký phù hợp.
        </Card>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">MSSV</th>
                <th className="px-4 py-3">Họ tên / Khoa</th>
                <th className="px-4 py-3">Vai trò</th>
                <th className="px-4 py-3">Mã vé</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3">Check-in / Check-out</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {summary.participants.map((p) => (
                <tr key={p.registrationId} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                    {p.studentCode || '—'}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{p.fullName}</p>
                    <p className="text-xs text-slate-500">{p.facultyName || p.email}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{p.roleType}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{p.ticketCode || '—'}</td>
                  <td className="px-4 py-3">
                    <Badge tone={statusTone[p.status]}>{p.status}</Badge>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {p.checkInTime ? formatDateTime(p.checkInTime) : 'Chưa check-in'}
                    {p.checkOutTime ? ` → ${formatDateTime(p.checkOutTime)}` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

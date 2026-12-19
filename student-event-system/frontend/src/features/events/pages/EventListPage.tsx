import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Filter, MapPin, Search, Users } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { eventsApi } from '@/features/events/api';
import { DrlCategoryItem, EventSummary, OrganizationItem } from '@/features/events/types';
import { formatDateTime } from '@/utils/formatDate';

export function EventListPage() {
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [categories, setCategories] = useState<DrlCategoryItem[]>([]);
  const [organizations, setOrganizations] = useState<OrganizationItem[]>([]);

  const [search, setSearch] = useState('');
  const [drlCategoryId, setDrlCategoryId] = useState('');
  const [organizationId, setOrganizationId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([eventsApi.listDrlCategories(), eventsApi.listOrganizations()])
      .then(([cats, orgs]) => {
        setCategories(cats);
        setOrganizations(orgs);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    eventsApi
      .list({
        search: search || undefined,
        status: 'Approved',
        drlCategoryId: drlCategoryId || undefined,
        organizationId: organizationId || undefined,
        fromDate: fromDate ? new Date(fromDate).toISOString() : undefined,
        toDate: toDate ? new Date(`${toDate}T23:59:59`).toISOString() : undefined,
        page,
        pageSize: 9,
      })
      .then((res) => {
        if (active) {
          setEvents(res.items);
          setTotalPages(Math.max(1, res.totalPages));
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Không tải được sự kiện.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [search, drlCategoryId, organizationId, fromDate, toDate, page]);

  function resetFilters() {
    setSearch('');
    setDrlCategoryId('');
    setOrganizationId('');
    setFromDate('');
    setToDate('');
    setPage(1);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Khám phá Sự kiện Sinh viên</h1>
        <p className="mt-1 text-sm text-slate-500">
          Tìm kiếm hội thảo, chương trình CLB và tích lũy điểm rèn luyện (ĐRL).
        </p>
      </div>

      {/* Filter Bar */}
      <Card className="space-y-3 p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm theo tên sự kiện, địa điểm, CLB..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>

          <select
            value={drlCategoryId}
            onChange={(e) => {
              setDrlCategoryId(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
          >
            <option value="">Tất cả tiêu chí ĐRL</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>

          <select
            value={organizationId}
            onChange={(e) => {
              setOrganizationId(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
          >
            <option value="">Tất cả CLB / Đơn vị</option>
            {organizations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              title="Từ ngày"
              className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs focus:border-brand-500 focus:outline-none"
            />
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              title="Đến ngày"
              className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs focus:border-brand-500 focus:outline-none"
            />
          </div>
        </div>

        {(search || drlCategoryId || organizationId || fromDate || toDate) && (
          <div className="flex items-center justify-between pt-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Filter className="h-3.5 w-3.5" /> Đang áp dụng bộ lọc
            </span>
            <button type="button" onClick={resetFilters} className="font-medium text-brand-600 hover:underline">
              Xóa bộ lọc
            </button>
          </div>
        )}
      </Card>

      {loading && <Spinner label="Đang tải danh sách sự kiện..." />}

      {!loading && error && (
        <Card className="border-amber-200 bg-amber-50 text-sm text-amber-800">{error}</Card>
      )}

      {!loading && !error && events.length === 0 && (
        <Card className="text-center text-sm text-slate-500">
          Không tìm thấy sự kiện nào phù hợp với tiêu chí lọc.
        </Card>
      )}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {events.map((ev) => {
          const fillPercent = Math.min(100, Math.round((ev.registeredCount / Math.max(1, ev.maxCapacity)) * 100));
          const isFull = ev.availableSlots <= 0;

          return (
            <Link key={ev.id} to={`/events/${ev.id}`} className="group block">
              <Card className="flex h-full flex-col overflow-hidden p-0 transition-shadow group-hover:shadow-md">
                <div className="relative aspect-[16/9] w-full bg-slate-200">
                  {ev.posterUrl ? (
                    <img
                      src={ev.posterUrl}
                      alt={ev.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center bg-gradient-to-br from-brand-50 to-slate-200 text-xs font-medium text-slate-500">
                      UniEvent
                    </div>
                  )}
                  <div className="absolute left-3 top-3 flex gap-1.5">
                    <Badge tone="brand">+{ev.drlPoints} ĐRL</Badge>
                    {isFull && <Badge tone="warning">Hàng chờ</Badge>}
                  </div>
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <p className="truncate text-xs font-medium text-brand-600">{ev.organizationName}</p>
                  <h2 className="mt-1 line-clamp-2 text-base font-semibold text-slate-900 group-hover:text-brand-600">
                    {ev.title}
                  </h2>

                  <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                    <p className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      {formatDateTime(ev.startTime)}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{ev.locationName}</span>
                    </p>
                  </div>

                  {/* Capacity progress bar */}
                  <div className="mt-auto pt-4">
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1 text-slate-600">
                        <Users className="h-3.5 w-3.5 text-slate-400" />
                        {ev.registeredCount}/{ev.maxCapacity} chỗ
                      </span>
                      <span className={isFull ? 'font-semibold text-amber-700' : 'font-medium text-emerald-700'}>
                        {isFull ? 'Đã đầy' : `Còn ${ev.availableSlots} chỗ`}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${isFull ? 'bg-amber-500' : 'bg-brand-600'}`}
                        style={{ width: `${fillPercent}%` }}
                      />
                    </div>
                  </div>
                </div>
              </Card>
            </Link>
          );
        })}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Trang trước
          </Button>
          <span className="text-xs font-medium text-slate-600">
            Trang {page} / {totalPages}
          </span>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            Trang sau
          </Button>
        </div>
      )}
    </div>
  );
}

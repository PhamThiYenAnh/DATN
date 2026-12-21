import { useMemo, useState } from 'react';
import { AlertTriangle, Calendar as CalendarIcon, ChevronLeft, ChevronRight, Clock, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { cn } from '@/utils/cn';

export interface CalendarDisplayEvent {
  id: string;
  eventId: string;
  title: string;
  startTime: string;
  endTime: string;
  locationName?: string;
  facultyName?: string;
  badgeText?: string;
  tone?: 'default' | 'registered' | 'conflict';
  conflictReason?: string;
}

interface EventCalendarProps {
  events: CalendarDisplayEvent[];
  onEventClick: (eventId: string) => void;
  initialView?: 'month' | 'week';
  showLegend?: boolean;
}

const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getMondayOfWeek(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = copy.getDay(); // 0=Sun, 1=Mon...
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function formatTimeShort(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

export function EventCalendar({
  events,
  onEventClick,
  initialView = 'month',
  showLegend = true,
}: EventCalendarProps) {
  const [viewMode, setViewMode] = useState<'month' | 'week'>(initialView);
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());

  const todayKey = toLocalDateKey(new Date());

  const eventsByDateKey = useMemo(() => {
    const map = new Map<string, CalendarDisplayEvent[]>();
    const sorted = [...events].sort(
      (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
    );
    for (const ev of sorted) {
      const key = toLocalDateKey(new Date(ev.startTime));
      const existing = map.get(key) ?? [];
      existing.push(ev);
      map.set(key, existing);
    }
    return map;
  }, [events]);

  const monthCells = useMemo(() => {
    const firstOfMonth = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), 1);
    const startGrid = getMondayOfWeek(firstOfMonth);
    const cells: Date[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(startGrid);
      d.setDate(startGrid.getDate() + i);
      cells.push(d);
    }
    return cells;
  }, [cursorDate]);

  const weekCells = useMemo(() => {
    const monday = getMondayOfWeek(cursorDate);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return d;
    });
  }, [cursorDate]);

  function handlePrev() {
    const next = new Date(cursorDate);
    if (viewMode === 'month') {
      next.setMonth(next.getMonth() - 1);
    } else {
      next.setDate(next.getDate() - 7);
    }
    setCursorDate(next);
  }

  function handleNext() {
    const next = new Date(cursorDate);
    if (viewMode === 'month') {
      next.setMonth(next.getMonth() + 1);
    } else {
      next.setDate(next.getDate() + 7);
    }
    setCursorDate(next);
  }

  function handleToday() {
    setCursorDate(new Date());
  }

  const headerLabel =
    viewMode === 'month'
      ? `Tháng ${cursorDate.getMonth() + 1} / ${cursorDate.getFullYear()}`
      : `Tuần ${weekCells[0].toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })} – ${weekCells[6].toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}`;

  const pillClass = (tone?: CalendarDisplayEvent['tone']) => {
    if (tone === 'registered') {
      return 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-700/70 dark:bg-emerald-950/60 dark:text-emerald-200 dark:hover:bg-emerald-900/60';
    }
    if (tone === 'conflict') {
      return 'border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-200 dark:hover:bg-amber-900/60';
    }
    return 'border-brand-200 bg-brand-50/80 text-brand-900 hover:bg-brand-100 dark:border-brand-700/70 dark:bg-brand-950/60 dark:text-brand-200 dark:hover:bg-brand-900/60';
  };

  return (
    <Card className="space-y-4 p-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handlePrev} aria-label="Kỳ trước">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={handleToday}>
            Hôm nay
          </Button>
          <Button variant="outline" size="sm" onClick={handleNext} aria-label="Kỳ sau">
            <ChevronRight className="h-4 w-4" />
          </Button>
          <h2 className="ml-1 flex items-center gap-1.5 text-sm font-bold text-[#181512] dark:text-white sm:text-base">
            <CalendarIcon className="h-4 w-4 text-brand-600 dark:text-brand-400" />
            {headerLabel}
          </h2>
        </div>

        <div className="inline-flex rounded-lg border border-[#EFEAE4] bg-[#F7F4F0] p-0.5 text-xs dark:border-[#38322D] dark:bg-[#211E1B]">
          <button
            type="button"
            onClick={() => setViewMode('month')}
            className={cn(
              'rounded-md px-3 py-1.5 font-medium transition-colors',
              viewMode === 'month'
                ? 'bg-white text-brand-700 shadow-sm dark:bg-[#1B1917] dark:text-brand-300'
                : 'text-[#5C534D] dark:text-[#C7BEB6]'
            )}
          >
            Tháng
          </button>
          <button
            type="button"
            onClick={() => setViewMode('week')}
            className={cn(
              'rounded-md px-3 py-1.5 font-medium transition-colors',
              viewMode === 'week'
                ? 'bg-white text-brand-700 shadow-sm dark:bg-[#1B1917] dark:text-brand-300'
                : 'text-[#5C534D] dark:text-[#C7BEB6]'
            )}
          >
            Tuần
          </button>
        </div>
      </div>

      {showLegend && (
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#5C534D] dark:text-[#C7BEB6]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-brand-500" /> Sự kiện mở đăng ký
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Sự kiện bạn đã đăng ký
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Trùng khung giờ với lịch đã xác nhận
          </span>
        </div>
      )}

      {/* MONTH GRID */}
      {viewMode === 'month' && (
        <div className="overflow-x-auto">
          <div className="min-w-[640px]">
            <div className="grid grid-cols-7 gap-1 pb-1 text-center text-xs font-semibold text-[#7A7068] dark:text-[#9C9289]">
              {WEEKDAY_LABELS.map((day) => (
                <div key={day} className="py-1">
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {monthCells.map((cellDate) => {
                const key = toLocalDateKey(cellDate);
                const isCurrentMonth = cellDate.getMonth() === cursorDate.getMonth();
                const isToday = key === todayKey;
                const dayEvents = eventsByDateKey.get(key) ?? [];

                return (
                  <div
                    key={key}
                    className={cn(
                      'min-h-[100px] rounded-xl border p-1.5 transition-colors',
                      isCurrentMonth
                        ? 'border-[#EFEAE4] bg-white dark:border-[#2B2623] dark:bg-[#1B1917]/90'
                        : 'border-[#EFEAE4] bg-[#FAF7F4] dark:border-[#26221F] dark:bg-[#161412]/70',
                      isToday && 'ring-2 ring-brand-500'
                    )}
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <span
                        className={cn(
                          'inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold',
                          isToday
                            ? 'bg-brand-600 text-white'
                            : isCurrentMonth
                              ? 'text-[#2E2924] dark:text-[#E4DDD7]'
                              : 'text-[#8A8078] dark:text-[#6B615A]'
                        )}
                      >
                        {cellDate.getDate()}
                      </span>
                      {dayEvents.length > 0 && (
                        <span className="text-[10px] font-medium text-[#8A8078] dark:text-[#8E847C]">
                          {dayEvents.length} sk
                        </span>
                      )}
                    </div>

                    <div className="space-y-1">
                      {dayEvents.slice(0, 3).map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => onEventClick(ev.eventId)}
                          title={
                            ev.conflictReason
                              ? `${ev.title} (${ev.conflictReason})`
                              : `${ev.title} (${formatTimeShort(ev.startTime)} - ${formatTimeShort(ev.endTime)})`
                          }
                          className={cn(
                            'block w-full truncate rounded-md border px-1.5 py-1 text-left text-[11px] font-medium transition-colors',
                            pillClass(ev.tone)
                          )}
                        >
                          <span className="font-semibold">{formatTimeShort(ev.startTime)}</span>{' '}
                          {ev.tone === 'conflict' && (
                            <AlertTriangle className="mr-0.5 inline h-3 w-3 text-amber-600" />
                          )}
                          {ev.title}
                        </button>
                      ))}
                      {dayEvents.length > 3 && (
                        <p className="px-1 text-[10px] font-semibold text-[#7A7068] dark:text-[#9C9289]">
                          +{dayEvents.length - 3} sự kiện khác
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* WEEK VIEW */}
      {viewMode === 'week' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-7">
          {weekCells.map((cellDate, idx) => {
            const key = toLocalDateKey(cellDate);
            const isToday = key === todayKey;
            const dayEvents = eventsByDateKey.get(key) ?? [];

            return (
              <div
                key={key}
                className={cn(
                  'rounded-xl border border-[#EFEAE4] bg-white p-2.5 dark:border-[#2B2623] dark:bg-[#1B1917]',
                  isToday && 'ring-2 ring-brand-500'
                )}
              >
                <div className="mb-2 flex items-center justify-between border-b border-[#EFEAE4] pb-1.5 dark:border-[#2B2623]">
                  <span className="text-xs font-bold text-[#3F3832] dark:text-[#E4DDD7]">{WEEKDAY_LABELS[idx]}</span>
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-xs font-semibold',
                      isToday
                        ? 'bg-brand-600 text-white'
                        : 'bg-[#F3EFEA] text-[#3F3832] dark:bg-[#211E1B] dark:text-[#C7BEB6]'
                    )}
                  >
                    {cellDate.getDate()}/{cellDate.getMonth() + 1}
                  </span>
                </div>

                {dayEvents.length === 0 ? (
                  <p className="py-4 text-center text-[11px] text-[#8A8078] dark:text-[#8E847C]">Trống</p>
                ) : (
                  <div className="space-y-2">
                    {dayEvents.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => onEventClick(ev.eventId)}
                        className={cn(
                          'block w-full space-y-1 rounded-lg border p-2 text-left text-xs transition-colors',
                          pillClass(ev.tone)
                        )}
                      >
                        <p className="line-clamp-2 font-semibold leading-snug">{ev.title}</p>
                        <p className="flex items-center gap-1 text-[11px] opacity-80">
                          <Clock className="h-3 w-3 shrink-0" />
                          {formatTimeShort(ev.startTime)} – {formatTimeShort(ev.endTime)}
                        </p>
                        {ev.locationName && (
                          <p className="flex items-center gap-1 truncate text-[11px] opacity-80">
                            <MapPin className="h-3 w-3 shrink-0" />
                            {ev.locationName}
                          </p>
                        )}
                        {ev.badgeText && (
                          <span className="inline-block rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold">
                            {ev.badgeText}
                          </span>
                        )}
                        {ev.conflictReason && (
                          <p className="flex items-center gap-1 text-[10px] font-semibold text-amber-800">
                            <AlertTriangle className="h-3 w-3 shrink-0" />
                            {ev.conflictReason}
                          </p>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, MapPin, Sparkles } from 'lucide-react';
import { EventCover } from '@/components/ui/EventCover';
import { eventsApi } from '@/features/events/api';
import { EventRecommendationsResponse } from '@/features/events/types';
import { useAuthStore } from '@/store/authStore';
import { formatDateTime } from '@/utils/formatDate';

interface RecommendedEventsSectionProps {
  limit?: number;
}

export function RecommendedEventsSection({ limit = 2 }: RecommendedEventsSectionProps) {
  const user = useAuthStore((s) => s.user);
  const [data, setData] = useState<EventRecommendationsResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (user?.role !== 'Student') {
      setData(null);
      return;
    }

    let active = true;
    setLoading(true);
    eventsApi
      .getRecommendations(limit)
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {
        if (active) setData(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.role, limit]);

  if (user?.role !== 'Student' || loading || !data || data.recommendations.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="recommended-events-heading" className="space-y-3.5">
      <div className="flex items-center gap-2">
        <Sparkles className="h-5 w-5 text-amber-500 dark:text-amber-400" aria-hidden="true" />
        <h2
          id="recommended-events-heading"
          className="text-lg font-bold tracking-tight text-[#181512] dark:text-[#FAF6F3]"
        >
          Gợi ý dành cho bạn
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {data.recommendations.slice(0, limit).map((rec) => {
          const ev = rec.event;
          const displayDrl = rec.effectiveDrlGain > 0 ? rec.effectiveDrlGain : ev.drlPoints;

          return (
            <div
              key={ev.id}
              className="group flex flex-col gap-3.5 rounded-2xl border border-[#EFEAE4] bg-white p-3.5 shadow-card transition-all hover:border-[#E2D6CA] hover:shadow-md dark:border-[#2B2623] dark:bg-[#1B1917] dark:hover:border-[#3A322C] dark:hover:bg-[#221F1C] sm:flex-row sm:items-stretch"
            >
              <Link
                to={`/events/${ev.id}`}
                className="relative h-36 w-full shrink-0 overflow-hidden rounded-xl bg-[#F3EFEA] dark:bg-[#272320] sm:h-auto sm:w-44"
              >
                <EventCover
                  posterUrl={ev.posterUrl}
                  title={ev.title}
                  drlCategoryName={ev.drlCategoryName}
                  facultyName={ev.facultyName}
                  className="transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </Link>

              <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                <div className="space-y-1.5">
                  <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/18 dark:text-emerald-300">
                    +{displayDrl} ĐRL
                  </span>

                  <Link to={`/events/${ev.id}`} className="block">
                    <h3 className="line-clamp-1 text-[15px] font-bold text-[#181512] transition-colors group-hover:text-[#E05A10] dark:text-[#FAF6F3] dark:group-hover:text-[#FF944D]">
                      {ev.title}
                    </h3>
                  </Link>

                  <div className="space-y-1 text-xs text-[#6B615A] dark:text-[#A89E96]">
                    <p className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-[#8A8078] dark:text-[#8E847C]" aria-hidden="true" />
                      <span className="tabular-nums">{formatDateTime(ev.startTime)}</span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#8A8078] dark:text-[#8E847C]" aria-hidden="true" />
                      <span className="truncate">{ev.locationName}</span>
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex justify-end">
                  <Link
                    to={`/events/${ev.id}`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#F36F21] transition-colors hover:text-[#E05A10] dark:text-[#FF944D] dark:hover:text-[#FFB07A]"
                  >
                    <span>Đăng ký</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

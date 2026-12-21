import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bell,
  BellOff,
  Calendar,
  Mail,
  MapPin,
  Star,
  Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EventCover } from '@/components/ui/EventCover';
import { Spinner } from '@/components/ui/Spinner';
import { EventSummary } from '@/features/events/types';
import { facultiesApi } from '@/features/faculties/api';
import { FacultyProfile } from '@/features/faculties/types';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/formatDate';

export function FacultyProfilePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);

  const [profile, setProfile] = useState<FacultyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [togglingFollow, setTogglingFollow] = useState(false);
  const [activeTab, setActiveTab] = useState<'upcoming' | 'completed'>('upcoming');

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    facultiesApi
      .getProfile(id)
      .then((data) => {
        if (active) setProfile(data);
      })
      .catch((err) => {
        if (active) toast.error(err instanceof Error ? err.message : 'Không tải được hồ sơ Khoa / Đơn vị.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  async function handleToggleFollow() {
    if (!profile) return;
    if (!user) {
      navigate('/login', { state: { from: location } });
      return;
    }
    if (user.role !== 'Student') {
      toast.info('Tính năng theo dõi Khoa / Đơn vị dành cho tài khoản Sinh viên.');
      return;
    }

    setTogglingFollow(true);
    try {
      const res = profile.isFollowedByMe
        ? await facultiesApi.unfollow(profile.id)
        : await facultiesApi.follow(profile.id);

      setProfile((prev) =>
        prev
          ? {
              ...prev,
              isFollowedByMe: res.isFollowed,
              followerCount: res.followerCount,
            }
          : prev
      );
      toast.success(
        res.isFollowed
          ? `Đã theo dõi ${profile.name}. Bạn sẽ nhận thông báo khi có sự kiện mới!`
          : `Đã hủy theo dõi ${profile.name}.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái theo dõi.');
    } finally {
      setTogglingFollow(false);
    }
  }

  if (loading) return <Spinner label="Đang tải hồ sơ Khoa / Đơn vị..." />;
  if (!profile) {
    return (
      <Card className="space-y-3 text-center">
        <p className="text-sm font-semibold text-rose-600">Không tìm thấy Khoa / Đơn vị này.</p>
        <Link to="/events">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Quay lại Cổng sự kiện
          </Button>
        </Link>
      </Card>
    );
  }

  const eventsList: EventSummary[] =
    activeTab === 'upcoming' ? profile.upcomingEvents : profile.completedEvents;

  return (
    <div className="space-y-6">
      <Link
        to="/events"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5C534D] hover:text-brand-700 dark:text-[#C7BEB6]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Quay lại danh sách sự kiện
      </Link>

      {/* Faculty Header Card */}
      <Card className="space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#F36F21] text-lg font-extrabold text-white shadow-sm">
              {profile.code.slice(0, 4)}
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold text-[#181512] dark:text-[#FAF6F3]">{profile.name}</h1>
                <Badge tone="brand">{profile.code}</Badge>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-[#7A7068] dark:text-[#9C9289]">
                <span>Trường Đại học Đại Nam (DNU)</span>
                {profile.contactEmail && (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5 text-brand-600" />
                    {profile.contactEmail}
                  </span>
                )}
              </div>
            </div>
          </div>

          {(!user || user.role === 'Student') && (
            <Button
              variant={profile.isFollowedByMe ? 'outline' : 'primary'}
              disabled={togglingFollow}
              onClick={() => void handleToggleFollow()}
            >
              {profile.isFollowedByMe ? (
                <>
                  <BellOff className="h-4 w-4" />
                  Đang theo dõi ({profile.followerCount})
                </>
              ) : (
                <>
                  <Bell className="h-4 w-4" />
                  Theo dõi Khoa / Đơn vị ({profile.followerCount})
                </>
              )}
            </Button>
          )}
        </div>

        {profile.description && (
          <p className="whitespace-pre-line text-sm leading-relaxed text-[#5C534D] dark:text-[#C7BEB6]">
            {profile.description}
          </p>
        )}

        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-3 border-t border-[#EFEAE4] pt-4 dark:border-[#2B2623] sm:grid-cols-4">
          <div className="rounded-xl bg-[#F7F4F0] p-3.5 dark:bg-[#211E1B]">
            <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Sự kiện đã tổ chức</p>
            <p className="mt-1 text-2xl font-bold text-[#181512] dark:text-[#FAF6F3]">
              {profile.totalOrganizedEvents}
            </p>
          </div>
          <div className="rounded-xl bg-emerald-50 p-3.5 dark:bg-emerald-500/15">
            <p className="text-xs text-emerald-700 dark:text-emerald-300">Lượt SV tham dự</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-300">
              {profile.totalAttendedStudents}
            </p>
          </div>
          <div className="rounded-xl bg-amber-50 p-3.5 dark:bg-amber-500/15">
            <p className="text-xs text-amber-700 dark:text-amber-300">Đánh giá trung bình</p>
            <p className="mt-1 flex items-center gap-1 text-2xl font-bold text-amber-600 dark:text-amber-400">
              {profile.totalFeedbacks > 0 ? profile.averageRating.toFixed(1) : '—'}
              <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
            </p>
            <p className="text-[11px] text-amber-700/80 dark:text-amber-300/80">
              {profile.totalFeedbacks} lượt đánh giá
            </p>
          </div>
          <div className="rounded-xl bg-[#FDEEE3] p-3.5 dark:bg-[#F36F21]/18">
            <p className="text-xs text-[#E05A10] dark:text-[#FF944D]">Sinh viên theo dõi</p>
            <p className="mt-1 text-2xl font-bold text-[#E05A10] dark:text-[#FF944D]">
              {profile.followerCount}
            </p>
          </div>
        </div>
      </Card>

      {/* Events Tabs */}
      <div className="space-y-4">
        <div className="flex gap-2 border-b border-[#EFEAE4] pb-2 dark:border-[#2B2623]">
          <button
            type="button"
            onClick={() => setActiveTab('upcoming')}
            className={cn(
              'cursor-pointer rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
              activeTab === 'upcoming'
                ? 'bg-brand-600 text-white'
                : 'text-[#5C534D] hover:bg-[#F3EFEA] dark:text-[#C7BEB6] dark:hover:bg-[#272320]'
            )}
          >
            Sự kiện sắp tới ({profile.upcomingEvents.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('completed')}
            className={cn(
              'cursor-pointer rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
              activeTab === 'completed'
                ? 'bg-brand-600 text-white'
                : 'text-[#5C534D] hover:bg-[#F3EFEA] dark:text-[#C7BEB6] dark:hover:bg-[#272320]'
            )}
          >
            Sự kiện đã kết thúc ({profile.completedEvents.length})
          </button>
        </div>

        {eventsList.length === 0 ? (
          <Card className="py-8 text-center text-sm text-[#7A7068] dark:text-[#9C9289]">
            {activeTab === 'upcoming'
              ? 'Khoa / Đơn vị hiện chưa có sự kiện sắp diễn ra.'
              : 'Khoa / Đơn vị chưa có sự kiện nào đã hoàn thành.'}
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {eventsList.map((ev) => (
              <Link key={ev.id} to={`/events/${ev.id}`} className="group block">
                <Card className="flex h-full flex-col overflow-hidden p-0 transition-shadow group-hover:shadow-md">
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#EFEAE4] dark:bg-[#2B2623]">
                    <EventCover
                      posterUrl={ev.posterUrl}
                      title={ev.title}
                      drlCategoryName={ev.drlCategoryName}
                      facultyName={profile.name}
                      className="transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="absolute left-3 top-3 flex gap-1.5">
                      <span className="inline-flex items-center rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-bold text-[#181512] shadow-sm backdrop-blur-sm dark:bg-[#161412]/90 dark:text-[#FAF6F3]">
                        +{ev.drlPoints} ĐRL
                      </span>
                      {ev.status === 'Completed' && <Badge tone="neutral">Đã kết thúc</Badge>}
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <h3 className="line-clamp-2 text-base font-semibold text-[#181512] group-hover:text-brand-600 dark:text-[#FAF6F3]">
                      {ev.title}
                    </h3>
                    <div className="mt-3 space-y-1.5 text-xs text-[#5C534D] dark:text-[#C7BEB6]">
                      <p className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 shrink-0 text-[#8A8078] dark:text-[#8E847C]" />
                        {formatDateTime(ev.startTime)}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[#8A8078] dark:text-[#8E847C]" />
                        <span className="truncate">{ev.locationName}</span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 shrink-0 text-[#8A8078] dark:text-[#8E847C]" />
                        {ev.registeredCount}/{ev.maxCapacity} chỗ
                      </p>
                    </div>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Award, CalendarRange, ClipboardCheck, Lock, Star } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SkeletonRow } from '@/components/ui/Skeleton';
import { drlApi } from '@/features/drl/api';
import { DrlSummary } from '@/features/drl/types';
import { certificatesApi } from '@/features/certificates/api';
import { FeedbackModal } from '@/features/certificates/components/FeedbackModal';
import { RecommendedEventsSection } from '@/features/events/components/RecommendedEventsSection';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';

export function DrlSummaryPage() {
  const [summary, setSummary] = useState<DrlSummary | null>(null);
  const [selectedSemesterId, setSelectedSemesterId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [reviewTarget, setReviewTarget] = useState<{ eventId: string; eventTitle: string } | null>(
    null
  );

  async function loadSummary(semesterId?: string) {
    setLoading(true);
    try {
      const data = await drlApi.getMySummary(semesterId || undefined);
      setSummary(data);
      if (!semesterId && data.selectedSemester) {
        setSelectedSemesterId(data.selectedSemester.id);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được bảng điểm rèn luyện.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSummary(selectedSemesterId || undefined);
  }, [selectedSemesterId]);

  async function handleDownloadCert(certId: string, code: string) {
    try {
      await certificatesApi.downloadPdf(certId, `Certificate_${code}.pdf`);
      toast.success('Đã tải chứng nhận PDF.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được chứng nhận.');
    }
  }

  if (loading && !summary) return <SkeletonRow variant="card" count={4} />;
  if (!summary) return null;

  const semesters = summary.semesters ?? [];
  const activeSemester = summary.selectedSemester;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#181512] dark:text-white">Theo dõi Điểm rèn luyện (ĐRL)</h1>
          <p className="text-sm text-[#7A7068] dark:text-[#9C9289]">
            Tổng hợp điểm cộng đã cắt trần theo từng tiêu chí trong phạm vi học kỳ đang chọn.
          </p>
        </div>

        <Card className="flex items-center gap-3 border-brand-200 bg-brand-50 px-5 py-3 dark:border-brand-800/70 dark:bg-brand-950/60">
          <ClipboardCheck className="h-7 w-7 text-brand-700 dark:text-brand-400" />
          <div>
            <p className="text-xs font-medium text-brand-700 dark:text-brand-300">
              Tổng điểm học kỳ {activeSemester ? `(${activeSemester.code})` : ''}
            </p>
            <p className="text-2xl font-extrabold text-brand-900 dark:text-white">{summary.totalPoints} điểm</p>
          </div>
        </Card>
      </div>

      {/* Semester selector bar */}
      {semesters.length > 0 && (
        <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <CalendarRange className="h-4 w-4 text-brand-600 dark:text-brand-400" />
            <label htmlFor="drl-semester-select" className="font-semibold text-[#2E2924] dark:text-[#E4DDD7]">
              Chọn học kỳ:
            </label>
            <select
              id="drl-semester-select"
              value={selectedSemesterId}
              onChange={(e) => setSelectedSemesterId(e.target.value)}
              className="rounded-xl border border-[#E2DAD1] bg-white px-3 py-1.5 text-sm font-medium text-[#2E2924] focus:border-brand-500 focus:outline-none dark:border-[#38322D] dark:bg-[#211E1B] dark:text-[#FAF6F3]"
            >
              {semesters.map((sem) => (
                <option key={sem.id} value={sem.id}>
                  {sem.code} — {sem.name}
                  {sem.isCurrent ? ' (Hiện tại)' : ''}
                  {sem.isLocked ? ' [Đã chốt sổ]' : ''}
                </option>
              ))}
            </select>
          </div>

          {activeSemester && (
            <div className="flex flex-wrap items-center gap-2">
              {activeSemester.isCurrent && <Badge tone="success">Học kỳ hiện tại</Badge>}
              {activeSemester.isLocked ? (
                <Badge tone="warning">
                  <span className="inline-flex items-center gap-1">
                    <Lock className="h-3 w-3" /> Đã chốt sổ ĐRL
                  </span>
                </Badge>
              ) : (
                <Badge tone="neutral">Đang mở tích lũy</Badge>
              )}
            </div>
          )}
        </Card>
      )}

      {loading ? (
        <SkeletonRow variant="table" columns={5} count={4} />
      ) : (
        <>
          {/* Category progress bars */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {summary.categories.map((cat) => {
              const pct = Math.min(100, Math.round((cat.earnedPoints / Math.max(1, cat.maxPoints)) * 100));
              return (
                <Card key={cat.categoryId} className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <Badge tone="brand">{cat.categoryCode}</Badge>
                    <span className="text-sm font-bold text-[#181512] dark:text-white">
                      {cat.earnedPoints} / {cat.maxPoints} điểm
                    </span>
                  </div>
                  <h2 className="text-sm font-semibold text-[#181512] dark:text-[#FAF6F3]">{cat.categoryName}</h2>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F3EFEA] dark:bg-[#211E1B]">
                    <div
                      className="h-full rounded-full bg-brand-600 transition-all dark:bg-brand-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Smart DRL Gap Recommender */}
          <RecommendedEventsSection limit={4} />

          {/* Attended Events History Table */}
          <Card className="space-y-3 overflow-hidden p-0">
            <div className="border-b border-[#EFEAE4] px-5 py-4 dark:border-[#2B2623]">
              <h2 className="font-bold text-[#181512] dark:text-white">
                Lịch sử sự kiện được cộng điểm trong học kỳ ({summary.attendedEvents.length})
              </h2>
            </div>

            {summary.attendedEvents.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-[#7A7068] dark:text-[#9C9289]">
                Chưa có sự kiện nào hoàn thành điểm danh trong học kỳ này. Hãy tham gia và check-in để tích lũy điểm ĐRL!
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-[#EFEAE4] text-left text-sm dark:divide-[#2B2623]">
                  <thead className="bg-[#F7F4F0] text-xs uppercase text-[#7A7068] dark:bg-[#211E1B] dark:text-[#9C9289]">
                    <tr>
                      <th className="px-5 py-3">Sự kiện</th>
                      <th className="px-5 py-3">Tiêu chí</th>
                      <th className="px-5 py-3">Điểm</th>
                      <th className="px-5 py-3">Check-in / Check-out</th>
                      <th className="px-5 py-3 text-right">Khảo sát & Chứng nhận</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEAE4] dark:divide-[#2B2623]">
                    {summary.attendedEvents.map((ev) => (
                      <tr key={ev.eventId} className="hover:bg-[#FAF7F4] dark:hover:bg-[#221F1C]">
                        <td className="px-5 py-3">
                          <p className="font-semibold text-[#181512] dark:text-white">{ev.eventTitle}</p>
                          <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">
                            {ev.facultyName} · {formatDateTime(ev.startTime)}
                          </p>
                        </td>
                        <td className="px-5 py-3">
                          <Badge tone="neutral">{ev.categoryCode}</Badge>
                        </td>
                        <td className="px-5 py-3 font-bold text-emerald-700 dark:text-emerald-400">+{ev.drlPoints}</td>
                        <td className="px-5 py-3 text-xs text-[#5C534D] dark:text-[#C7BEB6]">
                          {ev.checkInTime ? formatDateTime(ev.checkInTime) : '—'}
                          {ev.checkOutTime ? ` → ${formatDateTime(ev.checkOutTime)}` : ''}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {!ev.hasFeedback ? (
                            <Button
                              size="sm"
                              onClick={() => setReviewTarget({ eventId: ev.eventId, eventTitle: ev.eventTitle })}
                            >
                              <Star className="h-3.5 w-3.5" />
                              Đánh giá
                            </Button>
                          ) : ev.certificateId ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                handleDownloadCert(ev.certificateId!, ev.certificateVerificationCode || 'CERT')
                              }
                            >
                              <Award className="h-3.5 w-3.5" />
                              Tải PDF
                            </Button>
                          ) : (
                            <Badge tone="success">Đã đánh giá</Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      {reviewTarget && (
        <FeedbackModal
          open={Boolean(reviewTarget)}
          eventId={reviewTarget.eventId}
          eventTitle={reviewTarget.eventTitle}
          onClose={() => setReviewTarget(null)}
          onSuccess={async () => {
            setReviewTarget(null);
            await loadSummary(selectedSemesterId || undefined);
          }}
        />
      )}
    </div>
  );
}

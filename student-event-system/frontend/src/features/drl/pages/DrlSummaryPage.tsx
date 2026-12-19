import { useEffect, useState } from 'react';
import { Award, ClipboardCheck, Star } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { drlApi } from '@/features/drl/api';
import { DrlSummary } from '@/features/drl/types';
import { certificatesApi } from '@/features/certificates/api';
import { FeedbackModal } from '@/features/certificates/components/FeedbackModal';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';

export function DrlSummaryPage() {
  const [summary, setSummary] = useState<DrlSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [reviewTarget, setReviewTarget] = useState<{ eventId: string; eventTitle: string } | null>(
    null
  );

  async function loadSummary() {
    setLoading(true);
    try {
      setSummary(await drlApi.getMySummary());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được bảng điểm rèn luyện.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSummary();
  }, []);

  async function handleDownloadCert(certId: string, code: string) {
    try {
      await certificatesApi.downloadPdf(certId, `Certificate_${code}.pdf`);
      toast.success('Đã tải chứng nhận PDF.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được chứng nhận.');
    }
  }

  if (loading) return <Spinner label="Đang tổng hợp điểm rèn luyện..." />;
  if (!summary) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Theo dõi Điểm rèn luyện (ĐRL)</h1>
          <p className="text-sm text-slate-500">
            Tổng hợp điểm cộng từ các sự kiện đã hoàn thành điểm danh (Attended).
          </p>
        </div>

        <Card className="flex items-center gap-3 border-brand-200 bg-brand-50 px-5 py-3">
          <ClipboardCheck className="h-7 w-7 text-brand-700" />
          <div>
            <p className="text-xs font-medium text-brand-700">Tổng điểm tích lũy</p>
            <p className="text-2xl font-extrabold text-brand-900">{summary.totalPoints} điểm</p>
          </div>
        </Card>
      </div>

      {/* Category progress bars */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {summary.categories.map((cat) => {
          const pct = Math.min(100, Math.round((cat.earnedPoints / Math.max(1, cat.maxPoints)) * 100));
          return (
            <Card key={cat.categoryId} className="space-y-2.5">
              <div className="flex items-center justify-between">
                <Badge tone="brand">{cat.categoryCode}</Badge>
                <span className="text-sm font-bold text-slate-900">
                  {cat.earnedPoints} / {cat.maxPoints} điểm
                </span>
              </div>
              <h2 className="text-sm font-semibold text-slate-900">{cat.categoryName}</h2>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-brand-600 transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </Card>
          );
        })}
      </div>

      {/* Attended Events History Table */}
      <Card className="space-y-3 p-0 overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="font-bold text-slate-900">
            Lịch sử sự kiện được cộng điểm ({summary.attendedEvents.length})
          </h2>
        </div>

        {summary.attendedEvents.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500">
            Chưa có sự kiện nào hoàn thành điểm danh. Hãy tham gia và check-in để tích lũy điểm ĐRL!
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Sự kiện</th>
                  <th className="px-5 py-3">Tiêu chí</th>
                  <th className="px-5 py-3">Điểm</th>
                  <th className="px-5 py-3">Check-in / Check-out</th>
                  <th className="px-5 py-3 text-right">Khảo sát & Chứng nhận</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.attendedEvents.map((ev) => (
                  <tr key={ev.eventId} className="hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-slate-900">{ev.eventTitle}</p>
                      <p className="text-xs text-slate-500">
                        {ev.organizationName} · {formatDateTime(ev.startTime)}
                      </p>
                    </td>
                    <td className="px-5 py-3">
                      <Badge tone="neutral">{ev.categoryCode}</Badge>
                    </td>
                    <td className="px-5 py-3 font-bold text-emerald-700">+{ev.drlPoints}</td>
                    <td className="px-5 py-3 text-xs text-slate-600">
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

      {reviewTarget && (
        <FeedbackModal
          open={Boolean(reviewTarget)}
          eventId={reviewTarget.eventId}
          eventTitle={reviewTarget.eventTitle}
          onClose={() => setReviewTarget(null)}
          onSuccess={async () => {
            setReviewTarget(null);
            await loadSummary();
          }}
        />
      )}
    </div>
  );
}

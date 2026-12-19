import { FormEvent, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { eventsApi } from '@/features/events/api';
import { EventSummary } from '@/features/events/types';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';

export function AdminApprovalsPage() {
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejectTarget, setRejectTarget] = useState<EventSummary | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [lastWarnings, setLastWarnings] = useState<string[]>([]);

  async function loadPending() {
    setLoading(true);
    try {
      setEvents(await eventsApi.getPending());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được sự kiện chờ duyệt.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPending();
  }, []);

  async function handleApprove(ev: EventSummary) {
    setProcessingId(ev.id);
    try {
      const res = await eventsApi.approve(ev.id);
      if (res.scheduleConflictWarnings.length > 0) {
        setLastWarnings(res.scheduleConflictWarnings);
        toast.warning('Đã duyệt sự kiện nhưng phát hiện cảnh báo trùng địa điểm & khung giờ!');
      } else {
        setLastWarnings([]);
        toast.success(`Đã phê duyệt sự kiện "${ev.title}".`);
      }
      await loadPending();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Phê duyệt thất bại.');
    } finally {
      setProcessingId(null);
    }
  }

  async function handleRejectSubmit(e: FormEvent) {
    e.preventDefault();
    if (!rejectTarget) return;
    setProcessingId(rejectTarget.id);
    try {
      await eventsApi.reject(rejectTarget.id, rejectReason);
      toast.info(`Đã từ chối sự kiện "${rejectTarget.title}".`);
      setRejectTarget(null);
      setRejectReason('');
      await loadPending();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Từ chối thất bại.');
    } finally {
      setProcessingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Phê duyệt Sự kiện (Pending)</h1>
        <p className="text-sm text-slate-500">
          Kiểm duyệt các đề xuất sự kiện từ CLB/Đơn vị tổ chức trước khi công khai cho sinh viên.
        </p>
      </div>

      {lastWarnings.length > 0 && (
        <Card className="border-amber-300 bg-amber-50 text-sm text-amber-900">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="space-y-1">
              <p className="font-semibold">Cảnh báo trùng lịch địa điểm:</p>
              {lastWarnings.map((w, idx) => (
                <p key={idx} className="text-xs">
                  {w}
                </p>
              ))}
            </div>
          </div>
        </Card>
      )}

      {loading ? (
        <Spinner />
      ) : events.length === 0 ? (
        <Card className="text-center text-sm text-slate-500">
          Hiện không có sự kiện nào đang chờ phê duyệt.
        </Card>
      ) : (
        <div className="space-y-3">
          {events.map((ev) => (
            <Card key={ev.id} className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="warning">Pending</Badge>
                  <Badge tone="brand">+{ev.drlPoints} ĐRL ({ev.drlCategoryName})</Badge>
                  <span className="text-xs font-medium text-slate-600">{ev.organizationName}</span>
                </div>
                <h2 className="text-base font-bold text-slate-900">{ev.title}</h2>
                <p className="text-xs text-slate-600">
                  {formatDateTime(ev.startTime)} — {formatDateTime(ev.endTime)} · {ev.locationName} · Sức chứa: {ev.maxCapacity}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  disabled={processingId === ev.id}
                  onClick={() => handleApprove(ev)}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Duyệt
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  disabled={processingId === ev.id}
                  onClick={() => {
                    setRejectTarget(ev);
                    setRejectReason('');
                  }}
                >
                  <XCircle className="h-4 w-4" />
                  Từ chối
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <form
            onSubmit={handleRejectSubmit}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl"
          >
            <h2 className="text-lg font-bold text-slate-900">Từ chối sự kiện</h2>
            <p className="text-sm text-slate-600">
              Nhập lý do từ chối cho sự kiện <strong>{rejectTarget.title}</strong>:
            </p>
            <textarea
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="VD: Trùng lịch hội trường, cần bổ sung kế hoạch an ninh..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRejectTarget(null)}>
                Đóng
              </Button>
              <Button type="submit" variant="danger" disabled={processingId === rejectTarget.id}>
                Xác nhận từ chối
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

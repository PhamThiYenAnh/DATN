import { FormEvent, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  History,
  MapPin,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { SkeletonRow } from '@/components/ui/Skeleton';
import { Spinner } from '@/components/ui/Spinner';
import { eventsApi } from '@/features/events/api';
import { EventApprovalAction, EventDetail, EventSummary } from '@/features/events/types';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';
import { getEventStatusLabel } from '@/utils/labels';

const approvalActionMeta: Record<
  EventApprovalAction,
  { label: string; tone: 'neutral' | 'warning' | 'success' | 'danger' | 'brand' }
> = {
  CreatedDraft: { label: 'Tạo nháp', tone: 'neutral' },
  Submitted: { label: 'Gửi duyệt', tone: 'warning' },
  Resubmitted: { label: 'Gửi duyệt lại', tone: 'warning' },
  Approved: { label: 'Đã phê duyệt', tone: 'success' },
  Rejected: { label: 'Từ chối', tone: 'danger' },
  Cancelled: { label: 'Đã hủy', tone: 'neutral' },
};

export function AdminApprovalsPage() {
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [approveTarget, setApproveTarget] = useState<EventSummary | null>(null);
  const [rejectTarget, setRejectTarget] = useState<EventSummary | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [lastWarnings, setLastWarnings] = useState<string[]>([]);

  // Detail modal / drawer state
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<EventDetail | null>(null);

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

  useEffect(() => {
    if (!detailModalOpen && !rejectTarget) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      if (rejectTarget && !processingId) {
        setRejectTarget(null);
      } else if (detailModalOpen && !approveTarget && !rejectTarget) {
        setDetailModalOpen(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [detailModalOpen, rejectTarget, approveTarget, processingId]);

  async function openProposalDetail(ev: EventSummary) {
    setDetailModalOpen(true);
    setDetailLoading(true);
    setSelectedDetail(null);
    try {
      const detail = await eventsApi.getById(ev.id);
      setSelectedDetail(detail);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được chi tiết đề xuất.');
      setDetailModalOpen(false);
    } finally {
      setDetailLoading(false);
    }
  }

  async function confirmApprove() {
    if (!approveTarget) return;
    const target = approveTarget;
    setProcessingId(target.id);
    try {
      const res = await eventsApi.approve(target.id);
      if (res.scheduleConflictWarnings.length > 0) {
        setLastWarnings(res.scheduleConflictWarnings);
        toast.warning('Đã duyệt sự kiện nhưng phát hiện cảnh báo trùng địa điểm & khung giờ!');
      } else {
        setLastWarnings([]);
        toast.success(`Đã phê duyệt sự kiện "${target.title}".`);
      }
      setApproveTarget(null);
      if (selectedDetail?.id === target.id) {
        setDetailModalOpen(false);
        setSelectedDetail(null);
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
      const rejectedId = rejectTarget.id;
      setRejectTarget(null);
      setRejectReason('');
      if (selectedDetail?.id === rejectedId) {
        setDetailModalOpen(false);
        setSelectedDetail(null);
      }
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
        <h1 className="text-2xl font-bold text-[#181512] dark:text-white">Phê duyệt Đề xuất Sự kiện</h1>
        <p className="text-sm text-[#7A7068] dark:text-[#9C9289]">
          Xem đầy đủ chi tiết đề xuất, kiểm tra cảnh báo trùng lịch và lịch sử xét duyệt trước khi phê duyệt.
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
        <SkeletonRow variant="card" count={3} />
      ) : events.length === 0 ? (
        <Card className="text-center text-sm text-[#7A7068] dark:text-[#9C9289]">
          Hiện không có sự kiện nào đang chờ phê duyệt.
        </Card>
      ) : (
        <div className="space-y-3">
          {events.map((ev) => (
            <Card key={ev.id} className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="warning">Chờ duyệt</Badge>
                  <Badge tone="brand">+{ev.drlPoints} ĐRL ({ev.drlCategoryName})</Badge>
                  {ev.requireCheckOut && <Badge tone="neutral">Điểm danh 2 lượt</Badge>}
                  <span className="text-xs font-medium text-[#5C534D] dark:text-[#9C9289]">{ev.facultyName}</span>
                  <span className="text-xs text-[#7A7068] dark:text-[#9C9289]">· Chủ nhiệm: {ev.managerName}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void openProposalDetail(ev)}
                  className="text-left text-base font-bold text-[#181512] hover:text-brand-600 dark:text-white dark:hover:text-brand-400"
                >
                  {ev.title}
                </button>
                <p className="text-xs text-[#5C534D] dark:text-[#9C9289]">
                  {formatDateTime(ev.startTime)} — {formatDateTime(ev.endTime)} · {ev.locationName} · Sức chứa: {ev.maxCapacity}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void openProposalDetail(ev)}
                >
                  <Eye className="h-4 w-4" />
                  Xem chi tiết đề xuất
                </Button>
                <Button
                  size="sm"
                  disabled={processingId === ev.id}
                  onClick={() => setApproveTarget(ev)}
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

      {/* Proposal Detail Modal / Drawer */}
      {detailModalOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-end bg-[#11100E]/65"
          onClick={() => setDetailModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Chi tiết đề xuất sự kiện"
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl dark:bg-[#1B1917]"
          >
            <div className="flex items-center justify-between border-b border-[#EFEAE4] px-5 py-4 dark:border-[#2B2623]">
              <h2 className="text-lg font-bold text-[#181512] dark:text-[#FAF6F3]">Chi tiết đề xuất sự kiện</h2>
              <button
                type="button"
                onClick={() => setDetailModalOpen(false)}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-[#7A7068] hover:bg-[#F3EFEA] dark:text-[#9C9289] dark:hover:bg-[#272320]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {detailLoading || !selectedDetail ? (
                <Spinner label="Đang tải chi tiết đề xuất..." />
              ) : (
                <>
                  {selectedDetail.posterUrl && (
                    <div className="aspect-[16/9] w-full overflow-hidden rounded-xl bg-[#F3EFEA] dark:bg-[#272320]">
                      <img
                        src={selectedDetail.posterUrl}
                        alt={selectedDetail.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="warning">{getEventStatusLabel(selectedDetail.status)}</Badge>
                      <Badge tone="brand">+{selectedDetail.drlPoints} ĐRL</Badge>
                      <Badge tone="neutral">{selectedDetail.drlCategoryName}</Badge>
                      <Badge tone="neutral">{selectedDetail.facultyName}</Badge>
                      <Badge tone="neutral">Chủ nhiệm: {selectedDetail.managerName}</Badge>
                    </div>
                    <h3 className="text-xl font-bold text-[#181512] dark:text-[#FAF6F3]">{selectedDetail.title}</h3>
                  </div>

                  {/* Schedule conflict warnings before approving */}
                  {selectedDetail.scheduleConflictWarnings &&
                    selectedDetail.scheduleConflictWarnings.length > 0 && (
                      <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-amber-900">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                          <div className="space-y-1">
                            <p className="text-sm font-semibold">
                              Phát hiện cảnh báo trùng địa điểm / khung giờ
                            </p>
                            {selectedDetail.scheduleConflictWarnings.map((w, idx) => (
                              <p key={idx} className="text-xs leading-relaxed">
                                {w}
                              </p>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                  <div className="rounded-xl bg-[#F7F4F0] p-4 dark:bg-[#211E1B]">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-[#7A7068] dark:text-[#9C9289]">
                      Mô tả chi tiết
                    </p>
                    <p className="whitespace-pre-line text-sm leading-relaxed text-[#3F3832] dark:text-[#D5CCC4]">
                      {selectedDetail.description}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#EFEAE4] p-4 text-sm sm:grid-cols-2 dark:border-[#2B2623]">
                    <div className="flex items-start gap-2">
                      <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                      <div>
                        <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Thời gian diễn ra</p>
                        <p className="font-medium text-[#181512] dark:text-[#FAF6F3]">
                          {formatDateTime(selectedDetail.startTime)} — {formatDateTime(selectedDetail.endTime)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                      <div>
                        <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Hạn đăng ký</p>
                        <p className="font-medium text-[#181512] dark:text-[#FAF6F3]">
                          {formatDateTime(selectedDetail.registrationDeadline)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                      <div>
                        <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Địa điểm & Tọa độ GPS</p>
                        <p className="font-medium text-[#181512] dark:text-[#FAF6F3]">{selectedDetail.locationName}</p>
                        <p className="mt-0.5 font-mono text-xs text-[#5C534D] dark:text-[#C7BEB6]">
                          {selectedDetail.latitude != null && selectedDetail.longitude != null
                            ? `${selectedDetail.latitude}, ${selectedDetail.longitude} (bán kính ${selectedDetail.checkInRadiusMeters}m)`
                            : `Không gắn tọa độ GPS (bán kính ${selectedDetail.checkInRadiusMeters}m)`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <Users className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                      <div>
                        <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Sức chứa & Điểm danh</p>
                        <p className="font-medium text-[#181512] dark:text-[#FAF6F3]">
                          {selectedDetail.registeredCount}/{selectedDetail.maxCapacity} suất
                        </p>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-[#5C534D] dark:text-[#C7BEB6]">
                          <ShieldCheck className="h-3.5 w-3.5 text-brand-600" />
                          {selectedDetail.requireCheckOut
                            ? 'Bắt buộc điểm danh vào & ra cuối giờ'
                            : 'Chỉ cần điểm danh vào 1 lần'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Approval History */}
                  <div className="space-y-2.5">
                    <h4 className="flex items-center gap-1.5 text-sm font-bold text-[#181512] dark:text-[#FAF6F3]">
                      <History className="h-4 w-4 text-brand-600" />
                      Lịch sử xét duyệt
                    </h4>
                    {!selectedDetail.approvalLogs || selectedDetail.approvalLogs.length === 0 ? (
                      <p className="rounded-xl bg-[#F7F4F0] p-3 text-xs text-[#7A7068] dark:bg-[#211E1B] dark:text-[#9C9289]">
                        Chưa có bản ghi lịch sử xét duyệt.
                      </p>
                    ) : (
                      <ol className="space-y-2">
                        {selectedDetail.approvalLogs.map((log) => {
                          const meta = approvalActionMeta[log.action] ?? {
                            label: log.action,
                            tone: 'neutral' as const,
                          };
                          return (
                            <li
                              key={log.id}
                              className="rounded-xl border border-[#EFEAE4] bg-[#FAF7F4] p-3 text-xs dark:border-[#2B2623] dark:bg-[#211E1B]/80"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <Badge tone={meta.tone}>{meta.label}</Badge>
                                  <span className="font-semibold text-[#2E2924] dark:text-[#E4DDD7]">{log.actorName}</span>
                                </div>
                                <span className="text-[#8A8078] dark:text-[#8E847C]">{formatDateTime(log.createdAt)}</span>
                              </div>
                              {log.note && (
                                <p className="mt-1.5 text-[#5C534D] dark:text-[#C7BEB6]">{log.note}</p>
                              )}
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </div>
                </>
              )}
            </div>

            {selectedDetail && (
              <div className="flex flex-wrap justify-end gap-2 border-t border-[#EFEAE4] bg-[#F7F4F0] px-5 py-3.5 dark:border-[#2B2623] dark:bg-[#211E1B]">
                <Button variant="outline" onClick={() => setDetailModalOpen(false)}>
                  Đóng
                </Button>
                <Button
                  variant="danger"
                  disabled={processingId === selectedDetail.id}
                  onClick={() => {
                    setRejectTarget(selectedDetail);
                    setRejectReason('');
                  }}
                >
                  <XCircle className="h-4 w-4" />
                  Từ chối
                </Button>
                <Button
                  disabled={processingId === selectedDetail.id}
                  onClick={() => setApproveTarget(selectedDetail)}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Phê duyệt sự kiện
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirm Approve Modal */}
      <ConfirmModal
        open={Boolean(approveTarget)}
        title="Xác nhận phê duyệt sự kiện"
        description={
          approveTarget ? (
            <>
              Bạn có chắc chắn muốn phê duyệt sự kiện <strong>{approveTarget.title}</strong> để công khai cho sinh viên đăng ký?
            </>
          ) : null
        }
        confirmLabel="Phê duyệt ngay"
        loading={Boolean(approveTarget && processingId === approveTarget.id)}
        onConfirm={confirmApprove}
        onClose={() => setApproveTarget(null)}
      />

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#11100E]/65 p-4"
          onClick={() => {
            if (!processingId) setRejectTarget(null);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Từ chối sự kiện"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleRejectSubmit}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#1B1917]"
          >
            <h2 className="text-lg font-bold text-[#181512] dark:text-[#FAF6F3]">Từ chối sự kiện</h2>
            <p className="text-sm text-[#5C534D] dark:text-[#C7BEB6]">
              Nhập lý do từ chối cho sự kiện <strong>{rejectTarget.title}</strong>:
            </p>
            <textarea
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="VD: Trùng lịch hội trường, cần bổ sung kế hoạch an ninh..."
              className="w-full rounded-lg border border-[#E2DAD1] px-3 py-2 text-sm focus:border-brand-500 focus:outline-none dark:border-[#38322D]"
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={processingId === rejectTarget.id}
                onClick={() => setRejectTarget(null)}
              >
                Đóng
              </Button>
              <Button type="submit" variant="danger" disabled={processingId === rejectTarget.id}>
                {processingId === rejectTarget.id ? 'Đang xử lý...' : 'Xác nhận từ chối'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

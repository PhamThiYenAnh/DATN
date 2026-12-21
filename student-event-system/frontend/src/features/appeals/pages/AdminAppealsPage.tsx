import { FormEvent, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  FileText,
  Image as ImageIcon,
  RefreshCw,
  X,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SkeletonRow } from '@/components/ui/Skeleton';
import { appealsApi } from '@/features/appeals/api';
import { AbsenceAppealItem, AppealStatus } from '@/features/appeals/types';
import { toast } from '@/store/toastStore';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/formatDate';

type StatusFilter = 'ALL' | AppealStatus;

const statusLabel: Record<AppealStatus, string> = {
  Pending: 'Chờ xét duyệt',
  Approved: 'Đã chấp thuận',
  Rejected: 'Đã từ chối',
};

const statusTone: Record<AppealStatus, 'warning' | 'success' | 'danger'> = {
  Pending: 'warning',
  Approved: 'success',
  Rejected: 'danger',
};

export function AdminAppealsPage() {
  const [appeals, setAppeals] = useState<AbsenceAppealItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Pending');
  const [loading, setLoading] = useState(true);

  // Image preview lightbox
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  // Approve modal
  const [approveTarget, setApproveTarget] = useState<AbsenceAppealItem | null>(null);
  const [approveNote, setApproveNote] = useState('');
  const [approving, setApproving] = useState(false);

  // Reject modal
  const [rejectTarget, setRejectTarget] = useState<AbsenceAppealItem | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [rejecting, setRejecting] = useState(false);

  async function loadAppeals(filter: StatusFilter = statusFilter) {
    setLoading(true);
    try {
      const data = await appealsApi.list(filter === 'ALL' ? undefined : { status: filter });
      setAppeals(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được danh sách đơn giải trình.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAppeals(statusFilter);
  }, [statusFilter]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (previewImageUrl) setPreviewImageUrl(null);
        else if (approveTarget && !approving) setApproveTarget(null);
        else if (rejectTarget && !rejecting) setRejectTarget(null);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewImageUrl, approveTarget, approving, rejectTarget, rejecting]);

  async function handleConfirmApprove(e: FormEvent) {
    e.preventDefault();
    if (!approveTarget) return;
    setApproving(true);
    try {
      await appealsApi.approve(approveTarget.id, approveNote);
      toast.success(
        `Đã chấp thuận đơn của ${approveTarget.studentName} và hoàn +${approveTarget.deductedPointsToRefund} điểm uy tín.`
      );
      setApproveTarget(null);
      setApproveNote('');
      await loadAppeals();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể chấp thuận đơn giải trình.');
    } finally {
      setApproving(false);
    }
  }

  async function handleConfirmReject(e: FormEvent) {
    e.preventDefault();
    if (!rejectTarget) return;
    if (rejectNote.trim().length < 10) {
      toast.error('Vui lòng nhập lý do từ chối tối thiểu 10 ký tự.');
      return;
    }
    setRejecting(true);
    try {
      await appealsApi.reject(rejectTarget.id, rejectNote);
      toast.success(`Đã từ chối đơn giải trình của ${rejectTarget.studentName}.`);
      setRejectTarget(null);
      setRejectNote('');
      await loadAppeals();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể từ chối đơn giải trình.');
    } finally {
      setRejecting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#181512] dark:text-white">Xét duyệt Giải trình Vắng mặt Có phép</h1>
          <p className="text-sm text-[#7A7068] dark:text-[#9C9289]">
            Kiểm tra minh chứng sinh viên nộp, duyệt chuyển trạng thái Excused để hoàn điểm uy tín hoặc từ chối kèm phản hồi.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void loadAppeals()} disabled={loading}>
          <RefreshCw className="h-3.5 w-3.5" />
          Làm mới
        </Button>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#EFEAE4] pb-2 dark:border-[#2B2623]">
        {(
          [
            { key: 'Pending', label: 'Chờ xét duyệt' },
            { key: 'Approved', label: 'Đã chấp thuận' },
            { key: 'Rejected', label: 'Đã từ chối' },
            { key: 'ALL', label: 'Tất cả' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatusFilter(tab.key)}
            className={cn(
              'rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
              statusFilter === tab.key
                ? 'bg-brand-600 text-white'
                : 'text-[#5C534D] hover:bg-[#F3EFEA] dark:text-[#C7BEB6] dark:hover:bg-[#272320]'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <SkeletonRow variant="card" count={3} />
      ) : appeals.length === 0 ? (
        <Card className="py-10 text-center text-sm text-[#7A7068] dark:text-[#9C9289]">
          <FileCheck2 className="mx-auto mb-2 h-8 w-8 text-[#8A8078] dark:text-[#8E847C]" />
          Không có đơn giải trình nào trong trạng thái này.
        </Card>
      ) : (
        <div className="space-y-4">
          {appeals.map((item) => {
            const isPdf = item.evidenceUrl.toLowerCase().endsWith('.pdf');
            return (
              <Card key={item.id} className="space-y-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={statusTone[item.status]}>{statusLabel[item.status]}</Badge>
                      <Badge tone="brand">Hoàn +{item.deductedPointsToRefund} điểm uy tín</Badge>
                      <span className="text-xs text-[#7A7068] dark:text-[#9C9289]">
                        Gửi lúc {formatDateTime(item.createdAt)}
                      </span>
                    </div>
                    <h2 className="text-base font-bold text-[#181512] dark:text-[#FAF6F3]">{item.eventTitle}</h2>
                    <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">
                      {item.eventFacultyName} · Thời gian sự kiện: {formatDateTime(item.eventStartTime)}
                    </p>
                  </div>

                  {item.status === 'Pending' && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        onClick={() => {
                          setApproveTarget(item);
                          setApproveNote('');
                        }}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Chấp thuận (Hoàn +{item.deductedPointsToRefund}đ)
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          setRejectTarget(item);
                          setRejectNote('');
                        }}
                      >
                        <XCircle className="h-4 w-4" />
                        Từ chối
                      </Button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 border-t border-[#EFEAE4] pt-3 md:grid-cols-3 dark:border-[#2B2623]">
                  <div className="space-y-2 md:col-span-2">
                    <div className="rounded-xl bg-[#F7F4F0] p-3 text-xs text-[#3F3832] dark:bg-[#211E1B] dark:text-[#D5CCC4]">
                      <p className="font-semibold text-[#181512] dark:text-[#FAF6F3]">
                        {item.studentName}
                        {item.studentCode ? ` (${item.studentCode})` : ''}
                      </p>
                      <p className="text-[#7A7068] dark:text-[#9C9289]">
                        {item.studentEmail}
                        {item.facultyName ? ` · ${item.facultyName}` : ''}
                      </p>
                    </div>

                    <div>
                      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-[#7A7068] dark:text-[#9C9289]">
                        Nội dung giải trình
                      </p>
                      <p className="whitespace-pre-line rounded-xl border border-[#EFEAE4] bg-white p-3 text-sm text-[#2E2924] dark:border-[#2B2623] dark:text-[#E4DDD7] dark:bg-[#1B1917]">
                        {item.reason}
                      </p>
                    </div>

                    {item.status !== 'Pending' && (
                      <div
                        className={cn(
                          'rounded-xl border p-3 text-xs',
                          item.status === 'Approved'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-rose-200 bg-rose-50 text-rose-800'
                        )}
                      >
                        <p className="font-semibold">
                          {item.status === 'Approved' ? 'Đã duyệt bởi' : 'Từ chối bởi'}{' '}
                          {item.reviewedByName || 'Cán bộ quản lý'}
                          {item.reviewedAt ? ` lúc ${formatDateTime(item.reviewedAt)}` : ''}
                        </p>
                        {item.reviewNote && <p className="mt-1">Ghi chú: {item.reviewNote}</p>}
                      </div>
                    )}
                  </div>

                  {/* Evidence preview */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#7A7068] dark:text-[#9C9289]">
                      Minh chứng đính kèm
                    </p>
                    {isPdf ? (
                      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-[#EFEAE4] bg-[#F7F4F0] p-5 text-center dark:border-[#2B2623] dark:bg-[#211E1B]">
                        <FileText className="h-10 w-10 text-rose-600" />
                        <p className="text-xs font-medium text-[#3F3832] dark:text-[#D5CCC4]">Tài liệu minh chứng (PDF)</p>
                        <a
                          href={item.evidenceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-brand-700 shadow-sm ring-1 ring-[#EFEAE4] hover:bg-[#FAF7F4] dark:ring-[#2B2623] dark:hover:bg-[#221F1C] dark:bg-[#161412]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Mở file PDF
                        </a>
                      </div>
                    ) : (
                      <div className="overflow-hidden rounded-xl border border-[#EFEAE4] bg-[#F7F4F0] dark:border-[#2B2623] dark:bg-[#211E1B]">
                        <button
                          type="button"
                          onClick={() => setPreviewImageUrl(item.evidenceUrl)}
                          className="group relative block w-full"
                        >
                          <img
                            src={item.evidenceUrl}
                            alt={`Minh chứng của ${item.studentName}`}
                            className="h-44 w-full object-cover transition-transform group-hover:scale-[1.02]"
                          />
                          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-[#181512]/80 px-2.5 py-1 text-[11px] font-medium text-white">
                            <ImageIcon className="h-3.5 w-3.5" />
                            Phóng to ảnh
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Image Lightbox Modal */}
      {previewImageUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#11100E]/80 p-4"
          onClick={() => setPreviewImageUrl(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl bg-white p-2 shadow-2xl dark:bg-[#1B1917]"
          >
            <div className="mb-2 flex items-center justify-between px-2 pt-1">
              <a
                href={previewImageUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Mở ảnh trong tab mới
              </a>
              <button
                type="button"
                onClick={() => setPreviewImageUrl(null)}
                className="rounded-lg p-1 text-[#5C534D] hover:bg-[#F3EFEA] dark:text-[#C7BEB6] dark:hover:bg-[#272320]"
                aria-label="Đóng xem ảnh"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img
              src={previewImageUrl}
              alt="Xem chi tiết minh chứng"
              className="max-h-[80vh] w-auto max-w-full rounded-xl object-contain"
            />
          </div>
        </div>
      )}

      {/* Approve Modal */}
      {approveTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#11100E]/65 p-4"
          onClick={() => {
            if (!approving) setApproveTarget(null);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleConfirmApprove}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#1B1917]"
          >
            <div className="flex items-center justify-between border-b border-[#EFEAE4] pb-3 dark:border-[#2B2623]">
              <h2 className="text-lg font-bold text-[#181512] dark:text-[#FAF6F3]">Chấp thuận đơn giải trình</h2>
              <button
                type="button"
                disabled={approving}
                onClick={() => setApproveTarget(null)}
                className="rounded-lg p-1 text-[#7A7068] hover:bg-[#F3EFEA] dark:text-[#9C9289] dark:hover:bg-[#272320]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              Chấp thuận đơn của <strong>{approveTarget.studentName}</strong> sẽ chuyển trạng thái tham dự sang{' '}
              <strong>Vắng có phép (Excused)</strong>, hoàn lại{' '}
              <strong>+{approveTarget.deductedPointsToRefund} điểm uy tín</strong> và tự động gỡ khóa tài khoản nếu điểm đạt ≥ 55.
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                Ghi chú phản hồi (không bắt buộc)
              </label>
              <textarea
                rows={3}
                maxLength={1000}
                value={approveNote}
                onChange={(e) => setApproveNote(e.target.value)}
                placeholder="VD: Đã đối chiếu giấy xác nhận y tế hợp lệ."
                className="w-full rounded-xl border border-[#E2DAD1] px-3 py-2 text-sm focus:border-brand-500 focus:outline-none dark:border-[#38322D]"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-[#EFEAE4] pt-3 dark:border-[#2B2623]">
              <Button type="button" variant="outline" disabled={approving} onClick={() => setApproveTarget(null)}>
                Hủy
              </Button>
              <Button type="submit" disabled={approving}>
                <CheckCircle2 className="h-4 w-4" />
                {approving ? 'Đang xử lý...' : 'Xác nhận Chấp thuận'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Reject Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#11100E]/65 p-4"
          onClick={() => {
            if (!rejecting) setRejectTarget(null);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleConfirmReject}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#1B1917]"
          >
            <div className="flex items-center justify-between border-b border-[#EFEAE4] pb-3 dark:border-[#2B2623]">
              <h2 className="text-lg font-bold text-[#181512] dark:text-[#FAF6F3]">Từ chối đơn giải trình</h2>
              <button
                type="button"
                disabled={rejecting}
                onClick={() => setRejectTarget(null)}
                className="rounded-lg p-1 text-[#7A7068] hover:bg-[#F3EFEA] dark:text-[#9C9289] dark:hover:bg-[#272320]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs text-[#5C534D] dark:text-[#C7BEB6]">
              Từ chối đơn giải trình của <strong>{rejectTarget.studentName}</strong> cho sự kiện{' '}
              <strong>{rejectTarget.eventTitle}</strong>. Điểm uy tín đã trừ sẽ được giữ nguyên.
            </p>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                Lý do từ chối (tối thiểu 10 ký tự) *
              </label>
              <textarea
                rows={3}
                required
                minLength={10}
                maxLength={1000}
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                placeholder="VD: Minh chứng bị mờ, không rõ ngày giờ trùng với thời gian diễn ra sự kiện."
                className="w-full rounded-xl border border-[#E2DAD1] px-3 py-2 text-sm focus:border-rose-500 focus:outline-none dark:border-[#38322D]"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-[#EFEAE4] pt-3 dark:border-[#2B2623]">
              <Button type="button" variant="outline" disabled={rejecting} onClick={() => setRejectTarget(null)}>
                Hủy
              </Button>
              <Button type="submit" variant="danger" disabled={rejecting || rejectNote.trim().length < 10}>
                <XCircle className="h-4 w-4" />
                {rejecting ? 'Đang xử lý...' : 'Xác nhận Từ chối'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

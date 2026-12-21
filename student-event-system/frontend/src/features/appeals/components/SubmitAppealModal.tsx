import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { FileText, FileUp, Paperclip, Send, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { appealsApi } from '@/features/appeals/api';
import { toast } from '@/store/toastStore';

interface SubmitAppealModalProps {
  open: boolean;
  registrationId: string;
  eventTitle: string;
  onClose: () => void;
  onSuccess: () => void | Promise<void>;
}

const MAX_SIZE_BYTES = 5 * 1024 * 1024;

export function SubmitAppealModal({
  open,
  registrationId,
  eventTitle,
  onClose,
  onSuccess,
}: SubmitAppealModalProps) {
  const [reason, setReason] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setReason('');
      setEvidenceUrl('');
      setUploadedFileName('');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !submitting && !uploading) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, submitting, uploading, onClose]);

  if (!open) return null;

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_SIZE_BYTES) {
      toast.error('Dung lượng tệp minh chứng tối đa 5MB.');
      e.target.value = '';
      return;
    }

    setUploading(true);
    try {
      const res = await appealsApi.uploadEvidence(file);
      setEvidenceUrl(res.evidenceUrl);
      setUploadedFileName(file.name);
      toast.success('Đã tải tệp minh chứng lên thành công.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Tải tệp minh chứng thất bại.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < 15) {
      toast.error('Lý do giải trình phải có ít nhất 15 ký tự.');
      return;
    }
    if (!evidenceUrl) {
      toast.error('Vui lòng tải lên ảnh hoặc PDF minh chứng hợp lệ.');
      return;
    }

    setSubmitting(true);
    try {
      await appealsApi.submitAppeal(registrationId, {
        reason: trimmed,
        evidenceUrl,
      });
      toast.success('Đã gửi đơn giải trình xin vắng có phép. Vui lòng chờ Ban tổ chức xét duyệt.');
      await onSuccess();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể gửi đơn giải trình.');
    } finally {
      setSubmitting(false);
    }
  }

  const isPdf = evidenceUrl.toLowerCase().endsWith('.pdf');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#11100E]/65 p-4"
      onClick={() => {
        if (!submitting && !uploading) onClose();
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="submit-appeal-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6 dark:bg-[#1B1917]"
      >
        <div className="flex items-start justify-between gap-2 border-b border-[#EFEAE4] pb-3 dark:border-[#2B2623]">
          <div>
            <h2 id="submit-appeal-title" className="text-lg font-bold text-[#181512] dark:text-[#FAF6F3]">
              Gửi minh chứng xin vắng có phép
            </h2>
            <p className="mt-0.5 text-xs text-[#7A7068] dark:text-[#9C9289]">Sự kiện: {eventTitle}</p>
          </div>
          <button
            type="button"
            disabled={submitting || uploading}
            onClick={onClose}
            className="rounded-lg p-1 text-[#7A7068] hover:bg-[#F3EFEA] dark:text-[#9C9289] dark:hover:bg-[#272320]"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          Mỗi lượt bị đánh dấu <strong>No-Show</strong> chỉ được gửi <strong>01 đơn giải trình</strong> trong vòng{' '}
          <strong>72 giờ</strong>. Nếu được chấp thuận, điểm uy tín bị trừ sẽ được hoàn lại đầy đủ và trạng thái chuyển sang{' '}
          <strong>Vắng có phép (Excused)</strong>.
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
            Lý do vắng mặt / thiếu Check-out (tối thiểu 15 ký tự) *
          </label>
          <textarea
            rows={4}
            required
            minLength={15}
            maxLength={2000}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Trình bày rõ nguyên nhân bất khả kháng (ví dụ: lịch thi trùng, giấy khám bệnh, sự cố y tế...)"
            className="w-full rounded-xl border border-[#E2DAD1] px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 dark:border-[#38322D]"
          />
          <p className="mt-1 text-right text-[11px] text-[#8A8078] dark:text-[#8E847C]">
            {reason.trim().length} / 2000 ký tự
          </p>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
            Tệp minh chứng (Ảnh JPG/PNG/WEBP hoặc PDF, tối đa 5MB) *
          </label>
          <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#E2DAD1] p-4 text-center hover:border-brand-400 hover:bg-[#FAF7F4] dark:border-[#38322D] dark:hover:bg-[#221F1C]">
            <FileUp className="h-6 w-6 text-brand-600" />
            <span className="text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
              {uploading
                ? 'Đang tải tệp minh chứng lên...'
                : evidenceUrl
                  ? 'Nhấn để thay đổi tệp minh chứng'
                  : 'Nhấn để chọn ảnh chụp giấy xác nhận hoặc file PDF'}
            </span>
            <span className="text-[11px] text-[#8A8078] dark:text-[#8E847C]">Hỗ trợ: .jpg, .jpeg, .png, .webp, .pdf (≤ 5MB)</span>
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.pdf"
              disabled={uploading || submitting}
              className="hidden"
              onChange={handleFileChange}
            />
          </label>

          {evidenceUrl && (
            <div className="mt-3 rounded-xl border border-[#EFEAE4] bg-[#F7F4F0] p-3 dark:border-[#2B2623] dark:bg-[#211E1B]">
              <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                  <Paperclip className="h-3.5 w-3.5" />
                  {uploadedFileName || 'Đã đính kèm minh chứng'}
                </span>
                <a
                  href={evidenceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-brand-600 hover:underline"
                >
                  Xem tệp
                </a>
              </div>
              {isPdf ? (
                <div className="flex items-center gap-2 rounded-lg bg-white p-2.5 text-xs text-[#3F3832] dark:text-[#D5CCC4] dark:bg-[#1B1917]">
                  <FileText className="h-5 w-5 text-rose-600" />
                  <span>Tệp PDF minh chứng đã sẵn sàng gửi xét duyệt.</span>
                </div>
              ) : (
                <img
                  src={evidenceUrl}
                  alt="Xem trước minh chứng"
                  className="max-h-48 w-full rounded-lg object-contain bg-white dark:bg-[#1B1917]"
                />
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-[#EFEAE4] pt-3 dark:border-[#2B2623]">
          <Button type="button" variant="outline" disabled={submitting || uploading} onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" disabled={submitting || uploading || !evidenceUrl || reason.trim().length < 15}>
            <Send className="h-4 w-4" />
            {submitting ? 'Đang gửi...' : 'Gửi đơn giải trình'}
          </Button>
        </div>
      </form>
    </div>
  );
}

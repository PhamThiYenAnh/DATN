import { FormEvent, useState } from 'react';
import { Star, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { certificatesApi } from '@/features/certificates/api';
import { toast } from '@/store/toastStore';

interface FeedbackModalProps {
  open: boolean;
  eventId: string;
  eventTitle: string;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}

export function FeedbackModal({
  open,
  eventId,
  eventTitle,
  onClose,
  onSuccess,
}: FeedbackModalProps) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [organizationQuality, setOrganizationQuality] = useState('Rất tốt');
  const [wouldRecommend, setWouldRecommend] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await certificatesApi.submitFeedback(eventId, {
        rating,
        comment: comment.trim() || undefined,
        surveyAnswers: {
          organizationQuality,
          wouldRecommend,
        },
      });
      toast.success(`Đã mở khóa chứng nhận điện tử! Mã xác thực: ${res.verificationCode}`);
      await onSuccess();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gửi đánh giá thất bại.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Đánh giá & Nhận Chứng nhận</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-sm text-slate-600">
          Sự kiện: <strong>{eventTitle}</strong>
        </p>

        {/* Star rating */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Mức độ hài lòng (1–5 sao)
          </label>
          <div className="flex gap-1.5">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                className="rounded-lg p-1 transition-transform hover:scale-110"
              >
                <Star
                  className={`h-7 w-7 ${
                    star <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                  }`}
                />
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Đánh giá công tác tổ chức
          </label>
          <select
            value={organizationQuality}
            onChange={(e) => setOrganizationQuality(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="Rất tốt">Rất tốt</option>
            <option value="Tốt">Tốt</option>
            <option value="Bình thường">Bình thường</option>
            <option value="Cần cải thiện">Cần cải thiện</option>
          </select>
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={wouldRecommend}
            onChange={(e) => setWouldRecommend(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300"
          />
          Tôi sẵn sàng giới thiệu các sự kiện tiếp theo cho bạn bè
        </label>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Nhận xét góp ý</label>
          <textarea
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Nội dung bổ ích, diễn giả truyền đạt rõ ràng..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Đóng
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Đang gửi...' : 'Gửi đánh giá & Mở khóa PDF'}
          </Button>
        </div>
      </form>
    </div>
  );
}

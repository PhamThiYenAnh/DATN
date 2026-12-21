import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Download, ExternalLink, Eye, FileText, X } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SkeletonRow } from '@/components/ui/Skeleton';
import { certificatesApi } from '@/features/certificates/api';
import { CertificateItem } from '@/features/certificates/types';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';

export function CertificatesPage() {
  const [items, setItems] = useState<CertificateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const [previewState, setPreviewState] = useState<{
    cert: CertificateItem;
    blobUrl: string;
  } | null>(null);

  useEffect(() => {
    certificatesApi
      .getMyCertificates()
      .then(setItems)
      .catch((err) => toast.error(err instanceof Error ? err.message : 'Không tải được chứng nhận.'))
      .finally(() => setLoading(false));
  }, []);

  // Clean up Object URL on modal close / unmount to prevent memory leaks
  useEffect(() => {
    const currentUrl = previewState?.blobUrl;
    return () => {
      if (currentUrl) {
        URL.revokeObjectURL(currentUrl);
      }
    };
  }, [previewState?.blobUrl]);

  useEffect(() => {
    if (!previewState) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setPreviewState(null);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewState]);

  async function handleDownload(cert: CertificateItem) {
    setDownloadingId(cert.id);
    try {
      await certificatesApi.downloadPdf(cert.id, `Certificate_${cert.verificationCode}.pdf`);
      toast.success('Đã tải file PDF chứng nhận.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể tải PDF.');
    } finally {
      setDownloadingId(null);
    }
  }

  async function handlePreview(cert: CertificateItem) {
    setPreviewLoadingId(cert.id);
    try {
      const blob = await certificatesApi.fetchPdfBlob(cert.id);
      const blobUrl = URL.createObjectURL(blob);
      setPreviewState({ cert, blobUrl });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể tải bản xem trước PDF.');
    } finally {
      setPreviewLoadingId(null);
    }
  }

  if (loading) return <SkeletonRow variant="card" count={3} />;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/20 dark:text-brand-400">
          <Award className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-[#181512] dark:text-white">Chứng nhận điện tử của tôi</h1>
          <p className="text-sm text-[#7A7068] dark:text-[#9C9289]">
            Mỗi chứng nhận PDF có mã QR tra cứu xác thực công khai không cần đăng nhập.
          </p>
        </div>
      </div>

      {items.length === 0 ? (
        <Card className="py-10 text-center text-sm text-[#7A7068] dark:text-[#9C9289]">
          Bạn chưa có chứng nhận nào. Sau khi điểm danh hoàn thành sự kiện, hãy gửi đánh giá ở mục <strong>Vé của tôi</strong> hoặc <strong>Điểm RL</strong> để mở khóa chứng nhận PDF.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {items.map((cert) => (
            <Card key={cert.id} className="flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="success">Đã cấp</Badge>
                  <span className="font-mono text-xs font-semibold text-brand-700 dark:text-brand-400">
                    {cert.verificationCode}
                  </span>
                </div>
                <h2 className="text-base font-bold text-[#181512] dark:text-white">{cert.eventTitle}</h2>
                <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">
                  {cert.facultyName} · Tổ chức ngày {formatDateTime(cert.eventStartTime)}
                </p>
                <p className="text-xs text-[#8A8078] dark:text-[#8E847C]">
                  Ngày cấp: {formatDateTime(cert.issuedAt)}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={previewLoadingId === cert.id}
                  onClick={() => void handlePreview(cert)}
                >
                  <Eye className="h-4 w-4" />
                  {previewLoadingId === cert.id ? 'Đang mở...' : 'Xem trước Chứng nhận'}
                </Button>
                <Button
                  size="sm"
                  disabled={downloadingId === cert.id}
                  onClick={() => void handleDownload(cert)}
                >
                  <Download className="h-4 w-4" />
                  {downloadingId === cert.id ? 'Đang tạo PDF...' : 'Tải chứng nhận PDF'}
                </Button>
                <Link to={`/verify/${cert.verificationCode}`}>
                  <Button variant="outline" size="sm">
                    <ExternalLink className="h-4 w-4" />
                    Trang xác thực
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Inline PDF Certificate Preview Modal */}
      {previewState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#11100E]/75 p-4 backdrop-blur-sm"
          onClick={() => setPreviewState(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Xem trước Chứng nhận PDF"
            onClick={(e) => e.stopPropagation()}
            className="flex h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#EFEAE4] bg-white shadow-2xl dark:border-[#2B2623] dark:bg-[#1B1917]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFEAE4] px-5 py-3.5 dark:border-[#2B2623]">
              <div className="flex min-w-0 items-center gap-2.5">
                <FileText className="h-5 w-5 shrink-0 text-brand-600 dark:text-brand-400" />
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold text-[#181512] dark:text-white sm:text-base">
                    {previewState.cert.eventTitle}
                  </h2>
                  <p className="font-mono text-xs text-[#7A7068] dark:text-[#9C9289]">
                    Mã xác thực: {previewState.cert.verificationCode}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  disabled={downloadingId === previewState.cert.id}
                  onClick={() => void handleDownload(previewState.cert)}
                >
                  <Download className="h-4 w-4" />
                  Tải PDF
                </Button>
                <button
                  type="button"
                  onClick={() => setPreviewState(null)}
                  aria-label="Đóng xem trước"
                  className="rounded-lg p-1.5 text-[#7A7068] hover:bg-[#F3EFEA] dark:text-[#9C9289] dark:hover:bg-[#221F1C]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-[#F3EFEA] p-3 dark:bg-[#11100E]">
              <iframe
                src={previewState.blobUrl}
                title={`Chứng nhận ${previewState.cert.eventTitle}`}
                className="h-full w-full rounded-xl border border-[#EFEAE4] bg-white dark:border-[#2B2623] dark:bg-[#1B1917]"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Download, ExternalLink } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { certificatesApi } from '@/features/certificates/api';
import { CertificateItem } from '@/features/certificates/types';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';

export function CertificatesPage() {
  const [items, setItems] = useState<CertificateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  useEffect(() => {
    certificatesApi
      .getMyCertificates()
      .then(setItems)
      .catch((err) => toast.error(err instanceof Error ? err.message : 'Không tải được chứng nhận.'))
      .finally(() => setLoading(false));
  }, []);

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

  if (loading) return <Spinner label="Đang tải danh sách chứng nhận..." />;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Award className="h-6 w-6 text-brand-600" />
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Chứng nhận điện tử của tôi</h1>
          <p className="text-sm text-slate-500">
            Mỗi chứng nhận PDF có mã QR tra cứu xác thực công khai không cần đăng nhập.
          </p>
        </div>
      </div>

      {items.length === 0 ? (
        <Card className="text-center text-sm text-slate-500">
          Bạn chưa có chứng nhận nào. Sau khi điểm danh hoàn thành sự kiện, hãy gửi đánh giá ở mục <strong>Vé của tôi</strong> hoặc <strong>Điểm RL</strong> để mở khóa chứng nhận PDF.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {items.map((cert) => (
            <Card key={cert.id} className="flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="success">Đã cấp</Badge>
                  <span className="font-mono text-xs font-semibold text-brand-700">
                    {cert.verificationCode}
                  </span>
                </div>
                <h2 className="text-base font-bold text-slate-900">{cert.eventTitle}</h2>
                <p className="text-xs text-slate-500">
                  {cert.organizationName} · Tổ chức ngày {formatDateTime(cert.eventStartTime)}
                </p>
                <p className="text-xs text-slate-400">Ngày cấp: {formatDateTime(cert.issuedAt)}</p>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  disabled={downloadingId === cert.id}
                  onClick={() => handleDownload(cert)}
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
    </div>
  );
}

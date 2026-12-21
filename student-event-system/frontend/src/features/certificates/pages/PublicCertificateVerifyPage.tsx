import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Award, CheckCircle2, ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { certificatesApi } from '@/features/certificates/api';
import { PublicCertificateVerification } from '@/features/certificates/types';
import { formatDateTime } from '@/utils/formatDate';

export function PublicCertificateVerifyPage() {
  const { code } = useParams<{ code: string }>();
  const [data, setData] = useState<PublicCertificateVerification | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!code) return;
    setLoading(true);
    certificatesApi
      .verifyPublic(code)
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch((err) => {
        setData(null);
        setError(err instanceof Error ? err.message : 'Mã chứng nhận không tồn tại.');
      })
      .finally(() => setLoading(false));
  }, [code]);

  if (loading) return <Spinner label="Đang xác thực mã chứng nhận..." />;

  return (
    <div className="mx-auto max-w-xl py-8">
      {data && data.isValid ? (
        <Card className="space-y-5 border-emerald-200">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div>
              <Badge tone="success">CHỨNG NHẬN HỢP LỆ</Badge>
              <h1 className="mt-1 text-xl font-bold text-[#181512] dark:text-[#FAF6F3]">Xác thực thành công</h1>
            </div>
          </div>

          <div className="space-y-3 rounded-xl bg-[#F7F4F0] p-4 text-sm dark:bg-[#211E1B]">
            <div>
              <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Mã xác thực</p>
              <p className="font-mono font-bold text-brand-700">{data.verificationCode}</p>
            </div>
            <div>
              <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Sinh viên được cấp</p>
              <p className="font-semibold text-[#181512] dark:text-[#FAF6F3]">
                {data.studentName} {data.studentCode ? `(${data.studentCode})` : ''}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Sự kiện tham gia</p>
              <p className="font-semibold text-[#181512] dark:text-[#FAF6F3]">{data.eventTitle}</p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Khoa / Đơn vị chủ trì</p>
                <p className="font-medium text-[#2E2924] dark:text-[#E4DDD7]">{data.facultyName}</p>
              </div>
              <div>
                <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Ngày tổ chức</p>
                <p className="font-medium text-[#2E2924] dark:text-[#E4DDD7]">{formatDateTime(data.eventStartTime)}</p>
              </div>
            </div>
            <div>
              <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Thời điểm cấp chứng nhận</p>
              <p className="font-medium text-[#2E2924] dark:text-[#E4DDD7]">{formatDateTime(data.issuedAt)}</p>
            </div>
          </div>

          <p className="flex items-center gap-1.5 text-xs text-[#7A7068] dark:text-[#9C9289]">
            <Award className="h-4 w-4 text-emerald-600" />
            Dữ liệu xác thực trực tiếp từ cơ sở dữ liệu Hệ thống Sự kiện Sinh viên (UniEvent).
          </p>
        </Card>
      ) : (
        <Card className="space-y-3 border-rose-200 bg-rose-50 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
          <h1 className="text-lg font-bold text-rose-900">Chứng nhận không hợp lệ</h1>
          <p className="text-sm text-rose-700">{error || 'Không tìm thấy mã chứng nhận trên hệ thống.'}</p>
        </Card>
      )}
    </div>
  );
}

import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Compass } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { getRoleHomePath, useAuthStore } from '@/store/authStore';

export function NotFoundPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);

  const portalPath = user ? getRoleHomePath(user.role) : '/login';

  const portalLabel =
    user?.role === 'Student'
      ? 'Về cổng sinh viên'
      : user?.role === 'TicketScanner'
        ? 'Về Trạm Soát Vé'
        : user?.role === 'EventManager'
          ? 'Về cổng Chủ nhiệm'
          : user?.role === 'Admin'
            ? 'Về trang quản trị'
            : 'Đăng nhập';

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center py-12 text-center">
      <Card className="w-full space-y-5 p-8">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
          <Compass className="h-8 w-8" />
        </div>

        <div className="space-y-1.5">
          <p className="text-sm font-bold uppercase tracking-widest text-brand-600 dark:text-brand-400">
            Lỗi 404
          </p>
          <h1 className="text-2xl font-extrabold text-[#181512] dark:text-white">
            Không tìm thấy trang yêu cầu
          </h1>
          <p className="text-sm text-[#7A7068] dark:text-[#9C9289]">
            Đường dẫn bạn truy cập không tồn tại, đã bị di chuyển hoặc sự kiện không còn khả dụng.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          <Button variant="outline" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-4 w-4" />
            Quay lại
          </Button>
          <Link to={portalPath}>
            <Button>
              <CalendarDays className="h-4 w-4" />
              {portalLabel}
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}

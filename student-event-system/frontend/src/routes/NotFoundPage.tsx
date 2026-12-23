import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeftOutlined, HomeOutlined } from '@ant-design/icons';
import { Button, Result, Space } from 'antd';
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
    <div className="mx-auto max-w-xl py-10">
      <Result
        status="404"
        title="404 — Không tìm thấy trang yêu cầu"
        subTitle="Đường dẫn bạn truy cập không tồn tại, đã bị di chuyển hoặc sự kiện không còn khả dụng."
        extra={
          <Space wrap>
            <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>
              Quay lại
            </Button>
            <Link to={portalPath}>
              <Button type="primary" icon={<HomeOutlined />}>
                {portalLabel}
              </Button>
            </Link>
          </Space>
        }
      />
    </div>
  );
}

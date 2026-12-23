import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Divider,
  Drawer,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Spin,
  Statistic,
  Switch,
  Table,
  Tag,
  Timeline,
  Typography,
  Upload,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { UploadFile } from 'antd/es/upload/interface';
import {
  DownloadOutlined,
  EditOutlined,
  FileExcelOutlined,
  InboxOutlined,
  LockOutlined,
  ReloadOutlined,
  SafetyOutlined,
  UnlockOutlined,
  UserAddOutlined,
} from '@ant-design/icons';
import { adminManagementApi } from '@/features/admin-management/api';
import {
  AdminFacultyItem,
  AdminUserItem,
  StudentImportResult,
  StudentImportRowError,
} from '@/features/admin-management/types';
import { authApi } from '@/features/auth/api';
import { ReputationLogItem } from '@/features/auth/types';
import { getRoleDisplayLabel, UserRole } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';
import { useDebounce } from '@/utils/useDebounce';

const { Text } = Typography;
const { Dragger } = Upload;

interface UserFormValues {
  role: UserRole;
  studentCode?: string;
  fullName: string;
  email?: string;
  password?: string;
  phoneNumber?: string;
  facultyId?: string;
  isActive: boolean;
}

interface ReputationFormValues {
  delta: number;
  unlockAccount: boolean;
  reason: string;
}

function getRoleTagColor(role: UserRole): string {
  switch (role) {
    case 'Admin':
      return 'red';
    case 'EventManager':
      return 'orange';
    case 'TicketScanner':
      return 'gold';
    default:
      return 'blue';
  }
}

export function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [faculties, setFaculties] = useState<AdminFacultyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  // Filters & Server-side Pagination
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [roleFilter, setRoleFilter] = useState<UserRole | undefined>(undefined);
  const [facultyFilter, setFacultyFilter] = useState<string | undefined>(undefined);
  const [statusFilter, setStatusFilter] = useState<'active' | 'inactive' | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Create / Edit User Drawer
  const [userDrawer, setUserDrawer] = useState<{ open: boolean; editing: AdminUserItem | null }>({
    open: false,
    editing: null,
  });
  const [savingUser, setSavingUser] = useState(false);
  const [userForm] = Form.useForm<UserFormValues>();
  const watchedRole = Form.useWatch('role', userForm) ?? 'Student';

  // Excel Import Modal
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<StudentImportResult | null>(null);

  // Reputation Drawer
  const [repTarget, setRepTarget] = useState<AdminUserItem | null>(null);
  const [repSaving, setRepSaving] = useState(false);
  const [repLogs, setRepLogs] = useState<ReputationLogItem[]>([]);
  const [repLogsLoading, setRepLogsLoading] = useState(false);
  const [repForm] = Form.useForm<ReputationFormValues>();

  useEffect(() => {
    adminManagementApi
      .listFaculties()
      .then(setFaculties)
      .catch(() => {});
  }, []);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminManagementApi.listUsers({
        search: debouncedSearch.trim() || undefined,
        role: roleFilter,
        facultyId: facultyFilter,
        isActive: statusFilter === undefined ? undefined : statusFilter === 'active',
        page,
        pageSize: 15,
      });
      setUsers(res.items);
      setTotalCount(res.totalCount);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được danh sách tài khoản.');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, roleFilter, facultyFilter, statusFilter, page]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const facultyOptions = useMemo(
    () => faculties.map((f) => ({ value: f.id, label: `${f.code} — ${f.name}` })),
    [faculties]
  );

  // --- Create / Edit User ---
  function openCreateDrawer() {
    userForm.resetFields();
    userForm.setFieldsValue({
      role: 'Student',
      studentCode: '',
      fullName: '',
      email: '',
      password: '',
      phoneNumber: '',
      facultyId: undefined,
      isActive: true,
    });
    setUserDrawer({ open: true, editing: null });
  }

  function openEditDrawer(u: AdminUserItem) {
    userForm.resetFields();
    userForm.setFieldsValue({
      role: u.role,
      studentCode: u.studentCode ?? '',
      fullName: u.fullName,
      email: u.email,
      phoneNumber: u.phoneNumber ?? '',
      facultyId: u.facultyId ?? undefined,
      isActive: u.isActive,
    });
    setUserDrawer({ open: true, editing: u });
  }

  async function handleSaveUser(values: UserFormValues) {
    setSavingUser(true);
    try {
      if (userDrawer.editing) {
        await adminManagementApi.updateUser(userDrawer.editing.id, {
          studentCode: values.studentCode?.trim() || null,
          fullName: values.fullName.trim(),
          phoneNumber: values.phoneNumber?.trim() || null,
          role: values.role,
          facultyId: values.facultyId || null,
          isActive: values.isActive,
        });
        toast.success('Cập nhật tài khoản thành công.');
      } else {
        await adminManagementApi.createUser({
          studentCode: values.studentCode?.trim() || null,
          email: (values.email ?? '').trim(),
          password: values.password ?? '',
          fullName: values.fullName.trim(),
          phoneNumber: values.phoneNumber?.trim() || null,
          role: values.role,
          facultyId: values.facultyId || null,
        });
        toast.success('Tạo tài khoản mới thành công.');
      }
      setUserDrawer({ open: false, editing: null });
      await loadUsers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lưu tài khoản thất bại.');
    } finally {
      setSavingUser(false);
    }
  }

  async function handleToggleUserStatus(u: AdminUserItem) {
    setBusyUserId(u.id);
    try {
      const nextActive = !u.isActive;
      await adminManagementApi.updateUserStatus(u.id, nextActive);
      toast.success(
        nextActive
          ? `Đã mở khóa tài khoản "${u.fullName}".`
          : `Đã khóa tài khoản "${u.fullName}" và thu hồi toàn bộ phiên đăng nhập.`
      );
      await loadUsers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể thay đổi trạng thái tài khoản.');
    } finally {
      setBusyUserId(null);
    }
  }

  // --- Excel Import ---
  async function handleDownloadTemplate() {
    try {
      await adminManagementApi.downloadStudentImportTemplate();
      toast.success('Đã tải xuống tệp Excel mẫu.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được tệp mẫu.');
    }
  }

  async function handleImportExcelSubmit() {
    if (!importFile) {
      toast.error('Vui lòng chọn tệp Excel (.xlsx).');
      return;
    }

    setImporting(true);
    try {
      const result = await adminManagementApi.importStudentsExcel(importFile);
      setImportResult(result);
      if (result.successCount > 0) {
        toast.success(`Nhập thành công ${result.successCount}/${result.totalRows} sinh viên.`);
        await loadUsers();
      } else {
        toast.warning('Không có dòng hợp lệ nào được nhập. Vui lòng kiểm tra bảng lỗi.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Nhập dữ liệu Excel thất bại.');
    } finally {
      setImporting(false);
    }
  }

  // --- Reputation Adjustment ---
  async function openReputationDrawer(u: AdminUserItem) {
    const isCurrentlyLocked = Boolean(u.lockedUntil && new Date(u.lockedUntil) > new Date());
    setRepTarget(u);
    repForm.resetFields();
    repForm.setFieldsValue({
      delta: 10,
      unlockAccount: isCurrentlyLocked,
      reason: '',
    });
    setRepLogs([]);
    setRepLogsLoading(true);
    try {
      const logs = await authApi.getReputationLogs(u.id);
      setRepLogs(logs);
    } catch {
      setRepLogs([]);
    } finally {
      setRepLogsLoading(false);
    }
  }

  async function handleAdjustReputation(values: ReputationFormValues) {
    if (!repTarget) return;
    setRepSaving(true);
    try {
      const updated = await adminManagementApi.adjustReputation(repTarget.id, {
        delta: values.delta,
        reason: values.reason.trim(),
        unlockAccount: Boolean(values.unlockAccount),
      });
      toast.success(
        `Đã điều chỉnh điểm uy tín của ${updated.fullName} thành ${updated.reputationScore}/100.`
      );
      setRepTarget(null);
      await loadUsers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể điều chỉnh điểm uy tín.');
    } finally {
      setRepSaving(false);
    }
  }

  const uploadFileList: UploadFile[] = importFile
    ? [{ uid: 'student-import-xlsx', name: importFile.name, status: 'done', size: importFile.size }]
    : [];

  const userColumns: ColumnsType<AdminUserItem> = [
    {
      title: 'Họ tên & Email',
      key: 'user',
      width: 240,
      render: (_, u) => (
        <div>
          <div className="font-semibold text-gray-900 dark:text-gray-100">{u.fullName}</div>
          <Text type="secondary" className="text-xs">
            {u.email}
          </Text>
        </div>
      ),
    },
    {
      title: 'MSSV / Mã NV',
      dataIndex: 'studentCode',
      key: 'studentCode',
      width: 135,
      render: (code?: string | null) =>
        code ? <Text code>{code}</Text> : <Text type="secondary">—</Text>,
    },
    {
      title: 'Vai trò gốc',
      dataIndex: 'role',
      key: 'role',
      width: 165,
      render: (role: UserRole) => <Tag color={getRoleTagColor(role)}>{getRoleDisplayLabel(role)}</Tag>,
    },
    {
      title: 'Khoa / Đơn vị',
      dataIndex: 'facultyName',
      key: 'facultyName',
      width: 190,
      render: (name?: string | null) =>
        name ? <span className="text-xs">{name}</span> : <Text type="secondary">—</Text>,
    },
    {
      title: 'Uy tín',
      key: 'reputation',
      width: 115,
      align: 'center',
      render: (_, u) => {
        if (u.role !== 'Student') return <Text type="secondary">—</Text>;
        const isRepLocked = Boolean(u.lockedUntil && new Date(u.lockedUntil) > new Date());
        const scoreColor =
          u.reputationScore >= 80
            ? 'text-green-600 dark:text-green-400'
            : u.reputationScore >= 55
              ? 'text-amber-600 dark:text-amber-400'
              : 'text-red-600 dark:text-red-400';
        return (
          <Space direction="vertical" size={2} align="center">
            <span className={`font-semibold tabular-nums ${scoreColor}`}>{u.reputationScore}/100</span>
            {isRepLocked && <Tag color="error">Khóa ĐK</Tag>}
          </Space>
        );
      },
    },
    {
      title: 'Trạng thái',
      key: 'isActive',
      width: 120,
      align: 'center',
      render: (_, u) => (
        <Tag color={u.isActive ? 'success' : 'error'}>{u.isActive ? 'Hoạt động' : 'Bị khóa'}</Tag>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 235,
      align: 'right',
      fixed: 'right',
      render: (_, u) => (
        <Space size="small">
          {u.role === 'Student' && (
            <Button
              size="small"
              icon={<SafetyOutlined aria-hidden="true" />}
              onClick={() => void openReputationDrawer(u)}
            >
              Uy tín
            </Button>
          )}
          <Button
            size="small"
            icon={<EditOutlined aria-hidden="true" />}
            onClick={() => openEditDrawer(u)}
          >
            Sửa
          </Button>
          <Popconfirm
            title={u.isActive ? 'Khóa tài khoản này?' : 'Mở khóa tài khoản này?'}
            description={
              u.isActive
                ? `Khóa "${u.fullName}" sẽ lập tức thu hồi toàn bộ phiên đăng nhập đang hoạt động.`
                : `Cho phép "${u.fullName}" đăng nhập lại hệ thống.`
            }
            okText={u.isActive ? 'Khóa ngay' : 'Mở khóa'}
            okButtonProps={{ danger: u.isActive }}
            cancelText="Hủy"
            onConfirm={() => handleToggleUserStatus(u)}
          >
            <Button
              size="small"
              danger={u.isActive}
              loading={busyUserId === u.id}
              icon={
                u.isActive ? (
                  <LockOutlined aria-hidden="true" />
                ) : (
                  <UnlockOutlined aria-hidden="true" />
                )
              }
            >
              {u.isActive ? 'Khóa' : 'Mở'}
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const importErrorColumns: ColumnsType<StudentImportRowError> = [
    {
      title: 'Dòng',
      dataIndex: 'rowNumber',
      key: 'rowNumber',
      width: 72,
      render: (num: number) => <Text code>#{num}</Text>,
    },
    {
      title: 'MSSV',
      dataIndex: 'studentCode',
      key: 'studentCode',
      width: 120,
      render: (v?: string | null) => (v ? <Text code>{v}</Text> : '—'),
    },
    {
      title: 'Email',
      dataIndex: 'email',
      key: 'email',
      width: 185,
      render: (v?: string | null) => v || '—',
    },
    {
      title: 'Nguyên nhân lỗi',
      dataIndex: 'reason',
      key: 'reason',
      render: (reason: string) => <Text type="danger">{reason}</Text>,
    },
  ];

  const isRepTargetLocked = Boolean(
    repTarget?.lockedUntil && new Date(repTarget.lockedUntil) > new Date()
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="m-0 text-xl font-bold text-gray-900 dark:text-gray-100">
            Quản lý Tài khoản 4 Vai trò DNU
          </h1>
          <Text type="secondary" className="text-sm">
            Quản trị tài khoản Quản trị viên CTSV, Chủ nhiệm Sự kiện, Người Soát Vé và Sinh viên DNU; hỗ trợ nhập danh sách từ Excel.
          </Text>
        </div>
        <Space wrap>
          <Button
            icon={<FileExcelOutlined aria-hidden="true" />}
            onClick={() => {
              setImportFile(null);
              setImportResult(null);
              setImportModalOpen(true);
            }}
          >
            Nhập Excel Sinh viên
          </Button>
          <Button
            type="primary"
            icon={<UserAddOutlined aria-hidden="true" />}
            onClick={openCreateDrawer}
          >
            Tạo tài khoản
          </Button>
        </Space>
      </div>

      {/* Event-Scoped Permission Architecture Reminder */}
      <Alert
        type="info"
        showIcon
        message="Nguyên tắc phân quyền theo từng sự kiện"
        description={
          <span>
            Vai trò gốc tại đây chỉ xác định cổng làm việc mặc định. Để giao quyền{' '}
            <strong>Chủ nhiệm, Soát vé, Lễ tân VIP hay Trợ lý</strong> cho từng sự kiện cụ thể (cô lập,
            không ảnh hưởng sự kiện khác), vui lòng cấu hình trong mục{' '}
            <strong>[Phân quyền Sự kiện]</strong> của sự kiện đó.
          </span>
        }
      />

      {/* Filter Bar */}
      <Card size="small">
        <Row gutter={[12, 12]} align="middle">
          <Col xs={24} md={12} lg={8}>
            <Input.Search
              allowClear
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm theo MSSV / Mã NV, Họ tên hoặc Email..."
            />
          </Col>
          <Col xs={24} sm={8} lg={5}>
            <Select<UserRole>
              allowClear
              className="w-full"
              placeholder="Tất cả 4 vai trò"
              value={roleFilter}
              onChange={(val) => {
                setRoleFilter(val);
                setPage(1);
              }}
              options={[
                { value: 'Admin', label: 'Quản trị viên (CTSV)' },
                { value: 'EventManager', label: 'Chủ nhiệm Sự kiện' },
                { value: 'TicketScanner', label: 'Người Soát Vé' },
                { value: 'Student', label: 'Sinh viên DNU' },
              ]}
            />
          </Col>
          <Col xs={24} sm={8} lg={6}>
            <Select<string>
              allowClear
              showSearch
              optionFilterProp="label"
              className="w-full"
              placeholder="Tất cả Khoa / Đơn vị"
              value={facultyFilter}
              onChange={(val) => {
                setFacultyFilter(val);
                setPage(1);
              }}
              options={facultyOptions}
            />
          </Col>
          <Col xs={24} sm={8} lg={5}>
            <div className="flex items-center gap-2">
              <Select<'active' | 'inactive'>
                allowClear
                className="w-full"
                placeholder="Tất cả trạng thái"
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(val);
                  setPage(1);
                }}
                options={[
                  { value: 'active', label: 'Đang hoạt động' },
                  { value: 'inactive', label: 'Đã khóa' },
                ]}
              />
              <Button
                icon={<ReloadOutlined aria-hidden="true" />}
                onClick={() => void loadUsers()}
                loading={loading}
                aria-label="Làm mới danh sách tài khoản"
              />
            </div>
          </Col>
        </Row>
      </Card>

      {/* Main Users Table */}
      <Card styles={{ body: { padding: 0 } }}>
        <Table<AdminUserItem>
          rowKey="id"
          loading={loading}
          columns={userColumns}
          dataSource={users}
          scroll={{ x: 1080 }}
          pagination={{
            current: page,
            pageSize: 15,
            total: totalCount,
            showSizeChanger: false,
            showTotal: (total, range) => `${range[0]}–${range[1]} / ${total} tài khoản`,
            onChange: (nextPage) => setPage(nextPage),
          }}
          locale={{
            emptyText: (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không tìm thấy tài khoản nào phù hợp." />
            ),
          }}
        />
      </Card>

      {/* Create / Edit User Drawer */}
      <Drawer
        open={userDrawer.open}
        title={userDrawer.editing ? 'Cập nhật tài khoản' : 'Tạo tài khoản mới'}
        width={520}
        onClose={() => {
          if (!savingUser) setUserDrawer({ open: false, editing: null });
        }}
        destroyOnClose
        extra={
          <Space>
            <Button
              disabled={savingUser}
              onClick={() => setUserDrawer({ open: false, editing: null })}
            >
              Đóng
            </Button>
            <Button type="primary" loading={savingUser} onClick={() => userForm.submit()}>
              Lưu tài khoản
            </Button>
          </Space>
        }
      >
        <Alert
          type="info"
          showIcon
          className="mb-4"
          message="Vai trò gốc xác định cổng mặc định; quyền chi tiết trên từng sự kiện được cấu hình riêng trong [Phân quyền Sự kiện]."
        />

        <Form<UserFormValues>
          form={userForm}
          layout="vertical"
          requiredMark="optional"
          onFinish={(values) => void handleSaveUser(values)}
        >
          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="role"
                label="Vai trò gốc"
                rules={[{ required: true, message: 'Vui lòng chọn vai trò.' }]}
              >
                <Select<UserRole>
                  options={[
                    { value: 'Student', label: 'Sinh viên DNU' },
                    { value: 'TicketScanner', label: 'Người Soát Vé' },
                    { value: 'EventManager', label: 'Chủ nhiệm Sự kiện' },
                    { value: 'Admin', label: 'Quản trị viên CTSV' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="studentCode"
                label="MSSV / Mã nhân sự"
                rules={
                  watchedRole === 'Student'
                    ? [{ required: true, whitespace: true, message: 'Sinh viên bắt buộc có MSSV.' }]
                    : []
                }
              >
                <Input placeholder={watchedRole === 'Student' ? '1671020099' : 'NV202603'} />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="fullName"
            label="Họ và tên"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập họ và tên.' }]}
          >
            <Input placeholder="Nguyễn Văn A" />
          </Form.Item>

          {!userDrawer.editing ? (
            <Row gutter={12}>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="email"
                  label="Email DNU"
                  rules={[
                    { required: true, message: 'Vui lòng nhập email.' },
                    { type: 'email', message: 'Email không đúng định dạng.' },
                  ]}
                >
                  <Input placeholder="user@dainam.edu.vn" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="password"
                  label="Mật khẩu ban đầu"
                  rules={[
                    { required: true, message: 'Vui lòng nhập mật khẩu.' },
                    { min: 8, message: 'Mật khẩu tối thiểu 8 ký tự.' },
                  ]}
                >
                  <Input.Password placeholder="Tối thiểu 8 ký tự" />
                </Form.Item>
              </Col>
            </Row>
          ) : (
            <Form.Item label="Email DNU">
              <Input value={userDrawer.editing.email} disabled />
            </Form.Item>
          )}

          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item name="phoneNumber" label="Số điện thoại">
                <Input placeholder="09xxxxxxxx" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="facultyId" label="Khoa / Đơn vị trực thuộc">
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  placeholder="Chọn Khoa / Đơn vị"
                  options={facultyOptions}
                />
              </Form.Item>
            </Col>
          </Row>

          {userDrawer.editing && (
            <Form.Item name="isActive" label="Trạng thái tài khoản" valuePropName="checked">
              <Switch checkedChildren="Đang hoạt động" unCheckedChildren="Đã khóa" />
            </Form.Item>
          )}
        </Form>
      </Drawer>

      {/* Import Students Excel Modal */}
      <Modal
        open={importModalOpen}
        title="Nhập danh sách Sinh viên từ Excel (.xlsx)"
        width={700}
        onCancel={() => {
          if (!importing) setImportModalOpen(false);
        }}
        footer={[
          <Button key="close" disabled={importing} onClick={() => setImportModalOpen(false)}>
            Đóng
          </Button>,
          <Button
            key="import"
            type="primary"
            loading={importing}
            disabled={!importFile}
            onClick={() => void handleImportExcelSubmit()}
          >
            Bắt đầu nhập dữ liệu
          </Button>,
        ]}
        destroyOnClose
      >
        <div className="mt-3 space-y-4">
          <Alert
            type="info"
            showIcon
            message="Cấu trúc cột bắt buộc của tệp Excel (.xlsx)"
            description={
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                <Text code className="text-xs">
                  StudentCode, FullName, Email, FacultyCode, PhoneNumber, InitialPassword
                </Text>
                <Button
                  size="small"
                  icon={<DownloadOutlined aria-hidden="true" />}
                  onClick={() => void handleDownloadTemplate()}
                >
                  Tải tệp mẫu .xlsx
                </Button>
              </div>
            }
          />

          <Dragger
            accept=".xlsx"
            maxCount={1}
            fileList={uploadFileList}
            beforeUpload={(file) => {
              setImportFile(file);
              setImportResult(null);
              return false;
            }}
            onRemove={() => {
              setImportFile(null);
              setImportResult(null);
            }}
          >
            <p className="ant-upload-drag-icon">
              <InboxOutlined aria-hidden="true" />
            </p>
            <p className="ant-upload-text">Nhấn hoặc kéo thả tệp danh sách sinh viên (.xlsx) vào đây</p>
            <p className="ant-upload-hint">Chỉ hỗ trợ định dạng Microsoft Excel .xlsx, dung lượng tối đa 5MB.</p>
          </Dragger>

          {importResult && (
            <div className="space-y-3 pt-2">
              <Divider className="my-2">Kết quả nhập dữ liệu</Divider>
              <Row gutter={12}>
                <Col span={8}>
                  <Card size="small">
                    <Statistic title="Tổng số dòng" value={importResult.totalRows} />
                  </Card>
                </Col>
                <Col span={8}>
                  <Card size="small">
                    <Statistic
                      title="Thành công"
                      value={importResult.successCount}
                      valueStyle={{ color: '#16A34A' }}
                    />
                  </Card>
                </Col>
                <Col span={8}>
                  <Card size="small">
                    <Statistic
                      title="Lỗi bị bỏ qua"
                      value={importResult.failureCount}
                      valueStyle={{ color: importResult.failureCount > 0 ? '#DC2626' : undefined }}
                    />
                  </Card>
                </Col>
              </Row>

              {importResult.errors.length > 0 && (
                <Table<StudentImportRowError>
                  rowKey={(r, idx) => `${r.rowNumber}-${idx ?? 0}`}
                  size="small"
                  columns={importErrorColumns}
                  dataSource={importResult.errors}
                  pagination={false}
                  scroll={{ y: 240 }}
                />
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* Adjust Reputation Drawer */}
      <Drawer
        open={Boolean(repTarget)}
        title={
          repTarget
            ? `Điều chỉnh Điểm Uy tín — ${repTarget.fullName}`
            : 'Điều chỉnh Điểm Uy tín'
        }
        width={520}
        onClose={() => {
          if (!repSaving) setRepTarget(null);
        }}
        destroyOnClose
        extra={
          <Space>
            <Button disabled={repSaving} onClick={() => setRepTarget(null)}>
              Đóng
            </Button>
            <Button type="primary" loading={repSaving} onClick={() => repForm.submit()}>
              Xác nhận điều chỉnh
            </Button>
          </Space>
        }
      >
        {repTarget && (
          <div className="space-y-4">
            <Card size="small">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Statistic
                  title={`Sinh viên: ${repTarget.studentCode || repTarget.email}`}
                  value={repTarget.reputationScore}
                  suffix="/ 100"
                />
                {isRepTargetLocked ? (
                  <Tag color="error">
                    Khóa đăng ký đến {formatDateTime(repTarget.lockedUntil!)}
                  </Tag>
                ) : (
                  <Tag color="success">Không bị khóa đăng ký</Tag>
                )}
              </div>
            </Card>

            <Form<ReputationFormValues>
              form={repForm}
              layout="vertical"
              requiredMark="optional"
              onFinish={(values) => void handleAdjustReputation(values)}
            >
              <Row gutter={12} align="bottom">
                <Col xs={24} sm={12}>
                  <Form.Item
                    name="delta"
                    label="Điểm cộng / trừ (-100 đến +100)"
                    rules={[
                      { required: true, message: 'Vui lòng nhập điểm điều chỉnh.' },
                      {
                        validator: (_, val: number | null | undefined) => {
                          if (
                            typeof val !== 'number' ||
                            !Number.isInteger(val) ||
                            val === 0 ||
                            val < -100 ||
                            val > 100
                          ) {
                            return Promise.reject(
                              new Error('Phải là số nguyên khác 0 trong khoảng -100 đến +100.')
                            );
                          }
                          return Promise.resolve();
                        },
                      },
                    ]}
                  >
                    <InputNumber min={-100} max={100} className="w-full" />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item name="unlockAccount" valuePropName="checked">
                    <Checkbox>Gỡ khóa quyền đăng ký ngay</Checkbox>
                  </Form.Item>
                </Col>
              </Row>

              <Form.Item
                name="reason"
                label="Lý do điều chỉnh"
                rules={[
                  { required: true, whitespace: true, message: 'Vui lòng nhập lý do điều chỉnh.' },
                  { min: 5, message: 'Lý do cần tối thiểu 5 ký tự.' },
                ]}
              >
                <Input.TextArea
                  rows={3}
                  maxLength={500}
                  showCount
                  placeholder="VD: Cộng bù điểm do lỗi hệ thống quét QR hoặc xử lý kỷ luật bổ sung..."
                />
              </Form.Item>
            </Form>

            <Divider orientation="left" className="my-2 text-xs">
              Lịch sử biến động uy tín gần đây
            </Divider>

            {repLogsLoading ? (
              <div className="py-6 text-center">
                <Spin tip="Đang tải sổ cái uy tín..." />
              </div>
            ) : repLogs.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Chưa có biến động điểm uy tín nào."
              />
            ) : (
              <Timeline
                items={repLogs.slice(0, 10).map((log) => ({
                  key: log.id,
                  color:
                    log.reasonType === 'AppealRefund'
                      ? 'orange'
                      : log.delta >= 0
                        ? 'green'
                        : 'red',
                  children: (
                    <div className="space-y-0.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Space size={6}>
                          <Tag color={log.delta >= 0 ? 'success' : 'error'} className="m-0 tabular-nums">
                            {log.delta >= 0 ? `+${log.delta}` : log.delta}
                          </Tag>
                          <Text strong className="tabular-nums">
                            → {log.scoreAfter}/100
                          </Text>
                        </Space>
                        <Text type="secondary" className="text-[11px] tabular-nums">
                          {formatDateTime(log.createdAt)}
                        </Text>
                      </div>
                      <div className="text-gray-700 dark:text-gray-300">{log.note}</div>
                      {log.eventTitle && (
                        <Text type="secondary" className="text-[11px]">
                          Sự kiện: {log.eventTitle}
                        </Text>
                      )}
                    </div>
                  ),
                }))}
              />
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}

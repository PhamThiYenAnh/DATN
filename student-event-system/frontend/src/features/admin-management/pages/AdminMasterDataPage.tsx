import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  DatePicker,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  BankOutlined,
  CalendarOutlined,
  DeleteOutlined,
  EditOutlined,
  LockOutlined,
  PlusOutlined,
  ReloadOutlined,
  TrophyOutlined,
  UnlockOutlined,
} from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import { adminManagementApi } from '@/features/admin-management/api';
import {
  AdminDrlCategoryItem,
  AdminFacultyItem,
  AdminSemesterItem,
} from '@/features/admin-management/types';
import { toast } from '@/store/toastStore';

const { Text } = Typography;
const { RangePicker } = DatePicker;

type TabKey = 'semesters' | 'faculties' | 'drlCategories';

interface SemesterFormValues {
  code: string;
  name: string;
  dateRange: [Dayjs, Dayjs];
  isCurrent?: boolean;
}

interface FacultyFormValues {
  code: string;
  name: string;
  contactEmail?: string;
  description?: string;
  isActive: boolean;
}

interface DrlFormValues {
  code: string;
  name: string;
  maxPoints: number;
  description?: string;
}

function formatShortDate(iso: string): string {
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium' }).format(new Date(iso));
}

export function AdminMasterDataPage() {
  const [activeTab, setActiveTab] = useState<TabKey>('semesters');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [facultySearch, setFacultySearch] = useState('');

  const [semesters, setSemesters] = useState<AdminSemesterItem[]>([]);
  const [faculties, setFaculties] = useState<AdminFacultyItem[]>([]);
  const [drlCategories, setDrlCategories] = useState<AdminDrlCategoryItem[]>([]);

  // Forms
  const [semesterForm] = Form.useForm<SemesterFormValues>();
  const [facultyForm] = Form.useForm<FacultyFormValues>();
  const [drlForm] = Form.useForm<DrlFormValues>();

  // Modal states
  const [semesterModal, setSemesterModal] = useState<{ open: boolean; editing: AdminSemesterItem | null }>({
    open: false,
    editing: null,
  });
  const [facultyModal, setFacultyModal] = useState<{ open: boolean; editing: AdminFacultyItem | null }>({
    open: false,
    editing: null,
  });
  const [drlModal, setDrlModal] = useState<{ open: boolean; editing: AdminDrlCategoryItem | null }>({
    open: false,
    editing: null,
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sems, facs, drls] = await Promise.all([
        adminManagementApi.listSemesters(),
        adminManagementApi.listFaculties(),
        adminManagementApi.listDrlCategories(),
      ]);
      setSemesters(sems);
      setFaculties(facs);
      setDrlCategories(drls);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được dữ liệu danh mục.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // --- Semesters ---
  function openCreateSemester() {
    const start = dayjs();
    const end = start.add(150, 'day');
    semesterForm.resetFields();
    semesterForm.setFieldsValue({
      code: '',
      name: '',
      dateRange: [start, end],
      isCurrent: false,
    });
    setSemesterModal({ open: true, editing: null });
  }

  function openEditSemester(item: AdminSemesterItem) {
    semesterForm.resetFields();
    semesterForm.setFieldsValue({
      code: item.code,
      name: item.name,
      dateRange: [dayjs(item.startDate), dayjs(item.endDate)],
      isCurrent: item.isCurrent,
    });
    setSemesterModal({ open: true, editing: item });
  }

  async function handleSaveSemester(values: SemesterFormValues) {
    setSaving(true);
    try {
      const [start, end] = values.dateRange;
      const startIso = new Date(`${start.format('YYYY-MM-DD')}T00:00:00Z`).toISOString();
      const endIso = new Date(`${end.format('YYYY-MM-DD')}T23:59:59Z`).toISOString();

      if (semesterModal.editing) {
        await adminManagementApi.updateSemester(semesterModal.editing.id, {
          code: values.code.trim(),
          name: values.name.trim(),
          startDate: startIso,
          endDate: endIso,
        });
        toast.success('Cập nhật học kỳ thành công.');
      } else {
        await adminManagementApi.createSemester({
          code: values.code.trim(),
          name: values.name.trim(),
          startDate: startIso,
          endDate: endIso,
          isCurrent: Boolean(values.isCurrent),
        });
        toast.success('Tạo học kỳ mới thành công.');
      }
      setSemesterModal({ open: false, editing: null });
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lưu học kỳ thất bại.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSetCurrentSemester(item: AdminSemesterItem) {
    if (item.isCurrent) return;
    setBusyKey(`sem-cur:${item.id}`);
    try {
      await adminManagementApi.setCurrentSemester(item.id);
      toast.success(`Đã đặt "${item.name}" làm học kỳ hiện tại.`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể đặt học kỳ hiện tại.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleSemesterLock(item: AdminSemesterItem) {
    setBusyKey(`sem-lock:${item.id}`);
    try {
      await adminManagementApi.toggleSemesterLock(item.id, !item.isLocked);
      toast.success(
        !item.isLocked ? `Đã chốt sổ ĐRL "${item.code}".` : `Đã mở khóa sổ ĐRL "${item.code}".`
      );
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể thay đổi trạng thái khóa sổ.');
    } finally {
      setBusyKey(null);
    }
  }

  // --- Faculties ---
  function openCreateFaculty() {
    facultyForm.resetFields();
    facultyForm.setFieldsValue({
      code: '',
      name: '',
      contactEmail: '',
      description: '',
      isActive: true,
    });
    setFacultyModal({ open: true, editing: null });
  }

  function openEditFaculty(item: AdminFacultyItem) {
    facultyForm.resetFields();
    facultyForm.setFieldsValue({
      code: item.code,
      name: item.name,
      contactEmail: item.contactEmail ?? '',
      description: item.description ?? '',
      isActive: item.isActive,
    });
    setFacultyModal({ open: true, editing: item });
  }

  async function handleSaveFaculty(values: FacultyFormValues) {
    setSaving(true);
    try {
      const payload = {
        code: values.code.trim(),
        name: values.name.trim(),
        description: values.description?.trim() || null,
        contactEmail: values.contactEmail?.trim() || null,
        isActive: values.isActive,
      };
      if (facultyModal.editing) {
        await adminManagementApi.updateFaculty(facultyModal.editing.id, payload);
        toast.success('Cập nhật Khoa / Đơn vị thành công.');
      } else {
        await adminManagementApi.createFaculty(payload);
        toast.success('Tạo Khoa / Đơn vị mới thành công.');
      }
      setFacultyModal({ open: false, editing: null });
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lưu Khoa / Đơn vị thất bại.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleFacultyStatus(item: AdminFacultyItem) {
    setBusyKey(`fac-status:${item.id}`);
    try {
      await adminManagementApi.toggleFacultyStatus(item.id, !item.isActive);
      toast.success(!item.isActive ? `Đã mở hoạt động "${item.name}".` : `Đã tạm khóa "${item.name}".`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể đổi trạng thái Khoa / Đơn vị.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeleteFaculty(item: AdminFacultyItem) {
    setBusyKey(`fac-del:${item.id}`);
    try {
      await adminManagementApi.deleteFaculty(item.id);
      toast.success(`Đã xóa Khoa / Đơn vị "${item.name}".`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể xóa mục này.');
    } finally {
      setBusyKey(null);
    }
  }

  // --- DRL Categories ---
  function openCreateDrl() {
    drlForm.resetFields();
    drlForm.setFieldsValue({
      code: '',
      name: '',
      description: '',
      maxPoints: 20,
    });
    setDrlModal({ open: true, editing: null });
  }

  function openEditDrl(item: AdminDrlCategoryItem) {
    drlForm.resetFields();
    drlForm.setFieldsValue({
      code: item.code,
      name: item.name,
      description: item.description ?? '',
      maxPoints: item.maxPoints,
    });
    setDrlModal({ open: true, editing: item });
  }

  async function handleSaveDrl(values: DrlFormValues) {
    setSaving(true);
    try {
      const payload = {
        code: values.code.trim(),
        name: values.name.trim(),
        description: values.description?.trim() || null,
        maxPoints: Number(values.maxPoints),
      };
      if (drlModal.editing) {
        await adminManagementApi.updateDrlCategory(drlModal.editing.id, payload);
        toast.success('Cập nhật tiêu chí ĐRL thành công.');
      } else {
        await adminManagementApi.createDrlCategory(payload);
        toast.success('Tạo tiêu chí ĐRL mới thành công.');
      }
      setDrlModal({ open: false, editing: null });
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lưu tiêu chí ĐRL thất bại.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteDrl(item: AdminDrlCategoryItem) {
    setBusyKey(`drl-del:${item.id}`);
    try {
      await adminManagementApi.deleteDrlCategory(item.id);
      toast.success(`Đã xóa tiêu chí "${item.name}".`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể xóa mục này.');
    } finally {
      setBusyKey(null);
    }
  }

  const filteredFaculties = useMemo(() => {
    const q = facultySearch.trim().toLowerCase();
    if (!q) return faculties;
    return faculties.filter(
      (f) =>
        f.code.toLowerCase().includes(q) ||
        f.name.toLowerCase().includes(q) ||
        (f.contactEmail?.toLowerCase().includes(q) ?? false)
    );
  }, [faculties, facultySearch]);

  const totalMaxDrl = useMemo(
    () => drlCategories.reduce((sum, c) => sum + c.maxPoints, 0),
    [drlCategories]
  );

  // --- Columns ---
  const semesterColumns: ColumnsType<AdminSemesterItem> = [
    {
      title: 'Mã học kỳ',
      dataIndex: 'code',
      key: 'code',
      width: 170,
      render: (code: string) => <Tag color="orange">{code}</Tag>,
    },
    {
      title: 'Tên học kỳ & Thời gian áp dụng',
      key: 'name',
      render: (_, record) => (
        <div>
          <div className="font-semibold text-gray-900 dark:text-gray-100">{record.name}</div>
          <Text type="secondary" className="text-xs tabular-nums">
            {formatShortDate(record.startDate)} — {formatShortDate(record.endDate)}
          </Text>
        </div>
      ),
    },
    {
      title: 'Học kỳ hiện tại',
      key: 'isCurrent',
      width: 155,
      align: 'center',
      render: (_, record) => (
        <Tooltip
          title={
            record.isCurrent
              ? 'Đang là học kỳ mặc định của hệ thống'
              : 'Bật để chuyển học kỳ này làm học kỳ hiện tại'
          }
        >
          <Switch
            checked={record.isCurrent}
            disabled={record.isCurrent}
            loading={busyKey === `sem-cur:${record.id}`}
            checkedChildren="Hiện tại"
            unCheckedChildren="Đặt"
            onChange={(checked) => {
              if (checked) void handleSetCurrentSemester(record);
            }}
          />
        </Tooltip>
      ),
    },
    {
      title: 'Sổ Điểm rèn luyện',
      key: 'isLocked',
      width: 155,
      render: (_, record) =>
        record.isLocked ? (
          <Tag color="warning" icon={<LockOutlined aria-hidden="true" />}>
            Đã chốt sổ
          </Tag>
        ) : (
          <Tag color="success" icon={<UnlockOutlined aria-hidden="true" />}>
            Đang mở
          </Tag>
        ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 210,
      align: 'right',
      render: (_, record) => (
        <Space size="small">
          <Popconfirm
            title={record.isLocked ? 'Mở khóa sổ ĐRL?' : 'Chốt sổ ĐRL học kỳ này?'}
            description={
              record.isLocked
                ? `Mở lại sổ ĐRL của học kỳ "${record.code}" để tiếp tục ghi nhận điểm.`
                : `Sau khi chốt sổ "${record.code}", hệ thống sẽ khóa cập nhật điểm ĐRL của học kỳ này.`
            }
            okText={record.isLocked ? 'Mở sổ' : 'Chốt sổ'}
            cancelText="Hủy"
            onConfirm={() => handleToggleSemesterLock(record)}
          >
            <Button
              size="small"
              loading={busyKey === `sem-lock:${record.id}`}
              icon={
                record.isLocked ? (
                  <UnlockOutlined aria-hidden="true" />
                ) : (
                  <LockOutlined aria-hidden="true" />
                )
              }
            >
              {record.isLocked ? 'Mở sổ' : 'Chốt sổ'}
            </Button>
          </Popconfirm>
          <Button
            size="small"
            icon={<EditOutlined aria-hidden="true" />}
            onClick={() => openEditSemester(record)}
          >
            Sửa
          </Button>
        </Space>
      ),
    },
  ];

  const facultyColumns: ColumnsType<AdminFacultyItem> = [
    {
      title: 'Mã đơn vị',
      dataIndex: 'code',
      key: 'code',
      width: 130,
      render: (code: string) => <Tag color="orange">{code}</Tag>,
    },
    {
      title: 'Tên Khoa / Viện / Phòng ban',
      key: 'name',
      render: (_, record) => (
        <div>
          <div className="font-semibold text-gray-900 dark:text-gray-100">{record.name}</div>
          <Text type="secondary" className="text-xs">
            {[record.contactEmail, record.description].filter(Boolean).join(' · ') || '—'}
          </Text>
        </div>
      ),
    },
    {
      title: 'Trạng thái',
      key: 'isActive',
      width: 150,
      align: 'center',
      render: (_, record) => (
        <Switch
          checked={record.isActive}
          loading={busyKey === `fac-status:${record.id}`}
          checkedChildren="Hoạt động"
          unCheckedChildren="Tạm khóa"
          onChange={() => void handleToggleFacultyStatus(record)}
        />
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 165,
      align: 'right',
      render: (_, record) => (
        <Space size="small">
          <Button
            size="small"
            icon={<EditOutlined aria-hidden="true" />}
            onClick={() => openEditFaculty(record)}
          >
            Sửa
          </Button>
          <Popconfirm
            title="Xác nhận xóa Khoa / Đơn vị?"
            description={`Xóa "${record.name}". Hệ thống sẽ chặn nếu đơn vị đang có sự kiện hoặc sinh viên.`}
            okText="Xóa ngay"
            okButtonProps={{ danger: true }}
            cancelText="Hủy"
            onConfirm={() => handleDeleteFaculty(record)}
          >
            <Button
              size="small"
              danger
              loading={busyKey === `fac-del:${record.id}`}
              icon={<DeleteOutlined aria-hidden="true" />}
            >
              Xóa
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const drlColumns: ColumnsType<AdminDrlCategoryItem> = [
    {
      title: 'Mã tiêu chí',
      dataIndex: 'code',
      key: 'code',
      width: 130,
      render: (code: string) => <Tag color="orange">{code}</Tag>,
    },
    {
      title: 'Tên tiêu chí & Diễn giải',
      key: 'name',
      render: (_, record) => (
        <div>
          <div className="font-semibold text-gray-900 dark:text-gray-100">{record.name}</div>
          {record.description && (
            <Text type="secondary" className="text-xs">
              {record.description}
            </Text>
          )}
        </div>
      ),
    },
    {
      title: 'Trần điểm tối đa',
      dataIndex: 'maxPoints',
      key: 'maxPoints',
      width: 160,
      align: 'right',
      render: (pts: number) => (
        <Tag color="blue" className="tabular-nums font-semibold">
          {pts} điểm
        </Tag>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 165,
      align: 'right',
      render: (_, record) => (
        <Space size="small">
          <Button
            size="small"
            icon={<EditOutlined aria-hidden="true" />}
            onClick={() => openEditDrl(record)}
          >
            Sửa
          </Button>
          <Popconfirm
            title="Xác nhận xóa tiêu chí ĐRL?"
            description={`Xóa "${record.name}". Hệ thống sẽ chặn nếu tiêu chí đang gắn với sự kiện.`}
            okText="Xóa ngay"
            okButtonProps={{ danger: true }}
            cancelText="Hủy"
            onConfirm={() => handleDeleteDrl(record)}
          >
            <Button
              size="small"
              danger
              loading={busyKey === `drl-del:${record.id}`}
              icon={<DeleteOutlined aria-hidden="true" />}
            >
              Xóa
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="m-0 text-xl font-bold text-gray-900 dark:text-gray-100">
            Quản trị Danh mục Hệ thống
          </h1>
          <Text type="secondary" className="text-sm">
            Cấu hình Học kỳ chốt sổ ĐRL, danh sách Khoa / Viện / Phòng ban DNU và bộ tiêu chí Điểm rèn luyện.
          </Text>
        </div>
        <Button
          icon={<ReloadOutlined aria-hidden="true" />}
          onClick={() => void loadAll()}
          loading={loading}
        >
          Làm mới
        </Button>
      </div>

      <Card styles={{ body: { paddingTop: 8 } }}>
        <Tabs
          activeKey={activeTab}
          onChange={(key) => setActiveTab(key as TabKey)}
          items={[
            {
              key: 'semesters',
              label: (
                <Space size={6}>
                  <CalendarOutlined aria-hidden="true" />
                  <span>Học kỳ</span>
                  <Badge count={semesters.length} showZero color="#F36F21" />
                </Space>
              ),
              children: (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Text type="secondary" className="text-xs">
                      Bật công tắc để chọn học kỳ hiện hành; chốt sổ ĐRL khi kết thúc kỳ xét điểm.
                    </Text>
                    <Button
                      type="primary"
                      icon={<PlusOutlined aria-hidden="true" />}
                      onClick={openCreateSemester}
                    >
                      Thêm học kỳ
                    </Button>
                  </div>
                  <Table<AdminSemesterItem>
                    rowKey="id"
                    loading={loading}
                    columns={semesterColumns}
                    dataSource={semesters}
                    pagination={false}
                    scroll={{ x: 760 }}
                    locale={{
                      emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có học kỳ nào." />,
                    }}
                  />
                </div>
              ),
            },
            {
              key: 'faculties',
              label: (
                <Space size={6}>
                  <BankOutlined aria-hidden="true" />
                  <span>Khoa / Phòng ban</span>
                  <Badge count={faculties.length} showZero color="#64748B" />
                </Space>
              ),
              children: (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Input.Search
                      allowClear
                      value={facultySearch}
                      onChange={(e) => setFacultySearch(e.target.value)}
                      placeholder="Tìm theo mã, tên Khoa / Phòng ban hoặc email..."
                      className="max-w-sm"
                    />
                    <Button
                      type="primary"
                      icon={<PlusOutlined aria-hidden="true" />}
                      onClick={openCreateFaculty}
                    >
                      Thêm Khoa / Đơn vị
                    </Button>
                  </div>
                  <Table<AdminFacultyItem>
                    rowKey="id"
                    loading={loading}
                    columns={facultyColumns}
                    dataSource={filteredFaculties}
                    pagination={{ pageSize: 12, hideOnSinglePage: true }}
                    scroll={{ x: 680 }}
                    locale={{
                      emptyText: (
                        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có Khoa / Đơn vị phù hợp." />
                      ),
                    }}
                  />
                </div>
              ),
            },
            {
              key: 'drlCategories',
              label: (
                <Space size={6}>
                  <TrophyOutlined aria-hidden="true" />
                  <span>Tiêu chí Điểm rèn luyện</span>
                  <Badge count={drlCategories.length} showZero color="#0284C7" />
                </Space>
              ),
              children: (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Text type="secondary" className="text-xs">
                      Tổng trần các tiêu chí hiện tại:{' '}
                      <Text strong className="tabular-nums">
                        {totalMaxDrl} điểm
                      </Text>
                    </Text>
                    <Button
                      type="primary"
                      icon={<PlusOutlined aria-hidden="true" />}
                      onClick={openCreateDrl}
                    >
                      Thêm Tiêu chí ĐRL
                    </Button>
                  </div>
                  <Table<AdminDrlCategoryItem>
                    rowKey="id"
                    loading={loading}
                    columns={drlColumns}
                    dataSource={drlCategories}
                    pagination={false}
                    scroll={{ x: 640 }}
                    locale={{
                      emptyText: (
                        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có tiêu chí ĐRL nào." />
                      ),
                    }}
                  />
                </div>
              ),
            },
          ]}
        />
      </Card>

      {/* Semester Modal */}
      <Modal
        open={semesterModal.open}
        title={semesterModal.editing ? 'Chỉnh sửa học kỳ' : 'Thêm học kỳ mới'}
        onCancel={() => {
          if (!saving) setSemesterModal({ open: false, editing: null });
        }}
        onOk={() => semesterForm.submit()}
        okText="Lưu học kỳ"
        cancelText="Đóng"
        confirmLoading={saving}
        destroyOnClose
        width={520}
      >
        <Form<SemesterFormValues>
          form={semesterForm}
          layout="vertical"
          requiredMark="optional"
          onFinish={(values) => void handleSaveSemester(values)}
          className="mt-3"
        >
          <Form.Item
            name="code"
            label="Mã học kỳ"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập mã học kỳ.' }]}
          >
            <Input placeholder="VD: 2026-2027-HK1" />
          </Form.Item>

          <Form.Item
            name="name"
            label="Tên học kỳ"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập tên học kỳ.' }]}
          >
            <Input placeholder="VD: Học kỳ 1 - Năm học 2026-2027" />
          </Form.Item>

          <Form.Item
            name="dateRange"
            label="Thời gian bắt đầu – kết thúc"
            rules={[{ required: true, message: 'Vui lòng chọn khoảng thời gian học kỳ.' }]}
          >
            <RangePicker format="DD/MM/YYYY" className="w-full" />
          </Form.Item>

          {!semesterModal.editing && (
            <Form.Item name="isCurrent" valuePropName="checked" className="mb-0">
              <Switch checkedChildren="Đặt làm học kỳ hiện tại" unCheckedChildren="Chưa kích hoạt hiện tại" />
            </Form.Item>
          )}
        </Form>
      </Modal>

      {/* Faculty Modal */}
      <Modal
        open={facultyModal.open}
        title={facultyModal.editing ? 'Chỉnh sửa Khoa / Đơn vị' : 'Thêm Khoa / Đơn vị DNU'}
        onCancel={() => {
          if (!saving) setFacultyModal({ open: false, editing: null });
        }}
        onOk={() => facultyForm.submit()}
        okText="Lưu đơn vị"
        cancelText="Đóng"
        confirmLoading={saving}
        destroyOnClose
        width={540}
      >
        <Form<FacultyFormValues>
          form={facultyForm}
          layout="vertical"
          requiredMark="optional"
          onFinish={(values) => void handleSaveFaculty(values)}
          className="mt-3"
        >
          <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
            <Form.Item
              name="code"
              label="Mã đơn vị"
              rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập mã đơn vị.' }]}
            >
              <Input placeholder="VD: CNTT" />
            </Form.Item>

            <Form.Item
              name="contactEmail"
              label="Email liên hệ"
              rules={[{ type: 'email', message: 'Email liên hệ không đúng định dạng.' }]}
            >
              <Input placeholder="cntt@dainam.edu.vn" />
            </Form.Item>
          </div>

          <Form.Item
            name="name"
            label="Tên Khoa / Viện / Phòng ban"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập tên đơn vị.' }]}
          >
            <Input placeholder="VD: Khoa Công nghệ Thông tin" />
          </Form.Item>

          <Form.Item name="description" label="Mô tả">
            <Input.TextArea rows={3} placeholder="Thông tin giới thiệu ngắn gọn về đơn vị..." />
          </Form.Item>

          <Form.Item name="isActive" label="Trạng thái hoạt động" valuePropName="checked" className="mb-0">
            <Switch checkedChildren="Đang hoạt động" unCheckedChildren="Tạm khóa" />
          </Form.Item>
        </Form>
      </Modal>

      {/* DRL Category Modal */}
      <Modal
        open={drlModal.open}
        title={drlModal.editing ? 'Chỉnh sửa tiêu chí ĐRL' : 'Thêm tiêu chí ĐRL'}
        onCancel={() => {
          if (!saving) setDrlModal({ open: false, editing: null });
        }}
        onOk={() => drlForm.submit()}
        okText="Lưu tiêu chí"
        cancelText="Đóng"
        confirmLoading={saving}
        destroyOnClose
        width={520}
      >
        <Form<DrlFormValues>
          form={drlForm}
          layout="vertical"
          requiredMark="optional"
          onFinish={(values) => void handleSaveDrl(values)}
          className="mt-3"
        >
          <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
            <Form.Item
              name="code"
              label="Mã tiêu chí"
              rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập mã tiêu chí.' }]}
            >
              <Input placeholder="VD: TC1" />
            </Form.Item>

            <Form.Item
              name="maxPoints"
              label="Trần điểm tối đa"
              rules={[
                { required: true, message: 'Vui lòng nhập trần điểm.' },
                { type: 'number', min: 1, max: 100, message: 'Giá trị từ 1 đến 100 điểm.' },
              ]}
            >
              <InputNumber min={1} max={100} className="w-full" />
            </Form.Item>
          </div>

          <Form.Item
            name="name"
            label="Tên tiêu chí"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập tên tiêu chí.' }]}
          >
            <Input placeholder="VD: Ý thức tham gia hoạt động học thuật & NCKH" />
          </Form.Item>

          <Form.Item name="description" label="Mô tả" className="mb-0">
            <Input.TextArea rows={3} placeholder="Quy định cộng điểm của nhóm tiêu chí..." />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

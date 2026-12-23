import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CloseOutlined,
  DeleteOutlined,
  EditOutlined,
  LockOutlined,
  SafetyOutlined,
  SaveOutlined,
  SearchOutlined,
  UserAddOutlined,
  UserSwitchOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Empty,
  Input,
  List,
  Popconfirm,
  Row,
  Select,
  Skeleton,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
  theme,
} from 'antd';
import type { TableColumnsType } from 'antd';
import { eventPermissionsApi } from '@/features/event-permissions/api';
import {
  EVENT_PERMISSION_META,
  EventPermissionFlag,
  EventPermissionsOverview,
  EventStaffPermissionItem,
  PERMISSION_PRESETS,
  PermissionUserLookupItem,
} from '@/features/event-permissions/types';
import { eventsApi } from '@/features/events/api';
import { AssignableStaffItem } from '@/features/events/types';
import { getRoleDisplayLabel, useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import { useDebounce } from '@/utils/useDebounce';

const { Text } = Typography;

interface EventPermissionsTabProps {
  eventId: string;
  onPermissionsChanged?: (overview: EventPermissionsOverview) => void;
}

function samePermissionSet(a: EventPermissionFlag[], b: EventPermissionFlag[]): boolean {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((p) => setB.has(p));
}

export function EventPermissionsTab({
  eventId,
  onPermissionsChanged,
}: EventPermissionsTabProps) {
  const { token } = theme.useToken();
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'Admin';

  const [overview, setOverview] = useState<EventPermissionsOverview | null>(null);
  const [loading, setLoading] = useState(true);

  // Block 1: Manager Permissions
  const [assignableManagers, setAssignableManagers] = useState<AssignableStaffItem[]>([]);
  const [selectedManagerId, setSelectedManagerId] = useState('');
  const [managerPerms, setManagerPerms] = useState<EventPermissionFlag[]>([]);
  const [savingManager, setSavingManager] = useState(false);

  // Block 2: Add / Edit Staff Assignment Panel
  const [lookupQuery, setLookupQuery] = useState('');
  const debouncedLookup = useDebounce(lookupQuery, 250);
  const [lookupResults, setLookupResults] = useState<PermissionUserLookupItem[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);

  const [selectedStaffUser, setSelectedStaffUser] = useState<PermissionUserLookupItem | null>(null);
  const [editingStaff, setEditingStaff] = useState<EventStaffPermissionItem | null>(null);
  const [staffRoleLabel, setStaffRoleLabel] = useState('Người Soát Vé Cổng');
  const [staffPerms, setStaffPerms] = useState<EventPermissionFlag[]>(['OperateScanner']);
  const [savingStaff, setSavingStaff] = useState(false);

  // Block 2: Inline IAM Matrix Edits per Staff Row
  const [matrixDrafts, setMatrixDrafts] = useState<Record<string, EventPermissionFlag[]>>({});
  const [savingRowUserId, setSavingRowUserId] = useState<string | null>(null);
  const [revokingUserId, setRevokingUserId] = useState<string | null>(null);

  const onPermissionsChangedRef = useRef(onPermissionsChanged);
  useEffect(() => {
    onPermissionsChangedRef.current = onPermissionsChanged;
  }, [onPermissionsChanged]);

  const loadPermissions = useCallback(async () => {
    setLoading(true);
    try {
      const [res, managers] = await Promise.all([
        eventPermissionsApi.getEventPermissions(eventId),
        isAdmin ? eventsApi.listAssignableManagers().catch(() => []) : Promise.resolve([]),
      ]);
      setOverview(res);
      setAssignableManagers(managers);
      setSelectedManagerId(res.manager.userId);
      setManagerPerms(res.manager.permissions);
      setMatrixDrafts({});
      onPermissionsChangedRef.current?.(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được cấu hình phân quyền sự kiện.');
    } finally {
      setLoading(false);
    }
  }, [eventId, isAdmin]);

  useEffect(() => {
    void loadPermissions();
  }, [loadPermissions]);

  // Anti-Privilege Escalation ceiling
  const allowedCeiling = useMemo<Set<EventPermissionFlag>>(() => {
    if (!overview) return new Set();
    if (isAdmin) {
      return new Set(EVENT_PERMISSION_META.map((m) => m.key));
    }
    const managerSet = new Set(overview.manager.permissions);
    return new Set(overview.myEffectivePermissions.filter((p) => managerSet.has(p)));
  }, [overview, isAdmin]);

  // Search users for staff permission assignment
  useEffect(() => {
    if (!overview?.canManageStaffPermissions) return;
    let active = true;
    setSearchingUsers(true);
    eventPermissionsApi
      .lookupUsers(eventId, debouncedLookup)
      .then((list) => {
        if (active) setLookupResults(list);
      })
      .catch(() => {
        if (active) setLookupResults([]);
      })
      .finally(() => {
        if (active) setSearchingUsers(false);
      });
    return () => {
      active = false;
    };
  }, [eventId, debouncedLookup, overview?.canManageStaffPermissions]);

  function toggleManagerFlag(flag: EventPermissionFlag, checked: boolean) {
    if (!overview?.canEditManagerPermissions) return;
    setManagerPerms((prev) =>
      checked ? (prev.includes(flag) ? prev : [...prev, flag]) : prev.filter((p) => p !== flag)
    );
  }

  async function handleSaveManagerPermissions() {
    if (!overview?.canEditManagerPermissions) return;
    setSavingManager(true);
    try {
      const updated = await eventPermissionsApi.updateManagerPermissions(eventId, {
        managerUserId: selectedManagerId || overview.manager.userId,
        permissions: managerPerms,
      });
      setOverview(updated);
      setSelectedManagerId(updated.manager.userId);
      setManagerPerms(updated.manager.permissions);
      onPermissionsChanged?.(updated);
      toast.success('Đã cập nhật phạm vi quyền Chủ nhiệm cho sự kiện này.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Cập nhật quyền Chủ nhiệm thất bại.');
    } finally {
      setSavingManager(false);
    }
  }

  function applyPreset(preset: (typeof PERMISSION_PRESETS)[number]) {
    const allowedPerms = preset.permissions.filter((p) => allowedCeiling.has(p));
    setStaffRoleLabel(preset.roleLabel);
    setStaffPerms(allowedPerms);
    if (allowedPerms.length < preset.permissions.length) {
      toast.warning(
        'Một số quyền trong gói mẫu đã được tự động khóa vì vượt quá phạm vi quyền bạn được cấp ở sự kiện này.'
      );
    }
  }

  function toggleStaffFlag(flag: EventPermissionFlag, checked: boolean) {
    if (!allowedCeiling.has(flag)) return;
    setStaffPerms((prev) =>
      checked ? (prev.includes(flag) ? prev : [...prev, flag]) : prev.filter((p) => p !== flag)
    );
  }

  function startEditStaff(item: EventStaffPermissionItem) {
    setEditingStaff(item);
    setSelectedStaffUser({
      id: item.userId,
      fullName: item.fullName,
      email: item.email,
      studentCode: item.studentCode,
      role: item.baseRole,
      facultyName: item.facultyName,
    });
    setStaffRoleLabel(item.roleLabel);
    setStaffPerms(item.permissions.filter((p) => allowedCeiling.has(p)));
  }

  function resetStaffEditor() {
    setEditingStaff(null);
    setSelectedStaffUser(null);
    setStaffRoleLabel('Người Soát Vé Cổng');
    setStaffPerms(allowedCeiling.has('OperateScanner') ? ['OperateScanner'] : []);
  }

  async function handleSaveStaffPermission(e: FormEvent) {
    e.preventDefault();
    if (!selectedStaffUser) {
      toast.error('Vui lòng chọn nhân sự cần cấp quyền.');
      return;
    }
    if (staffPerms.length === 0) {
      toast.error('Vui lòng chọn ít nhất 1 quyền trên sự kiện này.');
      return;
    }

    setSavingStaff(true);
    try {
      if (editingStaff) {
        await eventPermissionsApi.updateStaffPermission(eventId, selectedStaffUser.id, {
          userId: selectedStaffUser.id,
          roleLabel: staffRoleLabel.trim() || 'Nhân sự hỗ trợ',
          permissions: staffPerms,
        });
        toast.success(`Đã cập nhật quyền sự kiện cho ${selectedStaffUser.fullName}.`);
      } else {
        await eventPermissionsApi.upsertStaffPermission(eventId, {
          userId: selectedStaffUser.id,
          roleLabel: staffRoleLabel.trim() || 'Nhân sự hỗ trợ',
          permissions: staffPerms,
        });
        toast.success(`Đã cấp quyền trên sự kiện này cho ${selectedStaffUser.fullName}.`);
      }
      resetStaffEditor();
      await loadPermissions();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể lưu phân quyền nhân sự.');
    } finally {
      setSavingStaff(false);
    }
  }

  function toggleMatrixFlag(
    staff: EventStaffPermissionItem,
    flag: EventPermissionFlag,
    checked: boolean
  ) {
    if (!overview?.canManageStaffPermissions || !allowedCeiling.has(flag)) return;
    setMatrixDrafts((prev) => {
      const current = prev[staff.userId] ?? staff.permissions;
      const next = checked
        ? current.includes(flag)
          ? current
          : [...current, flag]
        : current.filter((p) => p !== flag);
      return { ...prev, [staff.userId]: next };
    });
  }

  async function handleSaveMatrixRow(staff: EventStaffPermissionItem) {
    const nextPerms = matrixDrafts[staff.userId] ?? staff.permissions;
    if (nextPerms.length === 0) {
      toast.error('Nhân sự phải có ít nhất 1 quyền hoặc nhấn Thu hồi để gỡ khỏi sự kiện.');
      return;
    }
    setSavingRowUserId(staff.userId);
    try {
      await eventPermissionsApi.updateStaffPermission(eventId, staff.userId, {
        userId: staff.userId,
        roleLabel: staff.roleLabel,
        permissions: nextPerms,
      });
      toast.success(`Đã lưu ma trận quyền cho ${staff.fullName}.`);
      await loadPermissions();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lưu ma trận quyền thất bại.');
    } finally {
      setSavingRowUserId(null);
    }
  }

  async function handleRevokeStaff(staff: EventStaffPermissionItem) {
    setRevokingUserId(staff.userId);
    try {
      await eventPermissionsApi.removeStaffPermission(eventId, staff.userId);
      toast.success(`Đã thu hồi quyền của ${staff.fullName} trên sự kiện này.`);
      await loadPermissions();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể thu hồi quyền.');
    } finally {
      setRevokingUserId(null);
    }
  }

  if (loading) {
    return <Skeleton active paragraph={{ rows: 6 }} />;
  }

  if (!overview) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description="Không có dữ liệu phân quyền cho sự kiện này."
      />
    );
  }

  const managerDirty =
    selectedManagerId !== overview.manager.userId ||
    !samePermissionSet(managerPerms, overview.manager.permissions);

  const matrixColumns: TableColumnsType<EventStaffPermissionItem> = [
    {
      title: 'Nhân sự hỗ trợ',
      key: 'staff',
      fixed: 'left',
      width: 220,
      render: (_, st) => (
        <div>
          <Text strong style={{ display: 'block', fontSize: 13 }}>
            {st.fullName}
            {st.studentCode ? (
              <Text type="secondary" code style={{ marginLeft: 6, fontSize: 11 }}>
                {st.studentCode}
              </Text>
            ) : null}
          </Text>
          <Text type="secondary" style={{ display: 'block', fontSize: 11.5 }}>
            {st.email} · {getRoleDisplayLabel(st.baseRole)}
          </Text>
          <Tag color="orange" bordered={false} style={{ marginTop: 4, marginInlineEnd: 0, fontSize: 11 }}>
            {st.roleLabel}
          </Tag>
        </div>
      ),
    },
    ...EVENT_PERMISSION_META.map((perm) => ({
      title: (
        <Tooltip title={perm.description}>
          <span className="text-xs">{perm.shortLabel}</span>
        </Tooltip>
      ),
      key: perm.key,
      width: 105,
      align: 'center' as const,
      render: (_: unknown, st: EventStaffPermissionItem) => {
        const activePerms = matrixDrafts[st.userId] ?? st.permissions;
        const checked = activePerms.includes(perm.key);
        const locked = !overview.canManageStaffPermissions || !allowedCeiling.has(perm.key);
        return (
          <Tooltip
            title={
              locked && !overview.canManageStaffPermissions
                ? 'Bạn không có quyền chỉnh sửa'
                : locked
                  ? 'Nằm ngoài phạm vi quyền được ủy quyền'
                  : perm.label
            }
          >
            <Checkbox
              checked={checked}
              disabled={locked || savingRowUserId === st.userId}
              aria-label={`${perm.label} cho ${st.fullName}`}
              onChange={(e) => toggleMatrixFlag(st, perm.key, e.target.checked)}
            />
          </Tooltip>
        );
      },
    })),
    ...(overview.canManageStaffPermissions
      ? [
          {
            title: 'Thao tác',
            key: 'actions',
            width: 165,
            align: 'right' as const,
            render: (_: unknown, st: EventStaffPermissionItem) => {
              const draft = matrixDrafts[st.userId];
              const isDirty = Boolean(draft && !samePermissionSet(draft, st.permissions));
              return (
                <Space size={4}>
                  {isDirty ? (
                    <Button
                      type="primary"
                      size="small"
                      icon={<SaveOutlined aria-hidden="true" />}
                      loading={savingRowUserId === st.userId}
                      onClick={() => void handleSaveMatrixRow(st)}
                    >
                      Lưu
                    </Button>
                  ) : (
                    <Tooltip title="Chỉnh sửa nhãn nhiệm vụ & quyền">
                      <Button
                        size="small"
                        icon={<EditOutlined aria-hidden="true" />}
                        onClick={() => startEditStaff(st)}
                      />
                    </Tooltip>
                  )}
                  <Popconfirm
                    title="Thu hồi quyền hỗ trợ?"
                    description={`Thu hồi toàn bộ quyền của ${st.fullName} trên sự kiện "${overview.eventTitle}".`}
                    okText="Thu hồi"
                    cancelText="Hủy"
                    okButtonProps={{ danger: true, loading: revokingUserId === st.userId }}
                    onConfirm={() => void handleRevokeStaff(st)}
                  >
                    <Button
                      danger
                      size="small"
                      icon={<DeleteOutlined aria-hidden="true" />}
                      loading={revokingUserId === st.userId}
                    >
                      Thu hồi
                    </Button>
                  </Popconfirm>
                </Space>
              );
            },
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-5">
      {/* BLOCK 1: EVENT MANAGER SCOPED PERMISSIONS */}
      <Card
        size="small"
        title={
          <Space size={8}>
            <UserSwitchOutlined aria-hidden="true" style={{ color: token.colorPrimary }} />
            <span>Chủ nhiệm phụ trách &amp; Khung quyền trên sự kiện này</span>
          </Space>
        }
        extra={
          overview.canEditManagerPermissions ? (
            <Button
              type="primary"
              size="small"
              icon={<SaveOutlined aria-hidden="true" />}
              loading={savingManager}
              disabled={!managerDirty}
              onClick={() => void handleSaveManagerPermissions()}
            >
              Lưu quyền Chủ nhiệm
            </Button>
          ) : null
        }
      >
        <div className="space-y-4">
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg p-3.5"
            style={{
              background: token.colorBgLayout,
              border: `1px solid ${token.colorBorderSecondary}`,
            }}
          >
            <div>
              <Text type="secondary" style={{ fontSize: 12 }}>
                Chủ nhiệm phụ trách hiện tại
              </Text>
              <div>
                <Text strong style={{ fontSize: 14 }}>
                  {overview.manager.fullName}
                </Text>
                {overview.manager.staffCode ? (
                  <Text type="secondary" code style={{ marginLeft: 6, fontSize: 11.5 }}>
                    {overview.manager.staffCode}
                  </Text>
                ) : null}
              </div>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {overview.manager.email}
                {overview.manager.facultyName ? ` · ${overview.manager.facultyName}` : ''}
              </Text>
            </div>

            {overview.canEditManagerPermissions && assignableManagers.length > 0 ? (
              <div style={{ minWidth: 260 }}>
                <Text
                  type="secondary"
                  style={{ display: 'block', marginBottom: 4, fontSize: 11.5 }}
                >
                  Đổi Chủ nhiệm phụ trách sự kiện này
                </Text>
                <Select
                  showSearch
                  optionFilterProp="label"
                  style={{ width: '100%' }}
                  value={selectedManagerId}
                  onChange={(val) => setSelectedManagerId(val)}
                  options={assignableManagers.map((m) => ({
                    value: m.id,
                    label: `${m.fullName} (${m.facultyName || m.email})`,
                  }))}
                />
              </div>
            ) : null}
          </div>

          <Row gutter={[12, 12]}>
            {EVENT_PERMISSION_META.map((perm) => {
              const enabled = managerPerms.includes(perm.key);
              const editable = overview.canEditManagerPermissions;
              return (
                <Col key={perm.key} xs={24} sm={12} lg={8}>
                  <div
                    className="flex h-full items-start justify-between gap-3 rounded-lg p-3"
                    style={{
                      border: `1px solid ${enabled ? token.colorPrimaryBorder : token.colorBorderSecondary}`,
                      background: enabled ? token.colorPrimaryBg : token.colorBgContainer,
                    }}
                  >
                    <div className="min-w-0">
                      <Text strong style={{ display: 'block', fontSize: 13 }}>
                        {perm.label}
                      </Text>
                      <Text
                        type="secondary"
                        style={{ display: 'block', marginTop: 2, fontSize: 11.5, lineHeight: 1.45 }}
                      >
                        {perm.description}
                      </Text>
                    </div>
                    <Switch
                      size="small"
                      checked={enabled}
                      disabled={!editable}
                      aria-label={perm.label}
                      onChange={(checked) => toggleManagerFlag(perm.key, checked)}
                    />
                  </div>
                </Col>
              );
            })}
          </Row>
        </div>
      </Card>

      {/* BLOCK 2: IAM PERMISSION MATRIX FOR SUPPORTING STAFF */}
      <Card
        size="small"
        title={
          <Space size={8}>
            <SafetyOutlined aria-hidden="true" style={{ color: token.colorSuccess }} />
            <span>
              Ma trận Phân quyền Nhân sự Hỗ trợ trong Sự kiện này ({overview.staffAssignments.length})
            </span>
          </Space>
        }
      >
        <div className="space-y-4">
          <Alert
            type="info"
            showIcon
            message={`Cô lập tuyệt đối theo sự kiện "${overview.eventTitle}"`}
            description="Mọi quyền cấp ở ma trận này chỉ có hiệu lực trên duy nhất sự kiện hiện tại và hoàn toàn không ảnh hưởng tới bất kỳ sự kiện nào khác."
          />

          {overview.canManageStaffPermissions ? (
            <form
              onSubmit={(e) => void handleSaveStaffPermission(e)}
              className="space-y-4 rounded-lg p-4"
              style={{
                background: token.colorBgLayout,
                border: `1px solid ${token.colorBorderSecondary}`,
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Space size={6}>
                  <UserAddOutlined aria-hidden="true" style={{ color: token.colorPrimary }} />
                  <Text strong style={{ fontSize: 13 }}>
                    {editingStaff
                      ? `Đang chỉnh quyền của: ${editingStaff.fullName}`
                      : 'Cấp quyền nhanh cho nhân sự hỗ trợ trong sự kiện này'}
                  </Text>
                </Space>
                {editingStaff ? (
                  <Button
                    type="text"
                    size="small"
                    icon={<CloseOutlined aria-hidden="true" />}
                    onClick={resetStaffEditor}
                  >
                    Hủy sửa
                  </Button>
                ) : null}
              </div>

              {/* Step 1: Search & Pick User (preserves #event-perm-user-search + candidate button for E2E) */}
              {!editingStaff ? (
                <div className="space-y-2">
                  <Input
                    id="event-perm-user-search"
                    allowClear
                    value={lookupQuery}
                    onChange={(e) => setLookupQuery(e.target.value)}
                    prefix={<SearchOutlined aria-hidden="true" style={{ opacity: 0.45 }} />}
                    placeholder="Tìm tài khoản theo Tên, MSSV hoặc Email DNU..."
                  />

                  {selectedStaffUser ? (
                    <div
                      className="flex items-center justify-between gap-2 rounded-lg px-3 py-2"
                      style={{
                        border: `1px solid ${token.colorPrimaryBorder}`,
                        background: token.colorPrimaryBg,
                      }}
                    >
                      <div>
                        <Text strong style={{ fontSize: 13 }}>
                          {selectedStaffUser.fullName}{' '}
                          {selectedStaffUser.studentCode ? `(${selectedStaffUser.studentCode})` : ''}
                        </Text>
                        <Text type="secondary" style={{ display: 'block', fontSize: 11.5 }}>
                          {selectedStaffUser.email} · {getRoleDisplayLabel(selectedStaffUser.role)}
                        </Text>
                      </div>
                      <Button
                        type="text"
                        size="small"
                        aria-label="Đổi người khác"
                        icon={<CloseOutlined aria-hidden="true" />}
                        onClick={() => setSelectedStaffUser(null)}
                      />
                    </div>
                  ) : (
                    <div
                      className="max-h-40 overflow-y-auto rounded-lg"
                      style={{
                        background: token.colorBgContainer,
                        border: `1px solid ${token.colorBorderSecondary}`,
                      }}
                    >
                      <List<PermissionUserLookupItem>
                        size="small"
                        loading={searchingUsers}
                        dataSource={lookupResults}
                        locale={{
                          emptyText: (
                            <Empty
                              image={Empty.PRESENTED_IMAGE_SIMPLE}
                              description="Không tìm thấy tài khoản phù hợp"
                              style={{ marginBlock: 8 }}
                            />
                          ),
                        }}
                        renderItem={(u) => (
                          <List.Item key={u.id} style={{ padding: 0 }}>
                            <button
                              type="button"
                              onClick={() => setSelectedStaffUser(u)}
                              className="flex w-full cursor-pointer items-center justify-between gap-2 border-0 bg-transparent px-3 py-2 text-left text-xs transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.04]"
                            >
                              <div className="min-w-0">
                                <div className="truncate font-semibold" style={{ color: token.colorText }}>
                                  {u.fullName}
                                  {u.studentCode ? ` (${u.studentCode})` : ''}
                                </div>
                                <div className="truncate text-[11px]" style={{ color: token.colorTextSecondary }}>
                                  {u.email}
                                </div>
                              </div>
                              <Tag bordered={false} style={{ marginInlineEnd: 0, fontSize: 11 }}>
                                {getRoleDisplayLabel(u.role)}
                              </Tag>
                            </button>
                          </List.Item>
                        )}
                      />
                    </div>
                  )}
                </div>
              ) : null}

              {/* Step 2: 1-Click Presets + Role Label */}
              <Row gutter={[12, 12]} align="bottom">
                <Col xs={24} md={14}>
                  <Text
                    type="secondary"
                    style={{ display: 'block', marginBottom: 6, fontSize: 12 }}
                  >
                    Chọn nhanh gói quyền mẫu (1 chạm)
                  </Text>
                  <Space size={6} wrap>
                    {PERMISSION_PRESETS.map((preset) => (
                      <Button
                        key={preset.id}
                        size="small"
                        onClick={() => applyPreset(preset)}
                      >
                        {preset.name}
                      </Button>
                    ))}
                  </Space>
                </Col>

                <Col xs={24} md={10}>
                  <label
                    htmlFor="event-perm-role-label"
                    style={{
                      display: 'block',
                      marginBottom: 4,
                      fontSize: 12,
                      color: token.colorTextSecondary,
                    }}
                  >
                    Nhãn nhiệm vụ tại sự kiện *
                  </label>
                  <Input
                    id="event-perm-role-label"
                    required
                    maxLength={80}
                    size="small"
                    value={staffRoleLabel}
                    onChange={(e) => setStaffRoleLabel(e.target.value)}
                    placeholder="VD: Lễ tân Đón VIP"
                  />
                </Col>
              </Row>

              {/* Step 3: Granular Checkboxes with Anti-Privilege Escalation */}
              <div className="space-y-2">
                <Text type="secondary" style={{ display: 'block', fontSize: 12 }}>
                  Quyền chi tiết trên sự kiện này
                </Text>
                <Space size={[12, 8]} wrap>
                  {EVENT_PERMISSION_META.map((perm) => {
                    const locked = !allowedCeiling.has(perm.key);
                    const checked = staffPerms.includes(perm.key);
                    return (
                      <Tooltip
                        key={perm.key}
                        title={
                          locked
                            ? 'Bạn không có quyền này trên sự kiện nên không thể ủy quyền lại.'
                            : perm.description
                        }
                      >
                        <Checkbox
                          checked={checked}
                          disabled={locked}
                          onChange={(e) => toggleStaffFlag(perm.key, e.target.checked)}
                        >
                          <Space size={4}>
                            {locked ? <LockOutlined aria-hidden="true" style={{ fontSize: 11 }} /> : null}
                            <span className="text-xs font-medium">{perm.shortLabel}</span>
                          </Space>
                        </Checkbox>
                      </Tooltip>
                    );
                  })}
                </Space>
              </div>

              <div className="flex justify-end">
                <Button
                  type="primary"
                  htmlType="submit"
                  loading={savingStaff}
                  disabled={!selectedStaffUser || staffPerms.length === 0}
                >
                  {editingStaff ? 'Lưu thay đổi quyền' : 'Cấp quyền cho nhân sự'}
                </Button>
              </div>
            </form>
          ) : (
            <Alert
              type="warning"
              showIcon
              message="Phòng CTSV đang khóa quyền Phân quyền nhân sự của bạn trên sự kiện này. Bạn chỉ có thể xem ma trận hiện tại."
            />
          )}

          {/* IAM Permission Matrix Table */}
          <Table<EventStaffPermissionItem>
            rowKey="userId"
            columns={matrixColumns}
            dataSource={overview.staffAssignments}
            pagination={false}
            scroll={{ x: 1040 }}
            size="middle"
            bordered
            locale={{
              emptyText: (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="Chưa có nhân sự hỗ trợ nào được phân quyền riêng trên sự kiện này."
                />
              ),
            }}
          />
        </div>
      </Card>
    </div>
  );
}

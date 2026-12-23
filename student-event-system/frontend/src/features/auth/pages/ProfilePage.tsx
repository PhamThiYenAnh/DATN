import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CameraOutlined,
  FallOutlined,
  HistoryOutlined,
  KeyOutlined,
  LockOutlined,
  PhoneOutlined,
  ReloadOutlined,
  RiseOutlined,
  SafetyCertificateOutlined,
  SafetyOutlined,
  SaveOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  Col,
  Descriptions,
  Divider,
  Empty,
  Form,
  Input,
  Progress,
  Row,
  Select,
  Space,
  Spin,
  Statistic,
  Tabs,
  Tag,
  Timeline,
  Typography,
  theme,
} from 'antd';
import type { DescriptionsProps, TabsProps, TimelineItemProps } from 'antd';
import { authApi } from '@/features/auth/api';
import { FacultyItem, ReputationLogItem, ReputationReasonType } from '@/features/auth/types';
import { AuthUser, getRoleDisplayLabel, useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';

const { Title, Text } = Typography;

interface ProfileFormValues {
  fullName: string;
  phoneNumber?: string;
  facultyId?: string;
}

interface ChangePasswordFormValues {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

const REASON_META: Record<
  ReputationReasonType,
  { label: string; tagColor: string; timelineColor: 'green' | 'red' | 'orange' }
> = {
  AttendedBonus: {
    label: 'Tham dự đầy đủ',
    tagColor: 'success',
    timelineColor: 'green',
  },
  NoShowPenalty: {
    label: 'Vắng không phép',
    tagColor: 'error',
    timelineColor: 'red',
  },
  IncompleteCheckOutPenalty: {
    label: 'Thiếu điểm danh ra',
    tagColor: 'error',
    timelineColor: 'red',
  },
  AppealRefund: {
    label: 'Khôi phục từ đơn giải trình',
    tagColor: 'orange',
    timelineColor: 'orange',
  },
  AdminAdjustment: {
    label: 'Quản trị viên điều chỉnh',
    tagColor: 'orange',
    timelineColor: 'orange',
  },
};

function getInitials(fullName?: string | null): string {
  if (!fullName) return 'DN';
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function ProfilePage() {
  const { token } = theme.useToken();
  const cachedUser = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);

  const [profileForm] = Form.useForm<ProfileFormValues>();
  const [passwordForm] = Form.useForm<ChangePasswordFormValues>();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [profile, setProfile] = useState<AuthUser | null>(cachedUser);
  const [faculties, setFaculties] = useState<FacultyItem[]>([]);
  const [reputationLogs, setReputationLogs] = useState<ReputationLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const refreshProfile = useCallback(async () => {
    setLoading(true);
    try {
      const [fresh, facs] = await Promise.all([authApi.me(), authApi.listFaculties()]);
      setProfile(fresh);
      setUser(fresh);
      setFaculties(facs);
      setAvatarFailed(false);
      profileForm.setFieldsValue({
        fullName: fresh.fullName,
        phoneNumber: fresh.phoneNumber ?? '',
        facultyId: fresh.facultyId ?? undefined,
      });

      if (fresh.role === 'Student') {
        try {
          const logs = await authApi.getReputationLogs();
          setReputationLogs(logs);
        } catch {
          setReputationLogs([]);
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được hồ sơ.');
    } finally {
      setLoading(false);
    }
  }, [profileForm, setUser]);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  async function handleAvatarChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const updated = await authApi.uploadAvatar(file);
      setProfile(updated);
      setUser(updated);
      setAvatarFailed(false);
      toast.success('Đã cập nhật ảnh đại diện thành công.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Tải ảnh đại diện thất bại.');
    } finally {
      setUploadingAvatar(false);
      e.target.value = '';
    }
  }

  async function handleSaveProfile(values: ProfileFormValues) {
    setSavingProfile(true);
    try {
      const updated = await authApi.updateProfile({
        fullName: values.fullName.trim(),
        phoneNumber: values.phoneNumber?.trim() || null,
        facultyId: values.facultyId || null,
      });
      setProfile(updated);
      setUser(updated);
      toast.success('Cập nhật thông tin cá nhân thành công.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể cập nhật thông tin cá nhân.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(values: ChangePasswordFormValues) {
    setChangingPassword(true);
    try {
      await authApi.changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      toast.success('Đổi mật khẩu thành công! Các phiên đăng nhập cũ đã bị thu hồi.');
      passwordForm.resetFields();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Đổi mật khẩu thất bại.');
    } finally {
      setChangingPassword(false);
    }
  }

  const facultyOptions = useMemo(
    () =>
      faculties.map((f) => ({
        value: f.id,
        label: `${f.code} — ${f.name}`,
      })),
    [faculties]
  );

  const timelineItems: TimelineItemProps[] = useMemo(
    () =>
      reputationLogs.map((log) => {
        const isPositive = log.delta >= 0;
        const meta = REASON_META[log.reasonType] ?? {
          label: log.reasonType,
          tagColor: isPositive ? 'success' : 'error',
          timelineColor: isPositive ? 'green' : 'red',
        };
        const deltaText = `${isPositive ? '+' : ''}${log.delta}`;

        return {
          key: log.id,
          color: meta.timelineColor,
          children: (
            <div className="space-y-1 pb-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Space size={6} wrap>
                  <Tag
                    color={meta.tagColor}
                    bordered={false}
                    icon={
                      isPositive ? (
                        <RiseOutlined aria-hidden="true" />
                      ) : (
                        <FallOutlined aria-hidden="true" />
                      )
                    }
                    style={{ marginInlineEnd: 0, fontWeight: 600 }}
                  >
                    <span className="tabular-nums">{deltaText}</span> · {meta.label}
                  </Tag>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {formatDateTime(log.createdAt)}
                  </Text>
                </Space>
                <Text strong className="tabular-nums" style={{ fontSize: 12.5 }}>
                  Sau biến động: {log.scoreAfter}/100
                </Text>
              </div>
              {log.eventTitle ? (
                <Text strong style={{ display: 'block', fontSize: 13 }}>
                  {log.eventTitle}
                </Text>
              ) : null}
              {log.note ? (
                <Text type="secondary" style={{ display: 'block', fontSize: 12.5 }}>
                  {log.note}
                </Text>
              ) : null}
            </div>
          ),
        };
      }),
    [reputationLogs]
  );

  if (loading && !profile) {
    return (
      <div className="flex min-h-[320px] items-center justify-center">
        <Spin size="large" tip="Đang tải hồ sơ cá nhân..." />
      </div>
    );
  }

  if (!profile) return null;

  const isStudent = profile.role === 'Student';
  const isLocked = Boolean(profile.lockedUntil && new Date(profile.lockedUntil) > new Date());
  const clampedScore = Math.min(100, Math.max(0, profile.reputationScore));
  const scoreStrokeColor =
    clampedScore >= 80
      ? token.colorSuccess
      : clampedScore >= 55
        ? token.colorWarning
        : token.colorError;

  const adminInfoItems: DescriptionsProps['items'] = [
    {
      key: 'code',
      label: isStudent ? 'Mã số sinh viên (MSSV)' : 'Mã tài khoản / Cán bộ',
      children: profile.studentCode ? (
        <Text code strong>
          {profile.studentCode}
        </Text>
      ) : (
        <Text type="secondary">Chưa cấp mã</Text>
      ),
    },
    {
      key: 'role',
      label: 'Vai trò hệ thống',
      children: (
        <Tag color="orange" bordered={false} style={{ marginInlineEnd: 0 }}>
          {getRoleDisplayLabel(profile.role)}
        </Tag>
      ),
    },
    {
      key: 'fullName',
      label: 'Họ và tên',
      children: <Text strong>{profile.fullName}</Text>,
    },
    {
      key: 'email',
      label: 'Email nhà trường',
      children: <Text copyable>{profile.email}</Text>,
    },
    {
      key: 'phone',
      label: 'Số điện thoại liên hệ',
      children: profile.phoneNumber || <Text type="secondary">Chưa cập nhật</Text>,
    },
    {
      key: 'faculty',
      label: 'Khoa / Đơn vị trực thuộc',
      children: profile.facultyName || <Text type="secondary">Chưa phân đơn vị</Text>,
    },
  ];

  const tabItems: TabsProps['items'] = [
    {
      key: 'administrative',
      label: (
        <Space size={6}>
          <UserOutlined aria-hidden="true" />
          <span>Hồ sơ hành chính</span>
        </Space>
      ),
      children: (
        <div className="space-y-6 pt-1">
          <Descriptions
            bordered
            size="middle"
            column={{ xs: 1, sm: 2 }}
            items={adminInfoItems}
          />

          <Divider orientation="left" plain style={{ marginBlock: 8 }}>
            <Text type="secondary" style={{ fontSize: 13 }}>
              Cập nhật thông tin liên hệ
            </Text>
          </Divider>

          <Form<ProfileFormValues>
            form={profileForm}
            layout="vertical"
            requiredMark={false}
            initialValues={{
              fullName: profile.fullName,
              phoneNumber: profile.phoneNumber ?? '',
              facultyId: profile.facultyId ?? undefined,
            }}
            onFinish={(values) => void handleSaveProfile(values)}
          >
            <Row gutter={16}>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="fullName"
                  label="Họ và tên"
                  rules={[{ required: true, message: 'Vui lòng nhập họ và tên.' }]}
                >
                  <Input
                    prefix={<UserOutlined aria-hidden="true" style={{ opacity: 0.45 }} />}
                    placeholder="Nhập họ và tên đầy đủ"
                  />
                </Form.Item>
              </Col>

              <Col xs={24} sm={12}>
                <Form.Item name="phoneNumber" label="Số điện thoại">
                  <Input
                    type="tel"
                    prefix={<PhoneOutlined aria-hidden="true" style={{ opacity: 0.45 }} />}
                    placeholder="VD: 0901234567"
                  />
                </Form.Item>
              </Col>

              <Col xs={24}>
                <Form.Item name="facultyId" label="Khoa / Viện trực thuộc">
                  <Select
                    showSearch
                    allowClear
                    optionFilterProp="label"
                    placeholder="Chọn Khoa / Viện trực thuộc"
                    options={facultyOptions}
                  />
                </Form.Item>
              </Col>
            </Row>

            <div className="flex justify-end">
              <Button
                type="primary"
                htmlType="submit"
                loading={savingProfile}
                icon={<SaveOutlined aria-hidden="true" />}
              >
                Lưu thông tin
              </Button>
            </div>
          </Form>
        </div>
      ),
    },
    {
      key: 'security',
      label: (
        <Space size={6}>
          <KeyOutlined aria-hidden="true" />
          <span>Bảo mật &amp; Đổi mật khẩu</span>
        </Space>
      ),
      children: (
        <div className="space-y-5 pt-1">
          <Alert
            type="info"
            showIcon
            message="Thu hồi phiên đăng nhập tự động"
            description="Sau khi đổi mật khẩu thành công, toàn bộ các phiên đăng nhập cũ trên các thiết bị khác sẽ tự động bị thu hồi để bảo vệ tài khoản."
          />

          <Form<ChangePasswordFormValues>
            form={passwordForm}
            layout="vertical"
            requiredMark={false}
            onFinish={(values) => void handleChangePassword(values)}
            style={{ maxWidth: 460 }}
          >
            <Form.Item
              name="currentPassword"
              label="Mật khẩu hiện tại"
              rules={[{ required: true, message: 'Vui lòng nhập mật khẩu hiện tại.' }]}
            >
              <Input.Password
                autoComplete="current-password"
                prefix={<LockOutlined aria-hidden="true" style={{ opacity: 0.45 }} />}
                placeholder="Nhập mật khẩu hiện tại"
              />
            </Form.Item>

            <Form.Item
              name="newPassword"
              label="Mật khẩu mới"
              rules={[
                { required: true, message: 'Vui lòng nhập mật khẩu mới.' },
                { min: 8, message: 'Mật khẩu mới phải có ít nhất 8 ký tự.' },
              ]}
            >
              <Input.Password
                autoComplete="new-password"
                prefix={<LockOutlined aria-hidden="true" style={{ opacity: 0.45 }} />}
                placeholder="Tối thiểu 8 ký tự"
              />
            </Form.Item>

            <Form.Item
              name="confirmPassword"
              label="Xác nhận mật khẩu mới"
              dependencies={['newPassword']}
              rules={[
                { required: true, message: 'Vui lòng xác nhận mật khẩu mới.' },
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    if (!value || getFieldValue('newPassword') === value) {
                      return Promise.resolve();
                    }
                    return Promise.reject(new Error('Mật khẩu xác nhận không trùng khớp.'));
                  },
                }),
              ]}
            >
              <Input.Password
                autoComplete="new-password"
                prefix={<LockOutlined aria-hidden="true" style={{ opacity: 0.45 }} />}
                placeholder="Nhập lại mật khẩu mới"
              />
            </Form.Item>

            <Form.Item style={{ marginBottom: 0 }}>
              <Button
                type="primary"
                htmlType="submit"
                loading={changingPassword}
                icon={<KeyOutlined aria-hidden="true" />}
              >
                Đổi mật khẩu
              </Button>
            </Form.Item>
          </Form>
        </div>
      ),
    },
    ...(isStudent
      ? [
          {
            key: 'reputation-history',
            label: (
              <Space size={6}>
                <HistoryOutlined aria-hidden="true" />
                <span>Nhật ký Điểm uy tín ({reputationLogs.length})</span>
              </Space>
            ),
            children: (
              <div className="pt-2">
                {reputationLogs.length === 0 ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="Chưa có biến động điểm uy tín. Tham dự đầy đủ sự kiện sẽ được cộng +5 điểm hồi phục."
                  />
                ) : (
                  <Timeline items={timelineItems} />
                )}
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Title level={3} style={{ margin: 0, fontWeight: 700 }}>
            Hồ sơ điện tử cá nhân
          </Title>
          <Text type="secondary" style={{ fontSize: 13.5 }}>
            Quản lý thông tin hành chính, ảnh đại diện, bảo mật tài khoản và điểm uy tín tham dự.
          </Text>
        </div>
        <Button
          icon={<ReloadOutlined aria-hidden="true" />}
          loading={loading}
          onClick={() => void refreshProfile()}
        >
          Làm mới
        </Button>
      </div>

      <Row gutter={[20, 20]} align="top">
        {/* Left Identity & Reputation Column */}
        <Col xs={24} lg={8}>
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Card>
              <div className="flex flex-col items-center text-center">
                <Avatar
                  size={84}
                  src={profile.avatarUrl && !avatarFailed ? profile.avatarUrl : undefined}
                  onError={() => {
                    setAvatarFailed(true);
                    return true;
                  }}
                  style={{
                    backgroundColor: token.colorPrimaryBg,
                    color: token.colorPrimary,
                    fontWeight: 700,
                    fontSize: 28,
                    border: `1px solid ${token.colorBorderSecondary}`,
                  }}
                >
                  {getInitials(profile.fullName)}
                </Avatar>

                <Title level={4} style={{ marginTop: 14, marginBottom: 4 }}>
                  {profile.fullName}
                </Title>
                <Text type="secondary" style={{ fontSize: 13 }}>
                  {profile.email}
                </Text>

                <Space size={6} wrap style={{ marginTop: 12, justifyContent: 'center' }}>
                  <Tag
                    color="orange"
                    bordered={false}
                    icon={<SafetyCertificateOutlined aria-hidden="true" />}
                    style={{ marginInlineEnd: 0 }}
                  >
                    {getRoleDisplayLabel(profile.role)}
                  </Tag>
                  {profile.studentCode ? (
                    <Tag bordered={false} style={{ marginInlineEnd: 0 }}>
                      {profile.studentCode}
                    </Tag>
                  ) : null}
                </Space>

                {profile.facultyName ? (
                  <Text
                    type="secondary"
                    style={{ marginTop: 10, fontSize: 12.5, lineHeight: 1.4 }}
                  >
                    {profile.facultyName}
                  </Text>
                ) : null}

                <Divider style={{ marginBlock: 16 }} />

                <div className="flex w-full items-center justify-between text-left text-xs">
                  <Text type="secondary">Trạng thái tài khoản</Text>
                  <Badge
                    status={isLocked ? 'error' : 'success'}
                    text={isLocked ? 'Tạm khóa đăng ký' : 'Đang hoạt động'}
                  />
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp"
                  className="hidden"
                  onChange={(e) => void handleAvatarChange(e)}
                />

                <Button
                  block
                  style={{ marginTop: 16 }}
                  icon={<CameraOutlined aria-hidden="true" />}
                  loading={uploadingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploadingAvatar ? 'Đang tải ảnh...' : 'Đổi ảnh đại diện'}
                </Button>
              </div>
            </Card>

            {isStudent ? (
              <Card
                title={
                  <Space size={6}>
                    <SafetyOutlined
                      aria-hidden="true"
                      style={{ color: token.colorPrimary }}
                    />
                    <span>Điểm uy tín sinh viên</span>
                  </Space>
                }
              >
                <div className="space-y-3">
                  <Statistic
                    value={profile.reputationScore}
                    suffix="/ 100"
                    valueStyle={{
                      fontSize: 30,
                      fontWeight: 700,
                      color: scoreStrokeColor,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  />
                  <Progress
                    percent={clampedScore}
                    strokeColor={scoreStrokeColor}
                    showInfo={false}
                    size="small"
                  />
                  <Text
                    type="secondary"
                    style={{ display: 'block', fontSize: 12, lineHeight: 1.55 }}
                  >
                    Tham dự đầy đủ cộng +5 điểm (tối đa 100). Vắng không phép trừ 15 điểm, thiếu
                    điểm danh ra cuối giờ trừ 10 điểm. Dưới 55 điểm sẽ tạm khóa đăng ký 14 ngày.
                  </Text>

                  {isLocked && profile.lockedUntil ? (
                    <Alert
                      type="error"
                      showIcon
                      message="Tạm khóa đăng ký sự kiện"
                      description={`Dự kiến mở khóa: ${formatDateTime(profile.lockedUntil)}`}
                    />
                  ) : null}
                </div>
              </Card>
            ) : null}
          </Space>
        </Col>

        {/* Right Tabs Column */}
        <Col xs={24} lg={16}>
          <Card>
            <Tabs defaultActiveKey="administrative" items={tabItems} />
          </Card>
        </Col>
      </Row>
    </div>
  );
}

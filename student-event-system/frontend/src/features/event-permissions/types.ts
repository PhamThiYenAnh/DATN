import { EventSummary } from '@/features/events/types';
import { UserRole } from '@/store/authStore';

export type EventPermissionFlag =
  | 'EditEvent'
  | 'ManagePermissions'
  | 'ManageVip'
  | 'ProjectLiveQr'
  | 'OperateScanner'
  | 'ManageRegistrationsAndAppeals';

export interface EventPermissionMetaItem {
  key: EventPermissionFlag;
  label: string;
  shortLabel: string;
  description: string;
}

export const EVENT_PERMISSION_META: EventPermissionMetaItem[] = [
  {
    key: 'EditEvent',
    label: 'Chỉnh sửa sự kiện',
    shortLabel: 'Sửa sự kiện',
    description: 'Cập nhật nội dung, thời gian, địa điểm, quỹ ghế VIP và hủy sự kiện này.',
  },
  {
    key: 'ManagePermissions',
    label: 'Phân quyền nhân sự',
    shortLabel: 'Phân quyền',
    description: 'Thêm, sửa hoặc thu hồi quyền nhân sự hỗ trợ trong phạm vi quyền của mình.',
  },
  {
    key: 'ManageVip',
    label: 'Quản lý Khách VIP',
    shortLabel: 'Khách VIP',
    description: 'Phát hành Thiệp mời Đại biểu VIP và nâng/hạ hạng vé VIP cho sinh viên.',
  },
  {
    key: 'ProjectLiveQr',
    label: 'Chiếu QR động 30s',
    shortLabel: 'Chiếu QR 30s',
    description: 'Mở màn hình chiếu mã QR động chống gian lận tại hội trường.',
  },
  {
    key: 'OperateScanner',
    label: 'Soát vé cổng',
    shortLabel: 'Soát vé',
    description: 'Tra cứu và xác nhận điểm danh vào / ra cho sinh viên & đại biểu VIP.',
  },
  {
    key: 'ManageRegistrationsAndAppeals',
    label: 'DS Tham dự & Duyệt vắng',
    shortLabel: 'DS & ĐRL',
    description: 'Xem danh sách tham dự, khảo sát, cảnh báo gian lận, duyệt đơn vắng và xuất Excel ĐRL.',
  },
];

export const PERMISSION_PRESETS: Array<{
  id: string;
  name: string;
  roleLabel: string;
  description: string;
  permissions: EventPermissionFlag[];
}> = [
  {
    id: 'scanner',
    name: 'Người Soát Vé Cổng',
    roleLabel: 'Người Soát Vé Cổng',
    description: 'Quét mã QR, kiểm tra vé và xác nhận điểm danh vào / ra tại cổng.',
    permissions: ['OperateScanner'],
  },
  {
    id: 'vip-reception',
    name: 'Lễ tân Đón VIP',
    roleLabel: 'Lễ tân Đón VIP',
    description: 'Tạo/sửa Thiệp mời VIP, nâng hạng VIP và đón tiếp VIP tại cổng.',
    permissions: ['ManageVip', 'OperateScanner'],
  },
  {
    id: 'assistant',
    name: 'Trợ lý Điều hành',
    roleLabel: 'Trợ lý Chủ nhiệm',
    description: 'Hỗ trợ DS tham dự, Khách VIP, chiếu QR 30s và soát vé hội trường.',
    permissions: ['ManageVip', 'ProjectLiveQr', 'OperateScanner', 'ManageRegistrationsAndAppeals'],
  },
];

export interface EventManagerPermission {
  userId: string;
  fullName: string;
  email: string;
  staffCode?: string | null;
  facultyName?: string | null;
  permissions: EventPermissionFlag[];
}

export interface EventStaffPermissionItem {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  studentCode?: string | null;
  baseRole: UserRole;
  facultyName?: string | null;
  roleLabel: string;
  permissions: EventPermissionFlag[];
  assignedByUserId: string;
  assignedByName: string;
  createdAt: string;
  updatedAt?: string | null;
}

export interface EventPermissionsOverview {
  eventId: string;
  eventTitle: string;
  manager: EventManagerPermission;
  staffAssignments: EventStaffPermissionItem[];
  myEffectivePermissions: EventPermissionFlag[];
  canEditManagerPermissions: boolean;
  canManageStaffPermissions: boolean;
}

export interface UpdateManagerPermissionsPayload {
  managerUserId?: string | null;
  permissions: EventPermissionFlag[];
}

export interface UpsertStaffPermissionPayload {
  userId: string;
  roleLabel: string;
  permissions: EventPermissionFlag[];
}

export interface PermissionUserLookupItem {
  id: string;
  fullName: string;
  email: string;
  studentCode?: string | null;
  role: UserRole;
  facultyName?: string | null;
}

export interface ScopedEventSummaryItem {
  event: EventSummary;
  isManager: boolean;
  staffRoleLabel?: string | null;
  myEffectivePermissions: EventPermissionFlag[];
}

export function hasEventPermission(
  permissions: EventPermissionFlag[] | null | undefined,
  flag: EventPermissionFlag
): boolean {
  if (!permissions) return false;
  return permissions.includes(flag);
}

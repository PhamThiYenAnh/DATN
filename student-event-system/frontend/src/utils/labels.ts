export const EVENT_STATUS_LABELS: Record<string, string> = {
  Draft: 'Bản nháp',
  Pending: 'Chờ duyệt',
  Approved: 'Đã duyệt',
  Rejected: 'Bị từ chối',
  Cancelled: 'Đã hủy',
  Completed: 'Hoàn thành',
};

export const REGISTRATION_STATUS_LABELS: Record<string, string> = {
  Confirmed: 'Đã xác nhận',
  Waitlisted: 'Danh sách chờ',
  Cancelled: 'Đã hủy',
  Attended: 'Đã tham dự',
  NoShow: 'Vắng mặt',
  Excused: 'Vắng có phép',
};

export const CHECK_TYPE_LABELS: Record<string, string> = {
  CheckIn: 'Điểm danh vào',
  CheckOut: 'Điểm danh ra',
};

export const APPEAL_STATUS_LABELS: Record<string, string> = {
  Pending: 'Chờ xét duyệt',
  Approved: 'Đã chấp thuận',
  Rejected: 'Đã từ chối',
};

export const ROLE_LABELS: Record<string, string> = {
  Admin: 'Quản trị viên (CTSV)',
  EventManager: 'Chủ nhiệm sự kiện',
  TicketScanner: 'Người soát vé',
  Student: 'Sinh viên',
};

export function getEventStatusLabel(status?: string | null): string {
  if (!status) return 'Không xác định';
  return EVENT_STATUS_LABELS[status] ?? status;
}

export function getRegistrationStatusLabel(status?: string | null): string {
  if (!status) return 'Không xác định';
  return REGISTRATION_STATUS_LABELS[status] ?? status;
}

export function getCheckTypeLabel(type?: string | null): string {
  if (!type) return 'Điểm danh';
  return CHECK_TYPE_LABELS[type] ?? type;
}

export function getAppealStatusLabel(status?: string | null): string {
  if (!status) return 'Không xác định';
  return APPEAL_STATUS_LABELS[status] ?? status;
}

export function getRoleLabel(role?: string | null): string {
  if (!role) return 'Thành viên';
  return ROLE_LABELS[role] ?? role;
}

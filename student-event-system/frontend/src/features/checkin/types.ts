export type CheckInMethod = 'DynamicQR' | 'Manual';
export type DynamicQrCheckType = 'CheckIn' | 'CheckOut';

export interface DynamicQrData {
  eventId: string;
  eventTitle: string;
  checkType: DynamicQrCheckType;
  requireCheckOut: boolean;
  qrToken: string;
  expiresInSeconds: number;
  windowSeconds: number;
  checkedInCount: number;
  completedCount: number;
  totalConfirmed: number;
}

export interface ScanDynamicQrPayload {
  qrToken: string;
  latitude?: number;
  longitude?: number;
}

export interface ScanTicketPayload {
  eventId?: string;
  ticketCode?: string;
  studentCode?: string;
  checkType: DynamicQrCheckType;
}

export interface CheckInActionResult {
  registrationId: string;
  eventId: string;
  eventTitle: string;
  studentName: string;
  studentCode?: string | null;
  actionPerformed: DynamicQrCheckType;
  registrationStatus: string;
  method: CheckInMethod;
  checkInTime: string;
  checkOutTime?: string | null;
  distanceMeters?: number | null;
}

export interface AttendanceItem {
  registrationId: string;
  studentId: string;
  studentCode?: string | null;
  fullName: string;
  facultyName?: string | null;
  ticketCode?: string | null;
  registrationStatus: string;
  attendanceStage: 'Chưa đến' | 'Đã Check-in' | 'Hoàn thành';
  checkInTime?: string | null;
  checkOutTime?: string | null;
  checkInMethod?: CheckInMethod | null;
}

export interface EventAttendanceSummary {
  eventId: string;
  eventTitle: string;
  requireCheckOut: boolean;
  totalEligible: number;
  notArrivedCount: number;
  checkedInOnlyCount: number;
  completedCount: number;
  items: AttendanceItem[];
}

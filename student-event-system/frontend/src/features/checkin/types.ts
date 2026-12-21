import { TicketTier } from '@/features/vip-guests/types';

export type CheckInMethod = 'DynamicQR' | 'Manual' | 'TicketScan';
export type DynamicQrCheckType = 'CheckIn' | 'CheckOut';

export type TicketVerificationVerdict =
  | 'EligibleForCheckIn'
  | 'EligibleForCheckOut'
  | 'AlreadyCheckedIn'
  | 'AlreadyCompleted'
  | 'InWaitlist'
  | 'CancelledOrInvalid';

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
  deviceFingerprintHash?: string;
  gpsAccuracyMeters?: number;
}

export interface ScanTicketPayload {
  eventId?: string;
  ticketCode?: string;
  studentCode?: string;
  checkType: DynamicQrCheckType;
}

export interface ConfirmScanPayload {
  eventId: string;
  ticketCodeOrStudentCode: string;
  checkType: DynamicQrCheckType;
}

export interface TicketInspectionResult {
  studentId: string;
  studentCode?: string | null;
  fullName: string;
  email: string;
  phoneNumber?: string | null;
  avatarUrl?: string | null;
  facultyName?: string | null;
  reputationScore: number;
  studentIsActive: boolean;
  registrationId: string;
  ticketCode?: string | null;
  eventId: string;
  eventTitle: string;
  requestedEventId: string;
  isAssignedEventMatch: boolean;
  registrationStatus: string;
  requireCheckOut: boolean;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  verifiedByName?: string | null;
  verdict: TicketVerificationVerdict;
  verdictMessage: string;
  canConfirmCheckIn: boolean;
  canConfirmCheckOut: boolean;
  ticketTier?: TicketTier;
  isExternalVipGuest?: boolean;
  vipTitleOrOrganization?: string | null;
  seatLabel?: string | null;
  receptionNote?: string | null;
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
  verifiedByName?: string | null;
  ticketTier?: TicketTier;
  isExternalVipGuest?: boolean;
  vipTitleOrOrganization?: string | null;
  seatLabel?: string | null;
  receptionNote?: string | null;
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
  verifiedByName?: string | null;
  ticketTier?: TicketTier;
  isExternalVipGuest?: boolean;
  vipTitleOrOrganization?: string | null;
  seatLabel?: string | null;
  receptionNote?: string | null;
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

export type SuspiciousCheckInAttemptType =
  | 'DeviceSharedAttempt'
  | 'OutOfGpsRadius'
  | 'LowGpsAccuracy';

export interface SuspiciousCheckInLogItem {
  id: string;
  eventId: string;
  studentId: string;
  studentCode?: string | null;
  studentName: string;
  facultyName?: string | null;
  attemptType: SuspiciousCheckInAttemptType;
  deviceFingerprintHash?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  distanceMeters?: number | null;
  accuracyMeters?: number | null;
  detailMessage: string;
  createdAt: string;
}

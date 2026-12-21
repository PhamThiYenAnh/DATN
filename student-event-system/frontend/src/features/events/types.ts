import { SemesterItem } from '@/features/drl/types';
import { EventPermissionFlag } from '@/features/event-permissions/types';
import { RegistrationStatus } from '@/features/registrations/types';
import { TicketTier } from '@/features/vip-guests/types';

export type EventStatus =
  | 'Draft'
  | 'Pending'
  | 'Approved'
  | 'Rejected'
  | 'Cancelled'
  | 'Completed';

export type EventApprovalAction =
  | 'CreatedDraft'
  | 'Submitted'
  | 'Approved'
  | 'Rejected'
  | 'Cancelled'
  | 'Resubmitted';

export interface EventApprovalLogItem {
  id: string;
  actorUserId: string;
  actorName: string;
  action: EventApprovalAction;
  note?: string | null;
  createdAt: string;
}

export interface DrlCategoryItem {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  maxPoints: number;
}

export interface FacultyCatalogItem {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  contactEmail?: string | null;
  isActive?: boolean;
}

export interface AssignableStaffItem {
  id: string;
  fullName: string;
  email: string;
  studentCode?: string | null;
  facultyName?: string | null;
}

export interface EventScannerItem {
  userId: string;
  fullName: string;
  email: string;
  staffCode?: string | null;
  assignedAt: string;
}

export interface EventSummary {
  id: string;
  title: string;
  posterUrl?: string | null;
  startTime: string;
  endTime: string;
  registrationDeadline: string;
  locationName: string;
  maxCapacity: number;
  registeredCount: number;
  availableSlots: number;
  drlPoints: number;
  status: EventStatus;
  requireCheckOut: boolean;
  rejectionReason?: string | null;
  facultyId: string;
  facultyName: string;
  managerUserId: string;
  managerName: string;
  assignedScannerCount: number;
  drlCategoryId: string;
  drlCategoryName: string;
  semesterId?: string | null;
  semesterCode?: string | null;
  semesterName?: string | null;
  vipCapacity?: number;
  vipOccupiedCount?: number;
  myEffectivePermissions?: EventPermissionFlag[] | null;
}

export interface EventDetail extends EventSummary {
  description: string;
  latitude?: number | null;
  longitude?: number | null;
  checkInRadiusMeters: number;
  createdByUserId: string;
  managerEmail: string;
  assignedScanners: EventScannerItem[];
  currentUserRegistrationId?: string | null;
  currentUserRegistrationStatus?: RegistrationStatus | null;
  currentUserTicketCode?: string | null;
  currentUserTicketTier?: TicketTier | null;
  currentUserSeatLabel?: string | null;
  approvalLogs?: EventApprovalLogItem[] | null;
  scheduleConflictWarnings?: string[] | null;
  managerPermissions?: EventPermissionFlag[] | null;
}

export interface EventFilterParams {
  search?: string;
  status?: EventStatus;
  drlCategoryId?: string;
  facultyId?: string;
  fromDate?: string;
  toDate?: string;
  page?: number;
  pageSize?: number;
}

export interface UpsertEventPayload {
  title: string;
  description: string;
  posterUrl?: string | null;
  startTime: string;
  endTime: string;
  registrationDeadline: string;
  locationName: string;
  latitude?: number | null;
  longitude?: number | null;
  checkInRadiusMeters: number;
  maxCapacity: number;
  vipCapacity?: number;
  drlPoints: number;
  requireCheckOut: boolean;
  facultyId?: string | null;
  managerUserId?: string | null;
  scannerUserIds?: string[] | null;
  drlCategoryId: string;
  saveAsDraft?: boolean;
  semesterId?: string | null;
}

export interface EventApprovalResult {
  event: EventDetail;
  scheduleConflictWarnings: string[];
}

export interface RecommendedEventItem {
  event: EventSummary;
  recommendationScore: number;
  effectiveDrlGain: number;
  categoryGapBefore: number;
  categoryEarnedBefore: number;
  categoryMaxPoints: number;
  reasonBadges: string[];
}

export interface EventRecommendationsResponse {
  currentSemester?: SemesterItem | null;
  totalEarnedPoints: number;
  recommendations: RecommendedEventItem[];
}

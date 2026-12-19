import { RegistrationStatus } from '@/features/registrations/types';

export type EventStatus =
  | 'Draft'
  | 'Pending'
  | 'Approved'
  | 'Rejected'
  | 'Cancelled'
  | 'Completed';

export interface DrlCategoryItem {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  maxPoints: number;
}

export interface OrganizationItem {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  facultyId?: string | null;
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
  organizationId: string;
  organizationName: string;
  drlCategoryId: string;
  drlCategoryName: string;
}

export interface EventDetail extends EventSummary {
  description: string;
  latitude?: number | null;
  longitude?: number | null;
  checkInRadiusMeters: number;
  createdByUserId: string;
  currentUserRegistrationId?: string | null;
  currentUserRegistrationStatus?: RegistrationStatus | null;
  currentUserTicketCode?: string | null;
}

export interface EventFilterParams {
  search?: string;
  status?: EventStatus;
  drlCategoryId?: string;
  organizationId?: string;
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
  drlPoints: number;
  requireCheckOut: boolean;
  organizationId?: string | null;
  drlCategoryId: string;
}

export interface EventApprovalResult {
  event: EventDetail;
  scheduleConflictWarnings: string[];
}

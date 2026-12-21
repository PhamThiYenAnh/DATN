import { AppealStatus } from '@/features/registrations/types';

export type { AppealStatus };

export interface UploadEvidenceResult {
  evidenceUrl: string;
}

export interface CreateAbsenceAppealPayload {
  reason: string;
  evidenceUrl: string;
}

export interface AbsenceAppealItem {
  id: string;
  registrationId: string;
  eventId: string;
  eventTitle: string;
  eventStartTime: string;
  eventEndTime: string;
  eventFacultyName: string;
  studentId: string;
  studentCode?: string | null;
  studentName: string;
  studentEmail: string;
  facultyName?: string | null;
  reason: string;
  evidenceUrl: string;
  status: AppealStatus;
  deductedPointsToRefund: number;
  reviewedByUserId?: string | null;
  reviewedByName?: string | null;
  reviewNote?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
}

export type RegistrationRoleType = 'Participant' | 'Volunteer';
export type RegistrationStatus = 'Confirmed' | 'Waitlisted' | 'Cancelled' | 'Attended' | 'NoShow';

export interface RegistrationItem {
  id: string;
  eventId: string;
  eventTitle: string;
  eventLocation: string;
  eventStartTime: string;
  eventEndTime: string;
  drlPoints: number;
  requireCheckOut: boolean;
  studentId: string;
  roleType: RegistrationRoleType;
  status: RegistrationStatus;
  ticketCode?: string | null;
  registeredAt: string;
  cancelledAt?: string | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  hasFeedback: boolean;
  certificateId?: string | null;
  certificateVerificationCode?: string | null;
}

export interface EventParticipantItem {
  registrationId: string;
  studentId: string;
  studentCode?: string | null;
  fullName: string;
  email: string;
  facultyName?: string | null;
  roleType: RegistrationRoleType;
  status: RegistrationStatus;
  ticketCode?: string | null;
  registeredAt: string;
  checkInTime?: string | null;
  checkOutTime?: string | null;
}

export interface EventRegistrationsSummary {
  eventId: string;
  eventTitle: string;
  maxCapacity: number;
  confirmedCount: number;
  waitlistedCount: number;
  attendedCount: number;
  noShowCount: number;
  cancelledCount: number;
  participants: EventParticipantItem[];
}

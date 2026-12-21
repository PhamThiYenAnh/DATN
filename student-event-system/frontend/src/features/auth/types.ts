import { AuthUser } from '@/store/authStore';

export interface LoginPayload {
  emailOrStudentCode: string;
  password: string;
}

export interface RegisterPayload {
  studentCode: string;
  email: string;
  password: string;
  fullName: string;
  facultyId?: string | null;
}

export interface UpdateProfilePayload {
  fullName: string;
  phoneNumber?: string | null;
  facultyId?: string | null;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export interface ForgotPasswordPayload {
  email: string;
}

export interface ResetPasswordPayload {
  email: string;
  resetCode: string;
  newPassword: string;
}

export interface AuthResult {
  accessToken: string;
  expiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
  user: AuthUser;
}

export interface FacultyItem {
  id: string;
  code: string;
  name: string;
  description?: string | null;
}

export type ReputationReasonType =
  | 'AttendedBonus'
  | 'NoShowPenalty'
  | 'IncompleteCheckOutPenalty'
  | 'AppealRefund'
  | 'AdminAdjustment';

export interface ReputationLogItem {
  id: string;
  userId: string;
  eventId?: string | null;
  eventTitle?: string | null;
  registrationId?: string | null;
  delta: number;
  scoreAfter: number;
  reasonType: ReputationReasonType;
  note: string;
  createdAt: string;
}

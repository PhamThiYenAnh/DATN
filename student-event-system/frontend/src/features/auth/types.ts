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

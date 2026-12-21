import { UserRole } from '@/store/authStore';

export interface AdminFacultyItem {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  contactEmail?: string | null;
  isActive: boolean;
}

export interface UpsertFacultyPayload {
  code: string;
  name: string;
  description?: string | null;
  contactEmail?: string | null;
  isActive?: boolean;
}

export interface AdminDrlCategoryItem {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  maxPoints: number;
}

export interface UpsertDrlCategoryPayload {
  code: string;
  name: string;
  description?: string | null;
  maxPoints: number;
}

export interface AdminSemesterItem {
  id: string;
  code: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  isLocked: boolean;
}

export interface CreateSemesterPayload {
  code: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

export interface UpdateSemesterPayload {
  code: string;
  name: string;
  startDate: string;
  endDate: string;
}

export interface AdminUserItem {
  id: string;
  studentCode?: string | null;
  email: string;
  fullName: string;
  phoneNumber?: string | null;
  avatarUrl?: string | null;
  role: UserRole;
  facultyId?: string | null;
  facultyName?: string | null;
  reputationScore: number;
  lockedUntil?: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface AdminUserFilterParams {
  search?: string;
  role?: UserRole;
  facultyId?: string;
  isActive?: boolean;
  page?: number;
  pageSize?: number;
}

export interface AdminCreateUserPayload {
  studentCode?: string | null;
  email: string;
  password: string;
  fullName: string;
  phoneNumber?: string | null;
  role: UserRole;
  facultyId?: string | null;
}

export interface AdminUpdateUserPayload {
  studentCode?: string | null;
  fullName: string;
  phoneNumber?: string | null;
  role: UserRole;
  facultyId?: string | null;
  isActive: boolean;
}

export interface StudentImportRowError {
  rowNumber: number;
  studentCode?: string | null;
  email?: string | null;
  reason: string;
}

export interface StudentImportResult {
  totalRows: number;
  successCount: number;
  failureCount: number;
  errors: StudentImportRowError[];
}

export interface AdjustReputationPayload {
  delta: number;
  reason: string;
  unlockAccount: boolean;
}

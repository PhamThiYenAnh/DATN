import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type UserRole = 'Admin' | 'EventManager' | 'TicketScanner' | 'Student';

export interface AuthUser {
  id: string;
  studentCode?: string | null;
  email: string;
  fullName: string;
  phoneNumber?: string | null;
  avatarUrl?: string | null;
  isActive?: boolean;
  role: UserRole;
  facultyId?: string | null;
  facultyName?: string | null;
  reputationScore: number;
  lockedUntil?: string | null;
}

export function getRoleHomePath(role?: UserRole | null): string {
  switch (role) {
    case 'Admin':
      return '/admin';
    case 'EventManager':
      return '/manager';
    case 'TicketScanner':
      return '/scanner';
    default:
      return '/events';
  }
}

export function getRoleProfilePath(role?: UserRole | null): string {
  switch (role) {
    case 'Admin':
      return '/admin/profile';
    case 'EventManager':
      return '/manager/profile';
    case 'TicketScanner':
      return '/scanner/profile';
    default:
      return '/student/profile';
  }
}

export function getRoleDisplayLabel(role?: UserRole | null): string {
  switch (role) {
    case 'Admin':
      return 'Quản trị viên (CTSV)';
    case 'EventManager':
      return 'Chủ nhiệm Sự kiện';
    case 'TicketScanner':
      return 'Người Soát Vé';
    default:
      return 'Sinh viên DNU';
  }
}

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: AuthUser | null;
  setAuth: (accessToken: string, refreshToken: string, user: AuthUser) => void;
  setUser: (user: AuthUser) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      setAuth: (accessToken, refreshToken, user) =>
        set({ accessToken, refreshToken, user }),
      setUser: (user) => set({ user }),
      logout: () => set({ accessToken: null, refreshToken: null, user: null }),
    }),
    {
      name: 'dnu-student-event-auth-v2',
    }
  )
);

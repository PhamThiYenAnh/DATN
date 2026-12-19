import axiosClient, { ApiResponse } from '@/api/axiosClient';
import { ENDPOINTS } from '@/api/endpoints';
import { AuthUser } from '@/store/authStore';
import { AuthResult, FacultyItem, LoginPayload, RegisterPayload } from './types';

export const authApi = {
  async login(payload: LoginPayload): Promise<AuthResult> {
    const { data } = await axiosClient.post<ApiResponse<AuthResult>>(
      ENDPOINTS.AUTH.LOGIN,
      payload
    );
    return data.data;
  },

  async register(payload: RegisterPayload): Promise<AuthResult> {
    const { data } = await axiosClient.post<ApiResponse<AuthResult>>(
      ENDPOINTS.AUTH.REGISTER,
      payload
    );
    return data.data;
  },

  async logout(refreshToken: string): Promise<void> {
    await axiosClient.post(ENDPOINTS.AUTH.LOGOUT, { refreshToken });
  },

  async me(): Promise<AuthUser> {
    const { data } = await axiosClient.get<ApiResponse<AuthUser>>(ENDPOINTS.AUTH.ME);
    return data.data;
  },

  async listFaculties(): Promise<FacultyItem[]> {
    const { data } = await axiosClient.get<ApiResponse<FacultyItem[]>>(ENDPOINTS.CATALOG.FACULTIES);
    return data.data;
  },
};

import axiosClient, { ApiResponse } from '@/api/axiosClient';
import { ENDPOINTS } from '@/api/endpoints';
import { AuthUser } from '@/store/authStore';
import {
  AuthResult,
  ChangePasswordPayload,
  FacultyItem,
  ForgotPasswordPayload,
  LoginPayload,
  RegisterPayload,
  ReputationLogItem,
  ResetPasswordPayload,
  UpdateProfilePayload,
} from './types';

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

  async updateProfile(payload: UpdateProfilePayload): Promise<AuthUser> {
    const { data } = await axiosClient.put<ApiResponse<AuthUser>>(
      ENDPOINTS.AUTH.PROFILE,
      payload
    );
    return data.data;
  },

  async uploadAvatar(file: File): Promise<AuthUser> {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await axiosClient.post<ApiResponse<AuthUser>>(
      ENDPOINTS.AUTH.AVATAR,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return data.data;
  },

  async changePassword(payload: ChangePasswordPayload): Promise<void> {
    await axiosClient.post(ENDPOINTS.AUTH.CHANGE_PASSWORD, payload);
  },

  async forgotPassword(payload: ForgotPasswordPayload): Promise<string> {
    const { data } = await axiosClient.post<ApiResponse<unknown>>(
      ENDPOINTS.AUTH.FORGOT_PASSWORD,
      payload
    );
    return data.message;
  },

  async resetPassword(payload: ResetPasswordPayload): Promise<string> {
    const { data } = await axiosClient.post<ApiResponse<unknown>>(
      ENDPOINTS.AUTH.RESET_PASSWORD,
      payload
    );
    return data.message;
  },

  async listFaculties(): Promise<FacultyItem[]> {
    const { data } = await axiosClient.get<ApiResponse<FacultyItem[]>>(ENDPOINTS.CATALOG.FACULTIES);
    return data.data;
  },

  async getReputationLogs(userId?: string): Promise<ReputationLogItem[]> {
    const { data } = await axiosClient.get<ApiResponse<ReputationLogItem[]>>(
      ENDPOINTS.AUTH.REPUTATION_LOGS,
      { params: userId ? { userId } : undefined }
    );
    return data.data;
  },
};

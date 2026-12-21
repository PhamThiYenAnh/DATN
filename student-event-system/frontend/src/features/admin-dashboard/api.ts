import axiosClient, { ApiResponse } from '@/api/axiosClient';
import { ENDPOINTS } from '@/api/endpoints';
import { AdminDashboardData, ManagerDashboardData } from './types';

export const adminDashboardApi = {
  async getAdminStats(): Promise<AdminDashboardData> {
    const { data } = await axiosClient.get<ApiResponse<AdminDashboardData>>(
      ENDPOINTS.DASHBOARD.ADMIN
    );
    return data.data;
  },

  async getManagerStats(): Promise<ManagerDashboardData> {
    const { data } = await axiosClient.get<ApiResponse<ManagerDashboardData>>(
      ENDPOINTS.DASHBOARD.MANAGER
    );
    return data.data;
  },
};

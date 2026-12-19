import axiosClient, { ApiResponse } from '@/api/axiosClient';
import { ENDPOINTS } from '@/api/endpoints';
import { AdminDashboardData, OrganizerDashboardData } from './types';

export const adminDashboardApi = {
  async getAdminStats(): Promise<AdminDashboardData> {
    const { data } = await axiosClient.get<ApiResponse<AdminDashboardData>>(
      ENDPOINTS.DASHBOARD.ADMIN
    );
    return data.data;
  },

  async getOrganizerStats(): Promise<OrganizerDashboardData> {
    const { data } = await axiosClient.get<ApiResponse<OrganizerDashboardData>>(
      ENDPOINTS.DASHBOARD.ORGANIZER
    );
    return data.data;
  },
};

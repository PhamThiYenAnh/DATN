import axiosClient, { ApiResponse } from '@/api/axiosClient';
import { ENDPOINTS } from '@/api/endpoints';
import { NotificationItem } from './types';

export const notificationsApi = {
  async getMyNotifications(): Promise<NotificationItem[]> {
    const { data } = await axiosClient.get<ApiResponse<NotificationItem[]>>(
      ENDPOINTS.NOTIFICATIONS.MY
    );
    return data.data ?? [];
  },

  async markAsRead(id: string): Promise<void> {
    await axiosClient.patch(ENDPOINTS.NOTIFICATIONS.MARK_READ(id));
  },

  async markAllAsRead(): Promise<void> {
    await axiosClient.post(ENDPOINTS.NOTIFICATIONS.MARK_ALL_READ);
  },
};

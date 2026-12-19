import axiosClient, { ApiResponse } from '@/api/axiosClient';
import { ENDPOINTS } from '@/api/endpoints';
import {
  EventRegistrationsSummary,
  RegistrationItem,
  RegistrationRoleType,
} from './types';

export const registrationsApi = {
  async getMyRegistrations(): Promise<RegistrationItem[]> {
    const { data } = await axiosClient.get<ApiResponse<RegistrationItem[]>>(
      ENDPOINTS.REGISTRATIONS.MY
    );
    return data.data;
  },

  async register(
    eventId: string,
    roleType: RegistrationRoleType = 'Participant'
  ): Promise<RegistrationItem> {
    const { data } = await axiosClient.post<ApiResponse<RegistrationItem>>(
      ENDPOINTS.EVENTS.REGISTER(eventId),
      { roleType }
    );
    return data.data;
  },

  async cancel(eventId: string): Promise<RegistrationItem> {
    const { data } = await axiosClient.delete<ApiResponse<RegistrationItem>>(
      ENDPOINTS.EVENTS.REGISTER(eventId)
    );
    return data.data;
  },

  async getEventRegistrations(
    eventId: string,
    studentCode?: string
  ): Promise<EventRegistrationsSummary> {
    const { data } = await axiosClient.get<ApiResponse<EventRegistrationsSummary>>(
      ENDPOINTS.EVENTS.REGISTRATIONS(eventId),
      { params: studentCode ? { studentCode } : undefined }
    );
    return data.data;
  },
};

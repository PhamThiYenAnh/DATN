import axiosClient, { ApiResponse } from '@/api/axiosClient';
import { ENDPOINTS } from '@/api/endpoints';
import {
  EventPermissionsOverview,
  EventStaffPermissionItem,
  PermissionUserLookupItem,
  ScopedEventSummaryItem,
  UpdateManagerPermissionsPayload,
  UpsertStaffPermissionPayload,
} from './types';

export const eventPermissionsApi = {
  async getMyScopedEvents(): Promise<ScopedEventSummaryItem[]> {
    const { data } = await axiosClient.get<ApiResponse<ScopedEventSummaryItem[]>>(
      ENDPOINTS.EVENTS.MY_SCOPED_EVENTS
    );
    return data.data ?? [];
  },

  async getEventPermissions(eventId: string): Promise<EventPermissionsOverview> {
    const { data } = await axiosClient.get<ApiResponse<EventPermissionsOverview>>(
      ENDPOINTS.EVENTS.PERMISSIONS(eventId)
    );
    return data.data;
  },

  async updateManagerPermissions(
    eventId: string,
    payload: UpdateManagerPermissionsPayload
  ): Promise<EventPermissionsOverview> {
    const { data } = await axiosClient.put<ApiResponse<EventPermissionsOverview>>(
      ENDPOINTS.EVENTS.PERMISSIONS_MANAGER(eventId),
      payload
    );
    return data.data;
  },

  async lookupUsers(eventId: string, q?: string): Promise<PermissionUserLookupItem[]> {
    const { data } = await axiosClient.get<ApiResponse<PermissionUserLookupItem[]>>(
      ENDPOINTS.EVENTS.PERMISSIONS_USER_LOOKUP(eventId),
      { params: q?.trim() ? { q: q.trim() } : undefined }
    );
    return data.data ?? [];
  },

  async upsertStaffPermission(
    eventId: string,
    payload: UpsertStaffPermissionPayload
  ): Promise<EventStaffPermissionItem> {
    const { data } = await axiosClient.post<ApiResponse<EventStaffPermissionItem>>(
      ENDPOINTS.EVENTS.PERMISSIONS_STAFF(eventId),
      payload
    );
    return data.data;
  },

  async updateStaffPermission(
    eventId: string,
    userId: string,
    payload: UpsertStaffPermissionPayload
  ): Promise<EventStaffPermissionItem> {
    const { data } = await axiosClient.put<ApiResponse<EventStaffPermissionItem>>(
      ENDPOINTS.EVENTS.PERMISSIONS_STAFF_USER(eventId, userId),
      payload
    );
    return data.data;
  },

  async removeStaffPermission(eventId: string, userId: string): Promise<void> {
    await axiosClient.delete<ApiResponse<unknown>>(
      ENDPOINTS.EVENTS.PERMISSIONS_STAFF_USER(eventId, userId)
    );
  },
};

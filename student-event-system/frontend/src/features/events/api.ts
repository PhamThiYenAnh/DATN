import axiosClient, { ApiResponse, PagedResult } from '@/api/axiosClient';
import { ENDPOINTS } from '@/api/endpoints';
import {
  DrlCategoryItem,
  EventApprovalResult,
  EventDetail,
  EventFilterParams,
  EventSummary,
  OrganizationItem,
  UpsertEventPayload,
} from './types';

export const eventsApi = {
  async list(params: EventFilterParams = {}): Promise<PagedResult<EventSummary>> {
    const { data } = await axiosClient.get<ApiResponse<PagedResult<EventSummary>>>(
      ENDPOINTS.EVENTS.LIST,
      { params }
    );
    return data.data;
  },

  async getById(id: string): Promise<EventDetail> {
    const { data } = await axiosClient.get<ApiResponse<EventDetail>>(
      ENDPOINTS.EVENTS.DETAIL(id)
    );
    return data.data;
  },

  async getMyEvents(): Promise<EventSummary[]> {
    const { data } = await axiosClient.get<ApiResponse<EventSummary[]>>(
      ENDPOINTS.EVENTS.MY_EVENTS
    );
    return data.data;
  },

  async getPending(): Promise<EventSummary[]> {
    const { data } = await axiosClient.get<ApiResponse<EventSummary[]>>(
      ENDPOINTS.EVENTS.PENDING
    );
    return data.data;
  },

  async create(payload: UpsertEventPayload): Promise<EventDetail> {
    const { data } = await axiosClient.post<ApiResponse<EventDetail>>(
      ENDPOINTS.EVENTS.CREATE,
      payload
    );
    return data.data;
  },

  async update(id: string, payload: UpsertEventPayload): Promise<EventDetail> {
    const { data } = await axiosClient.put<ApiResponse<EventDetail>>(
      ENDPOINTS.EVENTS.UPDATE(id),
      payload
    );
    return data.data;
  },

  async uploadPoster(file: File): Promise<string> {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await axiosClient.post<ApiResponse<{ posterUrl: string }>>(
      ENDPOINTS.EVENTS.UPLOAD_POSTER,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return data.data.posterUrl;
  },

  async approve(id: string): Promise<EventApprovalResult> {
    const { data } = await axiosClient.patch<ApiResponse<EventApprovalResult>>(
      ENDPOINTS.EVENTS.APPROVE(id)
    );
    return data.data;
  },

  async reject(id: string, reason: string): Promise<EventDetail> {
    const { data } = await axiosClient.patch<ApiResponse<EventDetail>>(
      ENDPOINTS.EVENTS.REJECT(id),
      { reason }
    );
    return data.data;
  },

  async listDrlCategories(): Promise<DrlCategoryItem[]> {
    const { data } = await axiosClient.get<ApiResponse<DrlCategoryItem[]>>(
      ENDPOINTS.CATALOG.DRL_CATEGORIES
    );
    return data.data;
  },

  async listOrganizations(): Promise<OrganizationItem[]> {
    const { data } = await axiosClient.get<ApiResponse<OrganizationItem[]>>(
      ENDPOINTS.CATALOG.ORGANIZATIONS
    );
    return data.data;
  },
};

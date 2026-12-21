import axiosClient, { ApiResponse, PagedResult } from '@/api/axiosClient';
import { ENDPOINTS } from '@/api/endpoints';
import {
  AssignableStaffItem,
  DrlCategoryItem,
  EventApprovalResult,
  EventDetail,
  EventFilterParams,
  EventRecommendationsResponse,
  EventSummary,
  FacultyCatalogItem,
  UpsertEventPayload,
} from './types';
import { SemesterItem } from '@/features/drl/types';

export const eventsApi = {
  async list(params: EventFilterParams = {}): Promise<PagedResult<EventSummary>> {
    const { data } = await axiosClient.get<ApiResponse<PagedResult<EventSummary>>>(
      ENDPOINTS.EVENTS.LIST,
      { params }
    );
    return data.data;
  },

  async getRecommendations(limit = 4): Promise<EventRecommendationsResponse> {
    const { data } = await axiosClient.get<ApiResponse<EventRecommendationsResponse>>(
      ENDPOINTS.EVENTS.RECOMMENDATIONS,
      { params: { limit } }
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

  async getScannerAssignedEvents(): Promise<EventSummary[]> {
    const { data } = await axiosClient.get<ApiResponse<EventSummary[]>>(
      ENDPOINTS.EVENTS.SCANNER_ASSIGNED
    );
    return data.data;
  },

  async listAssignableManagers(): Promise<AssignableStaffItem[]> {
    const { data } = await axiosClient.get<ApiResponse<AssignableStaffItem[]>>(
      ENDPOINTS.EVENTS.ASSIGNABLE_MANAGERS
    );
    return data.data;
  },

  async listAssignableScanners(): Promise<AssignableStaffItem[]> {
    const { data } = await axiosClient.get<ApiResponse<AssignableStaffItem[]>>(
      ENDPOINTS.EVENTS.ASSIGNABLE_SCANNERS
    );
    return data.data;
  },

  async assignManager(id: string, managerUserId: string): Promise<EventDetail> {
    const { data } = await axiosClient.put<ApiResponse<EventDetail>>(
      ENDPOINTS.EVENTS.ASSIGN_MANAGER(id),
      { managerUserId }
    );
    return data.data;
  },

  async assignScanners(id: string, scannerUserIds: string[]): Promise<EventDetail> {
    const { data } = await axiosClient.put<ApiResponse<EventDetail>>(
      ENDPOINTS.EVENTS.ASSIGN_SCANNERS(id),
      { scannerUserIds }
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

  async submitEvent(id: string): Promise<EventDetail> {
    const { data } = await axiosClient.post<ApiResponse<EventDetail>>(
      ENDPOINTS.EVENTS.SUBMIT(id)
    );
    return data.data;
  },

  async cancelEvent(id: string, reason: string): Promise<EventDetail> {
    const { data } = await axiosClient.post<ApiResponse<EventDetail>>(
      ENDPOINTS.EVENTS.CANCEL(id),
      { reason }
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

  async listFaculties(): Promise<FacultyCatalogItem[]> {
    const { data } = await axiosClient.get<ApiResponse<FacultyCatalogItem[]>>(
      ENDPOINTS.CATALOG.FACULTIES
    );
    return data.data;
  },

  async listSemesters(): Promise<SemesterItem[]> {
    const { data } = await axiosClient.get<ApiResponse<SemesterItem[]>>(
      ENDPOINTS.CATALOG.SEMESTERS
    );
    return data.data ?? [];
  },
};

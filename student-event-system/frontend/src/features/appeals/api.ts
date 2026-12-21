import axiosClient, { ApiResponse } from '@/api/axiosClient';
import { ENDPOINTS } from '@/api/endpoints';
import {
  AbsenceAppealItem,
  AppealStatus,
  CreateAbsenceAppealPayload,
  UploadEvidenceResult,
} from './types';

export const appealsApi = {
  async uploadEvidence(file: File): Promise<UploadEvidenceResult> {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await axiosClient.post<ApiResponse<UploadEvidenceResult>>(
      ENDPOINTS.APPEALS.UPLOAD_EVIDENCE,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return data.data;
  },

  async submitAppeal(
    registrationId: string,
    payload: CreateAbsenceAppealPayload
  ): Promise<AbsenceAppealItem> {
    const { data } = await axiosClient.post<ApiResponse<AbsenceAppealItem>>(
      ENDPOINTS.APPEALS.SUBMIT(registrationId),
      payload
    );
    return data.data;
  },

  async list(params?: { status?: AppealStatus; eventId?: string }): Promise<AbsenceAppealItem[]> {
    const { data } = await axiosClient.get<ApiResponse<AbsenceAppealItem[]>>(
      ENDPOINTS.APPEALS.LIST,
      { params }
    );
    return data.data;
  },

  async approve(id: string, reviewNote?: string): Promise<AbsenceAppealItem> {
    const { data } = await axiosClient.post<ApiResponse<AbsenceAppealItem>>(
      ENDPOINTS.APPEALS.APPROVE(id),
      { reviewNote: reviewNote?.trim() || null }
    );
    return data.data;
  },

  async reject(id: string, reviewNote: string): Promise<AbsenceAppealItem> {
    const { data } = await axiosClient.post<ApiResponse<AbsenceAppealItem>>(
      ENDPOINTS.APPEALS.REJECT(id),
      { reviewNote: reviewNote.trim() }
    );
    return data.data;
  },
};

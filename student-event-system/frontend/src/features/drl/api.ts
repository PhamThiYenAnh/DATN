import axiosClient, { ApiResponse } from '@/api/axiosClient';
import { ENDPOINTS } from '@/api/endpoints';
import { DrlSummary, SemesterItem } from './types';

function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export const drlApi = {
  async getMySummary(semesterId?: string): Promise<DrlSummary> {
    const { data } = await axiosClient.get<ApiResponse<DrlSummary>>(ENDPOINTS.DRL.MY_SUMMARY, {
      params: semesterId ? { semesterId } : undefined,
    });
    return data.data;
  },

  async listSemesters(): Promise<SemesterItem[]> {
    const { data } = await axiosClient.get<ApiResponse<SemesterItem[]>>(ENDPOINTS.CATALOG.SEMESTERS);
    return data.data ?? [];
  },

  async downloadEventExcel(eventId: string, fileName: string): Promise<void> {
    const res = await axiosClient.get<Blob>(ENDPOINTS.EVENTS.EXPORT_DRL(eventId), {
      responseType: 'blob',
    });
    triggerBlobDownload(res.data, fileName);
  },

  async downloadAllExcel(semesterId?: string, facultyId?: string): Promise<void> {
    const params: Record<string, string> = {};
    if (semesterId) params.semesterId = semesterId;
    if (facultyId) params.facultyId = facultyId;

    const res = await axiosClient.get<Blob>(ENDPOINTS.DRL.EXPORT_ALL, {
      params,
      responseType: 'blob',
    });
    triggerBlobDownload(res.data, `DRL_ToanTruong_${new Date().toISOString().slice(0, 10)}.xlsx`);
  },
};

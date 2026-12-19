import axiosClient, { ApiResponse } from '@/api/axiosClient';
import { ENDPOINTS } from '@/api/endpoints';
import { DrlSummary } from './types';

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
  async getMySummary(): Promise<DrlSummary> {
    const { data } = await axiosClient.get<ApiResponse<DrlSummary>>(ENDPOINTS.DRL.MY_SUMMARY);
    return data.data;
  },

  async downloadEventExcel(eventId: string, fileName: string): Promise<void> {
    const res = await axiosClient.get<Blob>(ENDPOINTS.EVENTS.EXPORT_DRL(eventId), {
      responseType: 'blob',
    });
    triggerBlobDownload(res.data, fileName);
  },

  async downloadAllExcel(): Promise<void> {
    const res = await axiosClient.get<Blob>(ENDPOINTS.DRL.EXPORT_ALL, {
      responseType: 'blob',
    });
    triggerBlobDownload(res.data, `DRL_ToanTruong_${new Date().toISOString().slice(0, 10)}.xlsx`);
  },
};

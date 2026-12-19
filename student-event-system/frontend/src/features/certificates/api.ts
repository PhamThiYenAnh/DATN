import axiosClient, { ApiResponse } from '@/api/axiosClient';
import { ENDPOINTS } from '@/api/endpoints';
import {
  CertificateItem,
  FeedbackResult,
  PublicCertificateVerification,
  SubmitFeedbackPayload,
} from './types';

export const certificatesApi = {
  async submitFeedback(
    eventId: string,
    payload: SubmitFeedbackPayload
  ): Promise<FeedbackResult> {
    const { data } = await axiosClient.post<ApiResponse<FeedbackResult>>(
      ENDPOINTS.EVENTS.FEEDBACK(eventId),
      payload
    );
    return data.data;
  },

  async getMyCertificates(): Promise<CertificateItem[]> {
    const { data } = await axiosClient.get<ApiResponse<CertificateItem[]>>(
      ENDPOINTS.CERTIFICATES.MY
    );
    return data.data;
  },

  async downloadPdf(certificateId: string, fileName: string): Promise<void> {
    const res = await axiosClient.get<Blob>(ENDPOINTS.CERTIFICATES.DOWNLOAD(certificateId), {
      responseType: 'blob',
    });
    const url = URL.createObjectURL(res.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },

  async verifyPublic(verificationCode: string): Promise<PublicCertificateVerification> {
    const { data } = await axiosClient.get<ApiResponse<PublicCertificateVerification>>(
      ENDPOINTS.CERTIFICATES.PUBLIC_VERIFY(verificationCode)
    );
    return data.data;
  },
};

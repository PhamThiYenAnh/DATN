import axiosClient, { ApiResponse } from '@/api/axiosClient';
import { ENDPOINTS } from '@/api/endpoints';
import {
  CheckInActionResult,
  ConfirmScanPayload,
  DynamicQrCheckType,
  DynamicQrData,
  EventAttendanceSummary,
  ScanDynamicQrPayload,
  ScanTicketPayload,
  SuspiciousCheckInLogItem,
  TicketInspectionResult,
} from './types';

export const checkInApi = {
  async getDynamicQr(
    eventId: string,
    checkType: DynamicQrCheckType = 'CheckIn'
  ): Promise<DynamicQrData> {
    const { data } = await axiosClient.get<ApiResponse<DynamicQrData>>(
      ENDPOINTS.EVENTS.DYNAMIC_QR(eventId),
      { params: { checkType } }
    );
    return data.data;
  },

  async scanDynamic(payload: ScanDynamicQrPayload): Promise<CheckInActionResult> {
    const { data } = await axiosClient.post<ApiResponse<CheckInActionResult>>(
      ENDPOINTS.CHECKINS.SCAN_DYNAMIC,
      payload
    );
    return data.data;
  },

  async inspectTicket(eventId: string, query: string): Promise<TicketInspectionResult> {
    const { data } = await axiosClient.get<ApiResponse<TicketInspectionResult>>(
      ENDPOINTS.CHECKINS.INSPECT_TICKET,
      { params: { eventId, query: query.trim() } }
    );
    return data.data;
  },

  async confirmScan(payload: ConfirmScanPayload): Promise<CheckInActionResult> {
    const { data } = await axiosClient.post<ApiResponse<CheckInActionResult>>(
      ENDPOINTS.CHECKINS.CONFIRM_SCAN,
      payload
    );
    return data.data;
  },

  async scanTicket(payload: ScanTicketPayload): Promise<CheckInActionResult> {
    const { data } = await axiosClient.post<ApiResponse<CheckInActionResult>>(
      ENDPOINTS.CHECKINS.SCAN_TICKET,
      payload
    );
    return data.data;
  },

  async getAttendance(eventId: string): Promise<EventAttendanceSummary> {
    const { data } = await axiosClient.get<ApiResponse<EventAttendanceSummary>>(
      ENDPOINTS.EVENTS.ATTENDANCE(eventId)
    );
    return data.data;
  },

  async getSuspiciousCheckIns(eventId: string): Promise<SuspiciousCheckInLogItem[]> {
    const { data } = await axiosClient.get<ApiResponse<SuspiciousCheckInLogItem[]>>(
      ENDPOINTS.EVENTS.SUSPICIOUS_CHECKINS(eventId)
    );
    return data.data;
  },
};

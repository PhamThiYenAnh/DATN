import axiosClient, { ApiResponse } from '@/api/axiosClient';
import { ENDPOINTS } from '@/api/endpoints';
import { EventParticipantItem } from '@/features/registrations/types';
import {
  CreateVipGuestPayload,
  EventVipGuestItem,
  EventVipGuestList,
  PublicVipTicket,
  UpdateRegistrationTierPayload,
  UpdateVipGuestPayload,
} from './types';

export const vipGuestsApi = {
  async listByEvent(eventId: string): Promise<EventVipGuestList> {
    const { data } = await axiosClient.get<ApiResponse<EventVipGuestList>>(
      ENDPOINTS.EVENTS.VIP_GUESTS(eventId)
    );
    return data.data;
  },

  async create(eventId: string, payload: CreateVipGuestPayload): Promise<EventVipGuestItem> {
    const { data } = await axiosClient.post<ApiResponse<EventVipGuestItem>>(
      ENDPOINTS.EVENTS.VIP_GUESTS(eventId),
      payload
    );
    return data.data;
  },

  async update(
    eventId: string,
    vipGuestId: string,
    payload: UpdateVipGuestPayload
  ): Promise<EventVipGuestItem> {
    const { data } = await axiosClient.put<ApiResponse<EventVipGuestItem>>(
      ENDPOINTS.EVENTS.VIP_GUEST_DETAIL(eventId, vipGuestId),
      payload
    );
    return data.data;
  },

  async cancel(eventId: string, vipGuestId: string): Promise<EventVipGuestItem> {
    const { data } = await axiosClient.delete<ApiResponse<EventVipGuestItem>>(
      ENDPOINTS.EVENTS.VIP_GUEST_DETAIL(eventId, vipGuestId)
    );
    return data.data;
  },

  async updateRegistrationTier(
    registrationId: string,
    payload: UpdateRegistrationTierPayload
  ): Promise<EventParticipantItem> {
    const { data } = await axiosClient.patch<ApiResponse<EventParticipantItem>>(
      ENDPOINTS.REGISTRATIONS.UPDATE_TIER(registrationId),
      payload
    );
    return data.data;
  },

  async getPublicByCode(ticketCode: string): Promise<PublicVipTicket> {
    const { data } = await axiosClient.get<ApiResponse<PublicVipTicket>>(
      ENDPOINTS.VIP_TICKETS.PUBLIC_BY_CODE(ticketCode)
    );
    return data.data;
  },
};

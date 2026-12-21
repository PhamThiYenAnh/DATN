import { EventStatus } from '@/features/events/types';

export type TicketTier = 'Standard' | 'Vip';

export type VipGuestStatus = 'Invited' | 'CheckedIn' | 'CheckedOut' | 'Cancelled';

export interface EventVipGuestItem {
  id: string;
  eventId: string;
  fullName: string;
  titleOrOrganization: string;
  email?: string | null;
  phoneNumber?: string | null;
  seatLabel: string;
  receptionNote?: string | null;
  ticketCode: string;
  status: VipGuestStatus;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  verifiedByName?: string | null;
  createdByName: string;
  createdAt: string;
}

export interface EventVipGuestList {
  eventId: string;
  eventTitle: string;
  vipCapacity: number;
  externalVipCount: number;
  upgradedStudentVipCount: number;
  occupiedVipCount: number;
  remainingVipSeats: number;
  guests: EventVipGuestItem[];
}

export interface CreateVipGuestPayload {
  fullName: string;
  titleOrOrganization: string;
  email?: string | null;
  phoneNumber?: string | null;
  seatLabel?: string | null;
  receptionNote?: string | null;
}

export interface UpdateVipGuestPayload {
  fullName: string;
  titleOrOrganization: string;
  email?: string | null;
  phoneNumber?: string | null;
  seatLabel: string;
  receptionNote?: string | null;
}

export interface UpdateRegistrationTierPayload {
  tier: TicketTier;
  seatLabel?: string | null;
}

export interface PublicVipTicket {
  ticketCode: string;
  fullName: string;
  titleOrOrganization: string;
  seatLabel: string;
  receptionNote?: string | null;
  status: VipGuestStatus;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  eventId: string;
  eventTitle: string;
  eventDescription: string;
  facultyName: string;
  startTime: string;
  endTime: string;
  locationName: string;
  latitude?: number | null;
  longitude?: number | null;
  checkInRadiusMeters: number;
  posterUrl?: string | null;
  eventStatus: EventStatus;
}

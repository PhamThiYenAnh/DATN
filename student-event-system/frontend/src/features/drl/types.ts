export interface DrlCategoryProgress {
  categoryId: string;
  categoryCode: string;
  categoryName: string;
  earnedPoints: number;
  maxPoints: number;
}

export interface DrlAttendedEvent {
  eventId: string;
  eventTitle: string;
  organizationName: string;
  categoryCode: string;
  categoryName: string;
  drlPoints: number;
  startTime: string;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  hasFeedback: boolean;
  certificateId?: string | null;
  certificateVerificationCode?: string | null;
}

export interface DrlSummary {
  totalPoints: number;
  categories: DrlCategoryProgress[];
  attendedEvents: DrlAttendedEvent[];
}

export interface StatusCount {
  status: string;
  count: number;
}

export interface MonthlyEventStat {
  month: string;
  eventCount: number;
  registrationCount: number;
  attendedCount: number;
}

export interface TopOrganization {
  organizationId: string;
  organizationName: string;
  eventCount: number;
  totalRegistrations: number;
}

export interface NoShowWarning {
  studentId: string;
  studentCode?: string | null;
  fullName: string;
  facultyName?: string | null;
  noShowCount: number;
  reputationScore: number;
  lockedUntil?: string | null;
}

export interface AdminDashboardData {
  totalEvents: number;
  pendingApprovalCount: number;
  totalRegistrations: number;
  totalConfirmed: number;
  totalAttended: number;
  totalNoShow: number;
  actualAttendanceRate: number;
  eventsByStatus: StatusCount[];
  monthlyStats: MonthlyEventStat[];
  topOrganizations: TopOrganization[];
  noShowWarnings: NoShowWarning[];
}

export interface RatingBucket {
  stars: number;
  count: number;
}

export interface OrganizerEventAnalytics {
  eventId: string;
  eventTitle: string;
  status: string;
  startTime: string;
  maxCapacity: number;
  confirmedCount: number;
  attendedCount: number;
  checkInRate: number;
  averageRating: number;
  feedbackCount: number;
  ratingDistribution: RatingBucket[];
}

export interface OrganizerDashboardData {
  organizationName: string;
  totalEvents: number;
  approvedEvents: number;
  pendingEvents: number;
  overallAttendanceRate: number;
  overallAverageRating: number;
  overallRatingDistribution: RatingBucket[];
  events: OrganizerEventAnalytics[];
}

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

export interface TopFaculty {
  facultyId: string;
  facultyName: string;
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
  topFaculties: TopFaculty[];
  noShowWarnings: NoShowWarning[];
}

export interface RatingBucket {
  stars: number;
  count: number;
}

export interface ManagerEventAnalytics {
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
  assignedScannerCount: number;
  ratingDistribution: RatingBucket[];
}

export interface ManagerDashboardData {
  managerName: string;
  facultyName: string;
  totalEvents: number;
  approvedEvents: number;
  pendingEvents: number;
  totalAssignedScanners: number;
  overallAttendanceRate: number;
  overallAverageRating: number;
  overallRatingDistribution: RatingBucket[];
  events: ManagerEventAnalytics[];
}

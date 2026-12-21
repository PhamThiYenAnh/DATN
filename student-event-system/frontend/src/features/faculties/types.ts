import { EventSummary } from '@/features/events/types';

export interface FacultyProfile {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  contactEmail?: string | null;
  totalOrganizedEvents: number;
  totalAttendedStudents: number;
  averageRating: number;
  totalFeedbacks: number;
  followerCount: number;
  isFollowedByMe: boolean;
  upcomingEvents: EventSummary[];
  completedEvents: EventSummary[];
}

export interface FacultyFollowResult {
  facultyId: string;
  isFollowed: boolean;
  followerCount: number;
}

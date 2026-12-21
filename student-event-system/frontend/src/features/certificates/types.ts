export interface SubmitFeedbackPayload {
  rating: number;
  comment?: string;
  surveyAnswers?: Record<string, unknown>;
  isAnonymous?: boolean;
}

export interface FeedbackResult {
  feedbackId: string;
  registrationId: string;
  rating: number;
  comment?: string | null;
  certificateId: string;
  verificationCode: string;
  issuedAt: string;
  isAnonymous: boolean;
}

export interface RatingDistributionItem {
  rating: number;
  count: number;
  percentage: number;
}

export interface SurveyOptionStat {
  answer: string;
  count: number;
  percentage: number;
}

export interface SurveyQuestionSummary {
  questionKey: string;
  options: SurveyOptionStat[];
}

export interface FeedbackAnalyticsItem {
  id: string;
  rating: number;
  comment?: string | null;
  isAnonymous: boolean;
  studentFullName: string;
  studentCode?: string | null;
  surveyAnswers: Record<string, string>;
  createdAt: string;
}

export interface EventFeedbackAnalytics {
  eventId: string;
  eventTitle: string;
  totalAttended: number;
  totalFeedbacks: number;
  responseRatePercent: number;
  averageRating: number;
  ratingDistribution: RatingDistributionItem[];
  surveyBreakdown: SurveyQuestionSummary[];
  feedbacks: FeedbackAnalyticsItem[];
}

export interface CertificateItem {
  id: string;
  registrationId: string;
  eventId: string;
  eventTitle: string;
  facultyName: string;
  eventStartTime: string;
  verificationCode: string;
  pdfUrl: string;
  issuedAt: string;
}

export interface PublicCertificateVerification {
  isValid: boolean;
  verificationCode: string;
  studentName: string;
  studentCode?: string | null;
  eventTitle: string;
  facultyName: string;
  eventStartTime: string;
  issuedAt: string;
}

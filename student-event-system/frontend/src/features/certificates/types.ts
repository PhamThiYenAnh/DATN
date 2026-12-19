export interface SubmitFeedbackPayload {
  rating: number;
  comment?: string;
  surveyAnswers?: Record<string, unknown>;
}

export interface FeedbackResult {
  feedbackId: string;
  registrationId: string;
  rating: number;
  comment?: string | null;
  certificateId: string;
  verificationCode: string;
  issuedAt: string;
}

export interface CertificateItem {
  id: string;
  registrationId: string;
  eventId: string;
  eventTitle: string;
  organizationName: string;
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
  organizationName: string;
  eventStartTime: string;
  issuedAt: string;
}

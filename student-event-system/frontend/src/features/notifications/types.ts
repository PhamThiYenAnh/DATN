export type NotificationType =
  | 'System'
  | 'RegistrationConfirmed'
  | 'WaitlistPromoted'
  | 'EventReminder'
  | 'EventStatusChanged'
  | 'CheckInConfirmed'
  | 'CertificateIssued'
  | 'ReputationUpdated';

export interface NotificationItem {
  id: string;
  title: string;
  content: string;
  type: NotificationType;
  isRead: boolean;
  referenceUrl?: string | null;
  createdAt: string;
}

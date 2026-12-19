export const ENDPOINTS = {
  AUTH: {
    LOGIN: '/auth/login',
    REGISTER: '/auth/register',
    REFRESH: '/auth/refresh',
    LOGOUT: '/auth/logout',
    ME: '/auth/me',
  },
  EVENTS: {
    LIST: '/events',
    DETAIL: (id: string) => `/events/${id}`,
    CREATE: '/events',
    UPDATE: (id: string) => `/events/${id}`,
    UPLOAD_POSTER: '/events/upload-poster',
    MY_EVENTS: '/events/my-events',
    PENDING: '/events/pending',
    APPROVE: (id: string) => `/events/${id}/approve`,
    REJECT: (id: string) => `/events/${id}/reject`,
    REGISTER: (eventId: string) => `/events/${eventId}/register`,
    REGISTRATIONS: (eventId: string) => `/events/${eventId}/registrations`,
    DYNAMIC_QR: (eventId: string) => `/events/${eventId}/dynamic-qr`,
    ATTENDANCE: (eventId: string) => `/events/${eventId}/attendance`,
    EXPORT_DRL: (eventId: string) => `/events/${eventId}/export-drl`,
    FEEDBACK: (eventId: string) => `/events/${eventId}/feedback`,
  },
  CATALOG: {
    DRL_CATEGORIES: '/drl-categories',
    FACULTIES: '/faculties',
    ORGANIZATIONS: '/organizations',
  },
  NOTIFICATIONS: {
    MY: '/notifications/my',
    MARK_READ: (id: string) => `/notifications/${id}/read`,
    MARK_ALL_READ: '/notifications/read-all',
  },
  REGISTRATIONS: {
    MY: '/registrations/my',
  },
  CHECKINS: {
    SCAN_DYNAMIC: '/checkins/scan-dynamic',
    SCAN_TICKET: '/checkins/scan-ticket',
  },
  DRL: {
    MY_SUMMARY: '/drl/my-summary',
    EXPORT_ALL: '/drl/export-all',
  },
  CERTIFICATES: {
    MY: '/certificates/my',
    DOWNLOAD: (id: string) => `/certificates/${id}/download`,
    PUBLIC_VERIFY: (code: string) => `/public/certificates/verify/${encodeURIComponent(code)}`,
  },
  DASHBOARD: {
    ADMIN: '/dashboard/admin',
    ORGANIZER: '/dashboard/organizer',
  },
  HEALTH: '/health',
} as const;

import * as signalR from '@microsoft/signalr';
import { NotificationType } from '@/features/notifications/types';
import { useAuthStore } from '@/store/authStore';

export interface RealtimeNotificationPayload {
  id: string;
  title: string;
  content: string;
  type: NotificationType;
  referenceUrl?: string | null;
  createdAt: string;
}

export interface RealtimeAttendancePayload {
  eventId: string;
  checkedInCount: number;
  completedCount: number;
  totalEligible: number;
  studentFullName: string;
  studentCode?: string | null;
  checkType: string;
  timestamp: string;
}

type NotificationHandler = (payload: RealtimeNotificationPayload) => void;
type AttendanceHandler = (payload: RealtimeAttendancePayload) => void;

const STOP_GRACE_MS = 350;

class RealtimeClient {
  private connection: signalR.HubConnection | null = null;
  private startPromise: Promise<void> | null = null;
  private stopTimer: number | null = null;
  private connectedToken: string | null = null;
  private notificationListeners = new Set<NotificationHandler>();
  private attendanceListeners = new Map<string, Set<AttendanceHandler>>();

  private getHubUrl(): string {
    const apiBase = import.meta.env.VITE_API_BASE_URL || '/api';
    if (apiBase.startsWith('http://') || apiBase.startsWith('https://')) {
      return `${apiBase.replace(/\/api\/?$/, '')}/hubs/realtime`;
    }
    return '/hubs/realtime';
  }

  private cancelScheduledStop() {
    if (this.stopTimer !== null) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
  }

  private hasActiveListeners(): boolean {
    return this.notificationListeners.size > 0 || this.attendanceListeners.size > 0;
  }

  private async gracefullyStopConnection(
    conn: signalR.HubConnection,
    inFlightStart: Promise<void> | null
  ): Promise<void> {
    if (inFlightStart) {
      // Wait for negotiation to settle so SignalR never logs "stopped during negotiation"
      await inFlightStart.catch(() => {});
    }
    if (conn.state !== signalR.HubConnectionState.Disconnected) {
      await conn.stop().catch(() => {});
    }
  }

  private ensureConnection(): signalR.HubConnection | null {
    this.cancelScheduledStop();

    const token = useAuthStore.getState().accessToken;
    if (!token) {
      return null;
    }

    // If user switched accounts (JWT changed), tear down stale connection cleanly
    if (this.connection && this.connectedToken && this.connectedToken !== token) {
      const staleConn = this.connection;
      const staleStart = this.startPromise;
      this.connection = null;
      this.startPromise = null;
      this.connectedToken = null;
      void this.gracefullyStopConnection(staleConn, staleStart);
    }

    if (!this.connection) {
      this.connectedToken = token;
      const conn = new signalR.HubConnectionBuilder()
        .withUrl(this.getHubUrl(), {
          accessTokenFactory: () => useAuthStore.getState().accessToken ?? '',
        })
        .withAutomaticReconnect([0, 2000, 5000, 10000])
        .configureLogging(signalR.LogLevel.None)
        .build();

      conn.on('NotificationReceived', (payload: RealtimeNotificationPayload) => {
        this.notificationListeners.forEach((fn) => fn(payload));
      });

      conn.on('AttendanceUpdated', (payload: RealtimeAttendancePayload) => {
        const roomSet = this.attendanceListeners.get(payload.eventId);
        roomSet?.forEach((fn) => fn(payload));
      });

      conn.onreconnected(() => {
        for (const eventId of this.attendanceListeners.keys()) {
          conn.invoke('JoinEventRoom', eventId).catch(() => {});
        }
      });

      this.connection = conn;
    }

    if (
      this.connection.state === signalR.HubConnectionState.Disconnected &&
      !this.startPromise
    ) {
      const targetConn = this.connection;
      this.startPromise = targetConn
        .start()
        .catch(() => {
          // Graceful fallback: REST polling still works if WebSocket is unavailable
        })
        .finally(() => {
          if (this.connection === targetConn) {
            this.startPromise = null;
          }
        });
    }

    return this.connection;
  }

  private async waitConnected(): Promise<signalR.HubConnection | null> {
    const conn = this.ensureConnection();
    if (!conn) return null;
    if (this.startPromise) {
      await this.startPromise;
    }
    return conn.state === signalR.HubConnectionState.Connected ? conn : null;
  }

  /**
   * Defers teardown briefly so React 18 StrictMode double-mount/unmount cycles
   * reuse the active connection without aborting SignalR negotiation mid-flight.
   */
  private scheduleStopIfUnused() {
    if (this.hasActiveListeners() || !this.connection) {
      return;
    }

    this.cancelScheduledStop();
    this.stopTimer = window.setTimeout(() => {
      this.stopTimer = null;
      if (this.hasActiveListeners() || !this.connection) {
        return;
      }

      const conn = this.connection;
      const inFlightStart = this.startPromise;
      this.connection = null;
      this.startPromise = null;
      this.connectedToken = null;

      void this.gracefullyStopConnection(conn, inFlightStart);
    }, STOP_GRACE_MS);
  }

  subscribeNotifications(handler: NotificationHandler): () => void {
    this.notificationListeners.add(handler);
    this.ensureConnection();

    return () => {
      this.notificationListeners.delete(handler);
      this.scheduleStopIfUnused();
    };
  }

  subscribeEventAttendance(eventId: string, handler: AttendanceHandler): () => void {
    let set = this.attendanceListeners.get(eventId);
    const isFirstForRoom = !set;
    if (!set) {
      set = new Set<AttendanceHandler>();
      this.attendanceListeners.set(eventId, set);
    }
    set.add(handler);

    if (isFirstForRoom) {
      void this.waitConnected().then((conn) => {
        if (conn && this.attendanceListeners.has(eventId)) {
          conn.invoke('JoinEventRoom', eventId).catch(() => {});
        }
      });
    } else {
      this.cancelScheduledStop();
    }

    return () => {
      const currentSet = this.attendanceListeners.get(eventId);
      if (currentSet) {
        currentSet.delete(handler);
        if (currentSet.size === 0) {
          this.attendanceListeners.delete(eventId);
          if (this.connection?.state === signalR.HubConnectionState.Connected) {
            this.connection.invoke('LeaveEventRoom', eventId).catch(() => {});
          }
        }
      }
      this.scheduleStopIfUnused();
    };
  }
}

export const realtimeClient = new RealtimeClient();

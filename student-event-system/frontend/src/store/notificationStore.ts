import { create } from 'zustand';

export interface AppNotification {
  id: string;
  title: string;
  content: string;
  type: 'info' | 'success' | 'warning' | 'error';
  isRead: boolean;
  createdAt: string;
}

interface NotificationState {
  items: AppNotification[];
  unreadCount: number;
  push: (item: Omit<AppNotification, 'id' | 'isRead' | 'createdAt'>) => void;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  clear: () => void;
}

export const useNotificationStore = create<NotificationState>((set) => ({
  items: [],
  unreadCount: 0,
  push: (item) =>
    set((state) => {
      const next: AppNotification = {
        ...item,
        id: crypto.randomUUID(),
        isRead: false,
        createdAt: new Date().toISOString(),
      };
      const items = [next, ...state.items].slice(0, 50);
      return { items, unreadCount: items.filter((n) => !n.isRead).length };
    }),
  markAsRead: (id) =>
    set((state) => {
      const items = state.items.map((n) => (n.id === id ? { ...n, isRead: true } : n));
      return { items, unreadCount: items.filter((n) => !n.isRead).length };
    }),
  markAllAsRead: () =>
    set((state) => ({
      items: state.items.map((n) => ({ ...n, isRead: true })),
      unreadCount: 0,
    })),
  clear: () => set({ items: [], unreadCount: 0 }),
}));

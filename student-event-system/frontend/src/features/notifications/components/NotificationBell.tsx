import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { notificationsApi } from '@/features/notifications/api';
import { NotificationItem } from '@/features/notifications/types';
import { realtimeClient } from '@/services/realtimeClient';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/formatDate';

export function NotificationBell() {
  const navigate = useNavigate();
  const accessToken = useAuthStore((s) => s.accessToken);
  const containerRef = useRef<HTMLDivElement>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const items = await notificationsApi.getMyNotifications();
      setNotifications(items);
    } catch {
      // Silently ignore transient polling failures
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!accessToken) return;
    const unsubscribe = realtimeClient.subscribeNotifications((payload) => {
      setNotifications((prev) => {
        if (prev.some((item) => item.id === payload.id)) {
          return prev;
        }
        return [
          {
            id: payload.id,
            title: payload.title,
            content: payload.content,
            type: payload.type,
            isRead: false,
            referenceUrl: payload.referenceUrl ?? null,
            createdAt: payload.createdAt,
          },
          ...prev,
        ].slice(0, 50);
      });
      toast.info(`${payload.title}: ${payload.content}`);
    });

    return () => {
      unsubscribe();
    };
  }, [accessToken]);

  useEffect(() => {
    if (!open) return;

    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  function handleToggle() {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        void loadNotifications();
      }
      return next;
    });
  }

  async function handleNotificationClick(item: NotificationItem) {
    if (!item.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
      );
      await notificationsApi.markAsRead(item.id).catch(() => {});
    }

    setOpen(false);
    if (item.referenceUrl) {
      navigate(item.referenceUrl);
    }
  }

  async function handleMarkAllRead() {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    await notificationsApi.markAllAsRead().catch(() => {});
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        className="relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#EFEAE4] bg-[#FAF7F4] text-[#5C534D] transition-colors hover:border-[#F36F21]/40 hover:bg-[#FDEEE3] hover:text-[#E05A10] dark:border-[#2B2623] dark:bg-[#211E1B] dark:text-[#C7BEB6] dark:hover:border-[#FF944D]/40 dark:hover:bg-[#2A2420] dark:hover:text-[#FF944D]"
        aria-label={unreadCount > 0 ? `Thông báo (${unreadCount} chưa đọc)` : 'Thông báo'}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute right-1.5 top-1.5 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-[#F36F21] ring-2 ring-white dark:ring-[#161412]" />
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Danh sách thông báo"
          className="fixed inset-x-3 top-16 z-50 rounded-2xl border border-[#EFEAE4] bg-white p-3 shadow-xl dark:border-[#2B2623] dark:bg-[#1B1917] sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96"
        >
          <div className="mb-2 flex items-center justify-between border-b border-[#EFEAE4] pb-2 dark:border-[#2B2623]">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-[#181512] dark:text-[#FAF6F3]">Thông báo</span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[#FDEEE3] px-2 py-0.5 text-[11px] font-semibold text-[#E05A10] dark:bg-[#F36F21]/20 dark:text-[#FF944D]">
                  {unreadCount} chưa đọc
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#E05A10] hover:underline dark:text-[#FF944D]"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Đánh dấu đã đọc
              </button>
            )}
          </div>

          <div className="max-h-80 space-y-1.5 overflow-y-auto">
            {loading && notifications.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#7A7068] dark:text-[#9C9289]">
                Đang tải thông báo...
              </p>
            ) : notifications.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#7A7068] dark:text-[#9C9289]">
                Chưa có thông báo mới.
              </p>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => void handleNotificationClick(n)}
                  className={cn(
                    'block w-full rounded-xl p-2.5 text-left text-xs transition-colors',
                    n.isRead
                      ? 'bg-[#FAF7F4] text-[#5C534D] hover:bg-[#F3EFEA] dark:bg-[#211E1B] dark:text-[#C7BEB6] dark:hover:bg-[#272320]'
                      : 'bg-[#FFF5EE] text-[#181512] hover:bg-[#FDEEE3] dark:bg-[#F36F21]/14 dark:text-[#FAF6F3] dark:hover:bg-[#F36F21]/22'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold leading-snug">{n.title}</p>
                    {!n.isRead && (
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#F36F21] dark:bg-[#FF944D]" />
                    )}
                  </div>
                  <p className="mt-0.5 leading-snug text-[#5C534D] dark:text-[#C7BEB6]">{n.content}</p>
                  <p className="mt-1 text-[10px] text-[#7A7068] dark:text-[#9C9289]">
                    {formatDateTime(n.createdAt)}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

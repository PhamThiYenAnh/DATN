import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BellOutlined, CheckOutlined } from '@ant-design/icons';
import { Badge, Button, Empty, List, Popover, Tag, Tooltip, Typography, theme } from 'antd';
import { notificationsApi } from '@/features/notifications/api';
import { NotificationItem } from '@/features/notifications/types';
import { realtimeClient } from '@/services/realtimeClient';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';

const { Text } = Typography;

export function NotificationBell() {
  const navigate = useNavigate();
  const { token } = theme.useToken();
  const accessToken = useAuthStore((s) => s.accessToken);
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

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (nextOpen) {
      void loadNotifications();
    }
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

  const popoverContent = (
    <div style={{ width: 372, maxWidth: 'calc(100vw - 24px)' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 16px',
          borderBottom: `1px solid ${token.colorBorderSecondary}`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Text strong style={{ fontSize: 14 }}>
            Thông báo
          </Text>
          {unreadCount > 0 ? (
            <Tag color="orange" bordered={false} style={{ marginInlineEnd: 0, fontSize: 11 }}>
              {unreadCount} chưa đọc
            </Tag>
          ) : null}
        </div>
        {unreadCount > 0 ? (
          <Button
            type="link"
            size="small"
            icon={<CheckOutlined />}
            onClick={() => void handleMarkAllRead()}
            style={{ paddingInline: 4, fontSize: 12 }}
          >
            Đánh dấu đã đọc
          </Button>
        ) : null}
      </div>

      <div style={{ maxHeight: 360, overflowY: 'auto' }}>
        <List<NotificationItem>
          dataSource={notifications}
          loading={loading && notifications.length === 0}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Chưa có thông báo mới"
                style={{ marginBlock: 24 }}
              />
            ),
          }}
          renderItem={(item) => (
            <List.Item
              key={item.id}
              style={{
                padding: 0,
                borderBlockEnd: `1px solid ${token.colorBorderSecondary}`,
              }}
            >
              <button
                type="button"
                onClick={() => void handleNotificationClick(item)}
                className={
                  item.isRead
                    ? 'w-full cursor-pointer border-0 text-left transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.04]'
                    : 'w-full cursor-pointer border-0 text-left transition-colors hover:brightness-[0.98] dark:hover:brightness-110'
                }
                style={{
                  display: 'block',
                  padding: '11px 16px',
                  backgroundColor: item.isRead ? 'transparent' : token.colorPrimaryBg,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <Text
                    strong={!item.isRead}
                    style={{
                      fontSize: 13,
                      lineHeight: 1.4,
                      color: item.isRead ? token.colorTextSecondary : token.colorText,
                    }}
                  >
                    {item.title}
                  </Text>
                  {!item.isRead ? (
                    <Badge
                      color={token.colorPrimary}
                      style={{ flexShrink: 0, marginTop: 2 }}
                    />
                  ) : null}
                </div>
                <Text
                  type="secondary"
                  style={{
                    display: 'block',
                    marginTop: 3,
                    fontSize: 12,
                    lineHeight: 1.45,
                  }}
                >
                  {item.content}
                </Text>
                <Text
                  type="secondary"
                  style={{
                    display: 'block',
                    marginTop: 4,
                    fontSize: 11,
                    color: token.colorTextTertiary,
                  }}
                >
                  {formatDateTime(item.createdAt)}
                </Text>
              </button>
            </List.Item>
          )}
        />
      </div>
    </div>
  );

  const ariaLabel = unreadCount > 0 ? `Thông báo (${unreadCount} chưa đọc)` : 'Thông báo';

  return (
    <Popover
      content={popoverContent}
      trigger="click"
      placement="bottomRight"
      open={open}
      onOpenChange={handleOpenChange}
      arrow={false}
      styles={{ body: { padding: 0 } }}
    >
      <Tooltip title="Thông báo">
        <Badge count={unreadCount} size="small" overflowCount={99} offset={[-3, 4]}>
          <Button
            type="text"
            aria-label={ariaLabel}
            aria-expanded={open}
            icon={<BellOutlined style={{ fontSize: 16 }} />}
            style={{
              width: 34,
              height: 34,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          />
        </Badge>
      </Tooltip>
    </Popover>
  );
}

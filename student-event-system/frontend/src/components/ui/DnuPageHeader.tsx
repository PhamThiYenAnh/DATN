import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { Button, Space, Typography, theme } from 'antd';
import { cn } from '@/utils/cn';

const { Text } = Typography;

export interface DnuPageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  backTo?: string;
  backLabel?: string;
  onBack?: () => void;
  tags?: ReactNode;
  extra?: ReactNode;
  bordered?: boolean;
  className?: string;
}

export function DnuPageHeader({
  title,
  subtitle,
  backTo,
  backLabel = 'Quay lại',
  onBack,
  tags,
  extra,
  bordered = false,
  className,
}: DnuPageHeaderProps) {
  const { token } = theme.useToken();

  const backControl = backTo ? (
    <Link to={backTo} className="inline-block">
      <Button
        type="text"
        size="small"
        icon={<ArrowLeftOutlined aria-hidden="true" />}
        style={{ paddingInline: 4, color: token.colorTextSecondary }}
      >
        {backLabel}
      </Button>
    </Link>
  ) : onBack ? (
    <Button
      type="text"
      size="small"
      icon={<ArrowLeftOutlined aria-hidden="true" />}
      onClick={onBack}
      style={{ paddingInline: 4, color: token.colorTextSecondary }}
    >
      {backLabel}
    </Button>
  ) : null;

  return (
    <div
      className={cn('space-y-1.5', bordered && 'pb-4', className)}
      style={bordered ? { borderBottom: `1px solid ${token.colorBorderSecondary}` } : undefined}
    >
      {backControl ? <div>{backControl}</div> : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1
              className="m-0 text-[22px] font-bold leading-snug tracking-tight"
              style={{ color: token.colorText }}
            >
              {title}
            </h1>
            {tags ? (
              <Space size={6} wrap>
                {tags}
              </Space>
            ) : null}
          </div>
          {subtitle ? (
            <Text type="secondary" style={{ display: 'block', fontSize: 13.5, lineHeight: 1.5 }}>
              {subtitle}
            </Text>
          ) : null}
        </div>

        {extra ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:pt-0.5">{extra}</div>
        ) : null}
      </div>
    </div>
  );
}

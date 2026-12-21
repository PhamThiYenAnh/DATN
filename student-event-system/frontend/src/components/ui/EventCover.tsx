import { useState } from 'react';
import { cn } from '@/utils/cn';

interface EventCoverProps {
  posterUrl?: string | null;
  title: string;
  drlCategoryName?: string | null;
  facultyName?: string | null;
  className?: string;
  size?: 'card' | 'hero';
  priority?: boolean;
}

const DNU_REAL_EVENT_PHOTOS = {
  chaoTanK20: '/assets/dnu/real/chao-tan-k20.jpg',
  chaoTanK19: '/assets/dnu/real/chao-tan-k19.jpg',
  giotHong: '/assets/dnu/real/giot-hong-dai-nam.jpg',
  tamBanh: '/assets/dnu/real/tam-banh-nghia-tinh.jpg',
  jobFair: '/assets/dnu/real/dnu-job-fair.jpg',
  hoiThaoAi: '/assets/dnu/real/hoi-thao-cntt-ai.jpg',
  daiNamGames: '/assets/dnu/real/dainam-games.jpg',
  nckhSv: '/assets/dnu/real/nckh-sinh-vien-dnu.jpg',
} as const;

const FALLBACK_GALLERY = [
  DNU_REAL_EVENT_PHOTOS.chaoTanK20,
  DNU_REAL_EVENT_PHOTOS.hoiThaoAi,
  DNU_REAL_EVENT_PHOTOS.giotHong,
  DNU_REAL_EVENT_PHOTOS.jobFair,
  DNU_REAL_EVENT_PHOTOS.tamBanh,
  DNU_REAL_EVENT_PHOTOS.daiNamGames,
  DNU_REAL_EVENT_PHOTOS.nckhSv,
  DNU_REAL_EVENT_PHOTOS.chaoTanK19,
];

function hashTitle(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function resolveEventPhoto(title: string, categoryName?: string | null): string {
  const titleLower = title.toLowerCase();
  const combined = `${titleLower} ${(categoryName ?? '').toLowerCase()}`;

  if (titleLower.includes('k20') || titleLower.includes('bừng sắc')) {
    return DNU_REAL_EVENT_PHOTOS.chaoTanK20;
  }

  if (titleLower.includes('k19') || titleLower.includes('khát vọng')) {
    return DNU_REAL_EVENT_PHOTOS.chaoTanK19;
  }

  if (
    titleLower.includes('giọt hồng') ||
    titleLower.includes('hiến máu') ||
    titleLower.includes('nhân đạo') ||
    titleLower.includes('y tế')
  ) {
    return DNU_REAL_EVENT_PHOTOS.giotHong;
  }

  if (
    titleLower.includes('tấm bánh') ||
    titleLower.includes('bánh chưng') ||
    titleLower.includes('thiện nguyện') ||
    titleLower.includes('tết')
  ) {
    return DNU_REAL_EVENT_PHOTOS.tamBanh;
  }

  if (
    titleLower.includes('job fair') ||
    titleLower.includes('việc làm') ||
    titleLower.includes('doanh nghiệp') ||
    titleLower.includes('tuyển dụng')
  ) {
    return DNU_REAL_EVENT_PHOTOS.jobFair;
  }

  if (
    titleLower.includes('dainam games') ||
    titleLower.includes('hội thao') ||
    titleLower.includes('bóng đá') ||
    titleLower.includes('thể thao')
  ) {
    return DNU_REAL_EVENT_PHOTOS.daiNamGames;
  }

  if (
    titleLower.includes('nghiên cứu khoa học') ||
    titleLower.includes('nckh') ||
    titleLower.includes('khởi nghiệp')
  ) {
    return DNU_REAL_EVENT_PHOTOS.nckhSv;
  }

  if (
    titleLower.includes('cntt') ||
    titleLower.includes('ai') ||
    titleLower.includes('an toàn thông tin') ||
    titleLower.includes('cloud') ||
    titleLower.includes('hội thảo') ||
    titleLower.includes('workshop')
  ) {
    return DNU_REAL_EVENT_PHOTOS.hoiThaoAi;
  }

  // Category-level fallbacks
  if (combined.includes('tình nguyện') || combined.includes('cộng đồng') || combined.includes('tc4')) {
    return DNU_REAL_EVENT_PHOTOS.tamBanh;
  }
  if (combined.includes('văn hóa') || combined.includes('thể thao') || combined.includes('tc3')) {
    return DNU_REAL_EVENT_PHOTOS.chaoTanK20;
  }
  if (combined.includes('quy chế') || combined.includes('công dân') || combined.includes('tc2')) {
    return DNU_REAL_EVENT_PHOTOS.jobFair;
  }
  if (combined.includes('học tập') || combined.includes('nghiên cứu') || combined.includes('tc1')) {
    return DNU_REAL_EVENT_PHOTOS.hoiThaoAi;
  }

  return FALLBACK_GALLERY[hashTitle(title) % FALLBACK_GALLERY.length];
}

export function EventCover({
  posterUrl,
  title,
  drlCategoryName,
  className,
  size = 'card',
  priority = false,
}: EventCoverProps) {
  const [posterFailed, setPosterFailed] = useState(false);
  const fallbackSrc = resolveEventPhoto(title, drlCategoryName);
  const activeSrc = posterUrl && !posterFailed ? posterUrl : fallbackSrc;
  const isHero = priority || size === 'hero';

  return (
    <img
      src={activeSrc}
      alt={title}
      loading={isHero ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => {
        if (!posterFailed && posterUrl) {
          setPosterFailed(true);
        }
      }}
      className={cn('h-full w-full object-cover object-[center_25%]', className)}
    />
  );
}

import { ReactNode } from 'react';
import { Award, MapPin, QrCode } from 'lucide-react';
import { DnuBrandMark } from '@/components/ui/DnuBrandMark';

interface DnuAuthShellProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  showcaseTitle?: string;
}

const PASS_HIGHLIGHTS = [
  { icon: QrCode, label: 'QR động 30s' },
  { icon: MapPin, label: 'Định vị GPS' },
  { icon: Award, label: 'Cộng điểm ĐRL' },
];

export function DnuAuthShell({
  title,
  subtitle,
  children,
  showcaseTitle = 'Cổng Sự kiện & Điểm rèn luyện Đại học Đại Nam',
}: DnuAuthShellProps) {
  return (
    <div className="min-h-[100svh] w-full bg-white text-stone-900 lg:grid lg:grid-cols-[55%_45%]">
      {/* LEFT 55%: Vibrant Real DNU Campus Showcase (Số 1 Phố Xốm, Hà Đông) */}
      <section className="relative flex min-h-[240px] flex-col justify-between overflow-hidden bg-sky-700 px-6 py-7 text-white sm:px-10 sm:py-9 lg:min-h-[100svh] lg:px-11 lg:py-10">
        <img
          src="/assets/dnu/real/dnu-campus-login-real.jpg"
          alt="Khuôn viên Tòa nhà Trung tâm Trường Đại học Đại Nam — Số 1 Phố Xốm, Phú Lãm, Hà Đông"
          loading="eager"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />

        {/* Preserve authentic daylight architecture & blue sky; ground only the bottom text cleanly */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/25 to-transparent"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-[46%] bg-gradient-to-t from-[#181512]/90 via-[#181512]/48 to-transparent"
        />

        {/* Top Identity Cluster */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="inline-flex items-center gap-3 rounded-2xl border border-white/30 bg-[#181512]/45 px-3.5 py-2 shadow-lg backdrop-blur-md">
            <DnuBrandMark size="sm" variant="orange" />
            <div className="leading-tight">
              <p className="text-xs font-extrabold tracking-wide text-white sm:text-sm">
                DNU · ĐẠI HỌC ĐẠI NAM
              </p>
              <p className="text-[11px] font-medium text-[#FFD0AD]">
                Học để thay đổi
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Headline & Compact Frosted Pass Strip */}
        <div className="relative z-10 mt-10 max-w-lg space-y-3.5 lg:mt-auto">
          <h1 className="text-2xl font-bold leading-tight tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)] sm:text-3xl lg:text-[2.15rem]">
            {showcaseTitle}
          </h1>

          <div className="hidden flex-wrap items-center gap-2 rounded-2xl border border-white/25 bg-[#181512]/35 p-2 shadow-lg backdrop-blur-md sm:inline-flex">
            {PASS_HIGHLIGHTS.map(({ icon: Icon, label }) => (
              <span
                key={label}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Icon className="h-3.5 w-3.5 text-[#FFB07A]" aria-hidden="true" />
                {label}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* RIGHT 45%: Minimal, Clean Pure White #FFFFFF Form Stage */}
      <section className="relative flex flex-col justify-between bg-white text-stone-900 lg:border-l lg:border-stone-200/80">
        <div
          aria-hidden="true"
          className="h-1 w-full bg-gradient-to-r from-[#F36F21] via-[#FF8B42] to-[#FFD0AD]"
        />

        <div className="mx-auto flex w-full max-w-[390px] flex-1 flex-col justify-center px-6 py-10 sm:px-8">
          <div className="mb-7 space-y-5">
            <div className="flex items-center gap-2.5">
              <DnuBrandMark size="sm" variant="orange" />
              <span className="text-base font-extrabold tracking-tight text-stone-900">
                DNU <span className="text-[#F36F21]">UniEvent</span>
              </span>
            </div>

            <div className="space-y-1">
              <h2 className="text-2xl font-bold tracking-tight text-stone-900">{title}</h2>
              {subtitle && <p className="text-sm text-stone-500">{subtitle}</p>}
            </div>
          </div>

          {children}
        </div>

        <footer className="px-6 py-4 text-center text-xs text-stone-400">
          Trường Đại học Đại Nam · Phòng Công tác Sinh viên
        </footer>
      </section>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { ArrowRight, Play, ShieldCheck } from 'lucide-react';
import type { StakeholderRole } from '../types/transport';
import { SchoolBusIcon } from './SchoolBusProgressBar';

interface StartSplashProps {
  onEnter: (initialRole: StakeholderRole) => void;
}

const ROLE_OPTIONS: Array<{ id: StakeholderRole; title: string; subtitle: string }> = [
  { id: 'parents', title: 'Parents', subtitle: 'Biometric scans, absence & safety alerts' },
  { id: 'schools', title: 'Schools', subtitle: 'Fleet map, fuel savings & alert desk' },
  { id: 'drivers', title: 'Driver', subtitle: 'RFID scanner, optimized route & SOS' },
];

export const StartSplash: React.FC<StartSplashProps> = ({ onEnter }) => {
  const [selectedRole, setSelectedRole] = useState<StakeholderRole>('parents');
  const [progress, setProgress] = useState(14);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const start = window.setTimeout(() => setProgress(62), 180);
    const settle = window.setTimeout(() => setProgress(100), 1050);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(settle);
    };
  }, []);

  const handleLaunch = (role: StakeholderRole) => {
    if (exiting) return;
    setSelectedRole(role);
    setProgress(100);
    setExiting(true);
    window.setTimeout(() => {
      onEnter(role);
    }, 500);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        handleLaunch(selectedRole);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div
      className={`fixed inset-0 z-50 bg-gradient-to-b from-[#FFFFFF] via-[#F3F7FD] to-[#E6EFFC] flex flex-col justify-between overflow-hidden transition-opacity duration-500 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      data-testid="start-splash"
      role="dialog"
      aria-modal="true"
      aria-labelledby="splash-heading"
    >
      <div className="pointer-events-none absolute inset-x-0 top-10 h-32 overflow-hidden opacity-75" aria-hidden="true">
        <div className="animate-cloud-slow absolute top-2 w-36 h-10 bg-white rounded-full shadow-xs border border-[#DCE7F7]/70" />
        <div className="animate-cloud-mid absolute top-14 w-24 h-7 bg-white rounded-full shadow-xs border border-[#DCE7F7]/60" style={{ animationDelay: '-9s' }} />
      </div>

      <div className="relative max-w-[1160px] w-full mx-auto px-6 pt-8 flex items-center justify-between">
        <span className="font-display text-xl font-bold tracking-tight text-[#1D4ED8]">
          SafarSafe
        </span>
        <span className="text-xs font-medium text-[#334E7B] flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#1D4ED8]" />
          Core Safety & Routing
        </span>
      </div>

      <div className="relative max-w-[920px] w-full mx-auto px-6 py-8 flex flex-col items-center text-center gap-7">
        <div className="space-y-3 max-w-2xl">
          <h1
            id="splash-heading"
            className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#0F2957] leading-tight"
          >
            Smarter routes. Verified students. Instant alerts.
          </h1>
          <p className="text-sm sm:text-base text-[#334E7B]">
            RFID & biometric attendance, fuel-efficient dynamic route optimization when students skip a ride, and instant sickness, SOS, or accident alerts to parents.
          </p>
        </div>

        <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
          {ROLE_OPTIONS.map((opt) => {
            const active = selectedRole === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setSelectedRole(opt.id);
                  setProgress(100);
                }}
                onDoubleClick={() => handleLaunch(opt.id)}
                className={`p-4 rounded-xl border transition-all duration-200 ${
                  active
                    ? 'bg-white border-[#1D4ED8] shadow-md shadow-[#1D4ED8]/10 -translate-y-0.5'
                    : 'bg-white/80 border-[#DCE7F7] hover:bg-white hover:border-[#93B8F2]'
                }`}
              >
                <div className={`font-display text-sm font-bold ${active ? 'text-[#1D4ED8]' : 'text-[#0F2957]'}`}>
                  {opt.title}
                </div>
                <div className="text-xs text-[#5B7399] mt-1">{opt.subtitle}</div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => handleLaunch(selectedRole)}
          className="inline-flex items-center gap-2.5 px-7 py-3.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-xl shadow-lg shadow-[#1D4ED8]/20 transition-all active:scale-[0.98] min-h-[48px]"
        >
          <Play className="w-4 h-4 fill-current" />
          Enter {ROLE_OPTIONS.find((r) => r.id === selectedRole)?.title} View
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      <div className="relative w-full pb-10 pt-4">
        <div className="max-w-[920px] mx-auto px-6">
          <div className="flex items-center justify-between text-xs text-[#334E7B] mb-2">
            <span className="font-medium">
              {exiting
                ? 'Departing for live route optimization...'
                : progress < 100
                  ? 'Syncing RFID, biometric scans & active routes...'
                  : 'Ready — drag bus or click Enter'}
            </span>
            <span className="font-mono font-semibold text-[#1D4ED8] tabular-nums">
              {Math.round(progress)}%
            </span>
          </div>

          <div className="relative pt-14">
            <svg
              viewBox="0 0 120 56"
              className="w-24 h-12 absolute right-2 bottom-4 text-[#C7DAF7]"
              fill="currentColor"
              aria-hidden="true"
            >
              <rect x="4" y="24" width="22" height="32" rx="2" />
              <rect x="30" y="10" width="46" height="46" rx="2" fill="#BFDBFE" />
              <polygon points="53,0 78,12 28,12" fill="#1D4ED8" opacity="0.22" />
              <rect x="47" y="34" width="12" height="22" fill="#FFFFFF" opacity="0.8" />
              <rect x="80" y="20" width="26" height="36" rx="2" />
            </svg>

            <div className="relative h-4 bg-white border border-[#C9DCF8] rounded-full overflow-hidden shadow-inner">
              <div
                className="absolute inset-y-0 left-0 w-[calc(100%+64px)] flex items-center animate-road-dash opacity-55"
                aria-hidden="true"
              >
                {Array.from({ length: 42 }).map((_, idx) => (
                  <span key={idx} className="w-5 h-[2px] bg-[#93B8F2] mr-4 rounded-full shrink-0" />
                ))}
              </div>
              <div
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#1E40AF] via-[#1D4ED8] to-[#3B82F6] transition-transform duration-700 ease-out rounded-full"
                style={{
                  width: '100%',
                  transformOrigin: 'left center',
                  transform: `scaleX(${(exiting ? 100 : progress) / 100})`,
                }}
              />
            </div>

            <div
              className="absolute pointer-events-none transition-[left,transform] duration-500 ease-in-out"
              style={{
                left: exiting ? 'calc(100% + 140px)' : `clamp(52px, ${progress * 0.88}%, calc(100% - 96px))`,
                top: '0px',
                transform: 'translateX(-50%)',
              }}
            >
              <SchoolBusIcon size="lg" moving />
            </div>

            <input
              type="range"
              min={5}
              max={100}
              value={progress}
              onChange={(e) => setProgress(Number(e.target.value))}
              aria-label="Slide school bus progress bar to explore"
              className="absolute inset-x-0 bottom-0 h-6 opacity-0 cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

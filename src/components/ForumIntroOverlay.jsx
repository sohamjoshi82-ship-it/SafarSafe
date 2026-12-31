import React, { useEffect, useState } from 'react';
import { Building2, Bus, CheckCircle2, ShieldCheck } from 'lucide-react';
import { SchoolBusIcon } from './SchoolBusProgressBar';

const FORUM_META = {
  parents: {
    badge: 'TrackIT · Parents',
    title: 'Parents Forum',
    subtitle: 'Verified biometric boarding updates, live fuel-optimized bus tracking, and instant emergency alerts.',
    accentBg: 'bg-[#FFD21F] text-[#080A0C]',
    accentSoft: 'bg-[#252A2E] border-[#FFD21F]/40 text-[#FFD21F]',
    icon: ShieldCheck,
    highlights: ['Live Boarding Voice Alerts', 'Skip-Stop Route Updates', 'Accident Siren & SOS'],
  },
  schools: {
    badge: 'TrackIT · Schools',
    title: 'Schools Control Room',
    subtitle: 'Unified oversight across active buses, automated fuel savings, and multi-stage alert escalation.',
    accentBg: 'bg-[#FFD21F] text-[#080A0C]',
    accentSoft: 'bg-[#252A2E] border-[#FFD21F]/40 text-[#FFD21F]',
    icon: Building2,
    highlights: ['All-Route Live Fleet Map', 'Fuel, Cost & CO₂ Analytics', 'L1–L4 Alert Escalation'],
  },
  drivers: {
    badge: 'TrackIT · Driver',
    title: 'Driver Console',
    subtitle: 'Simplified student boarding scanner, auto-optimized pickup sequence, and one-tap emergency dispatch.',
    accentBg: 'bg-[#FFD21F] text-[#080A0C]',
    accentSoft: 'bg-[#252A2E] border-[#FFD21F]/40 text-[#FFD21F]',
    icon: Bus,
    highlights: ['RFID & Biometric Scanner', 'Auto-Skipped Empty Stops', 'One-Tap Sickness / SOS'],
  },
};

const TOTAL_DURATION_MS = 3000;
const FADE_DURATION_MS = 400;

export const ForumIntroOverlay = ({ role, onComplete }) => {
  const meta = FORUM_META[role] ?? FORUM_META.parents;
  const Icon = meta.icon;
  const [progress, setProgress] = useState(4);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    setProgress(4);
    setExiting(false);

    const start = Date.now();
    const tick = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min(100, Math.round((elapsed / (TOTAL_DURATION_MS - FADE_DURATION_MS)) * 100));
      setProgress(pct);
    }, 60);

    const fadeTimer = window.setTimeout(() => {
      setProgress(100);
      setExiting(true);
    }, TOTAL_DURATION_MS - FADE_DURATION_MS);

    const doneTimer = window.setTimeout(() => {
      onComplete?.();
    }, TOTAL_DURATION_MS);

    const onKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        setProgress(100);
        setExiting(true);
        window.setTimeout(() => onComplete?.(), 180);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearInterval(tick);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [role, onComplete]);

  const handleSkip = () => {
    if (exiting) return;
    setProgress(100);
    setExiting(true);
    window.setTimeout(() => {
      onComplete?.();
    }, 200);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="forum-intro-title"
      data-testid="forum-intro-overlay"
      className={`fixed inset-0 z-40 flex flex-col items-center justify-center px-4 py-8 bg-[#080A0C]/82 transition-opacity duration-400 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="w-full max-w-[640px] rounded-2xl bg-[#1B1F22]/96 border border-[#2C3237] shadow-2xl p-6 sm:p-8 text-center space-y-6">
        <div className="flex flex-col items-center gap-3">
          <div className={`w-14 h-14 rounded-2xl ${meta.accentBg} flex items-center justify-center shadow-lg`}>
            <Icon className="w-7 h-7" />
          </div>

          <span className={`font-mono inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] font-semibold uppercase tracking-wider border ${meta.accentSoft}`}>
            {meta.badge}
          </span>

          <h2
            id="forum-intro-title"
            className="font-display text-4xl sm:text-5xl font-extrabold tracking-wide uppercase text-[#F5F5F2] leading-none"
          >
            {meta.title}
          </h2>

          <p className="text-xs sm:text-sm text-[#9A9FA3] max-w-md leading-relaxed">
            {meta.subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left">
          {meta.highlights.map((item) => (
            <div
              key={item}
              className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[#252A2E] border border-[#2C3237] text-[11px] font-medium text-[#F5F5F2]"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-[#4ADE80] shrink-0" />
              <span>{item}</span>
            </div>
          ))}
        </div>

        {/* 3-second automatic loading bar with school bus */}
        <div
          role="progressbar"
          aria-label={`Opening ${meta.title}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          className="text-left"
        >
          <div className="flex items-center justify-between text-[11px] text-[#9A9FA3] mb-1 font-mono">
            <span className="font-medium">
              {progress < 100 ? `Preparing ${meta.title}...` : `Welcome to ${meta.title}`}
            </span>
            <span className="font-bold text-[#FFD21F] tabular-nums">{progress}%</span>
          </div>

          <div className="relative pt-9 pointer-events-none select-none">
            <div className="relative h-3 bg-[#111416] border border-[#2C3237] rounded-full overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 w-[calc(100%+64px)] flex items-center animate-road-dash opacity-45"
                aria-hidden="true"
              >
                {Array.from({ length: 28 }).map((_, idx) => (
                  <span key={idx} className="w-5 h-[2px] bg-[#9A9FA3] mr-4 rounded-full shrink-0" />
                ))}
              </div>
              <div
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#D9AF0E] via-[#FFD21F] to-[#FFE05A] transition-transform duration-100 ease-linear rounded-full"
                style={{
                  width: '100%',
                  transformOrigin: 'left center',
                  transform: `scaleX(${progress / 100})`,
                }}
              />
            </div>

            <div
              className="absolute transition-[left] duration-100 ease-linear"
              style={{
                left: `clamp(26px, ${progress}%, calc(100% - 26px))`,
                top: '2px',
                transform: 'translateX(-50%)',
              }}
            >
              <SchoolBusIcon size="md" moving={progress < 100} />
            </div>
          </div>
        </div>

        <div className="flex justify-center">
          <button
            type="button"
            onClick={handleSkip}
            className="font-mono text-xs font-medium text-[#9A9FA3] hover:text-[#FFD21F] transition-colors uppercase tracking-wider"
          >
            Skip intro
          </button>
        </div>
      </div>
    </div>
  );
};

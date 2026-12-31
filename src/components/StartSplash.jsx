import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Music,
  Play,
  ShieldCheck,
  VolumeX,
} from 'lucide-react';
import {
  playLaunchChime,
  startIntroMusic,
  stopIntroMusic,
} from '../utils/soundEffects';
import { SchoolBusIcon } from './SchoolBusProgressBar';

const ROLE_OPTIONS = [
  { id: 'parents', title: 'Parents', subtitle: 'Biometric scans, absence & safety alerts' },
  { id: 'schools', title: 'Schools', subtitle: 'Fleet map, fuel savings & alert desk' },
  { id: 'drivers', title: 'Driver', subtitle: 'RFID scanner, optimized route & SOS' },
];

export const StartSplash = ({ onEnter, onProgressChange, onRolePreview }) => {
  const [selectedRole, setSelectedRole] = useState('parents');
  const [progress, setProgress] = useState(8);
  const [exiting, setExiting] = useState(false);
  const [musicOn, setMusicOn] = useState(true);
  const [musicActive, setMusicActive] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);

  useEffect(() => {
    const timers = [
      window.setTimeout(() => setProgress(38), 220),
      window.setTimeout(() => setProgress(72), 780),
      window.setTimeout(() => setProgress(100), 1450),
    ];
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  useEffect(() => {
    onProgressChange?.(progress / 100);
  }, [progress, onProgressChange]);

  useEffect(() => {
    onRolePreview?.(selectedRole);
  }, [selectedRole, onRolePreview]);

  // Start intro music automatically on first user gesture (zero browser autoplay warnings)
  useEffect(() => {
    if (!musicOn) {
      stopIntroMusic();
      setMusicActive(false);
      return undefined;
    }

    const unlock = (e) => {
      if (e.type === 'pointerdown' && e.target?.closest?.('[data-music-toggle]')) return;
      if (musicOn) {
        const ok = startIntroMusic(true);
        if (ok) setMusicActive(true);
      }
    };

    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });

    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [musicOn]);

  useEffect(() => {
    return () => {
      stopIntroMusic();
    };
  }, []);

  const handleToggleMusic = () => {
    if (musicOn && musicActive) {
      stopIntroMusic();
      setMusicOn(false);
      setMusicActive(false);
    } else {
      setMusicOn(true);
      const ok = startIntroMusic(true);
      setMusicActive(ok);
    }
  };

  const handleLaunch = (role) => {
    if (exiting) return;
    setSelectedRole(role);
    setProgress(100);
    setExiting(true);
    stopIntroMusic();
    playLaunchChime(musicOn);
    window.setTimeout(() => {
      onEnter(role);
    }, 480);
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Enter') {
        handleLaunch(selectedRole);
      } else if (e.key === 'h' || e.key === 'H') {
        setDockOpen((prev) => !prev);
      } else if (e.key === 'm' || e.key === 'M') {
        handleToggleMusic();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div
      className={`fixed inset-0 z-50 bg-transparent flex flex-col justify-between overflow-hidden transition-opacity duration-500 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      data-testid="start-splash"
      role="dialog"
      aria-modal="true"
      aria-labelledby="splash-heading"
    >
      {/* Top minimal chrome bar (solid/rgba surface — no backdrop-blur over WebGL) */}
      <header className="relative z-10 max-w-[1280px] w-full mx-auto px-5 sm:px-6 pt-5 flex items-center justify-between gap-3 pointer-events-none">
        <div className="pointer-events-auto inline-flex items-center gap-3 bg-[#111416]/92 border border-[#2C3237] rounded-xl px-4 py-2 shadow-lg">
          <span className="font-display text-2xl font-extrabold tracking-wide uppercase text-[#FFD21F] leading-none">
            Track<span className="text-[#F5F5F2]">IT</span>
          </span>
          <span className="font-mono hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium text-[#9A9FA3] pl-3 border-l border-[#2C3237] uppercase tracking-wider">
            <ShieldCheck className="w-3.5 h-3.5 text-[#4ADE80]" />
            3D Live Intro
          </span>
        </div>

        <button
          type="button"
          data-music-toggle
          onClick={handleToggleMusic}
          aria-pressed={musicOn && musicActive}
          aria-label={musicOn && musicActive ? 'Mute intro music' : 'Play intro music'}
          className={`font-mono pointer-events-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold shadow-lg transition-colors ${
            musicOn
              ? 'bg-[#FFD21F] text-[#080A0C] border-[#FFD21F] hover:bg-[#E6BC10]'
              : 'bg-[#1B1F22]/92 text-[#F5F5F2] border-[#2C3237] hover:bg-[#252A2E]'
          }`}
        >
          {musicOn ? <Music className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          <span>{musicOn ? (musicActive ? 'Intro Music On' : 'Tap for Music') : 'Music Off'}</span>
        </button>
      </header>

      {/* Upper-center title strip keeping the center 3D scene unobstructed */}
      <div className="relative z-10 max-w-[820px] w-full mx-auto px-6 pt-2 text-center pointer-events-none mb-auto">
        <div className="inline-block rounded-2xl bg-[#111416]/86 border border-[#2C3237] px-6 py-4 shadow-2xl">
          <h1
            id="splash-heading"
            className="font-display text-3xl sm:text-5xl font-extrabold tracking-wide uppercase text-[#F5F5F2] leading-[1.02]"
          >
            Smarter routes. <span className="text-[#FFD21F]">Verified students.</span> Instant alerts.
          </h1>
          <p className="text-xs sm:text-sm text-[#9A9FA3] mt-2 max-w-xl mx-auto">
            Move your cursor to orbit the 3D school bus route or click anywhere to pulse the GPS radar.
          </p>
        </div>
      </div>

      {/* Collapsible unified bottom control dock */}
      <div className="relative z-10 w-full flex flex-col items-center px-4 pb-4 sm:pb-6 pointer-events-none">
        <button
          type="button"
          onClick={() => setDockOpen((prev) => !prev)}
          aria-expanded={dockOpen}
          className="font-mono pointer-events-auto mb-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1B1F22]/94 border border-[#2C3237] text-[11px] font-semibold text-[#9A9FA3] hover:text-[#FFD21F] shadow-lg transition-colors"
        >
          {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          {dockOpen ? 'Hide Controls' : 'Show Controls'}
        </button>

        {dockOpen && (
          <div className="pointer-events-auto w-full max-w-[940px] rounded-2xl bg-[#111416]/94 border border-[#2C3237] shadow-2xl px-4 sm:px-6 py-4 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-stretch">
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
                    className={`p-3 rounded-xl border text-left transition-all duration-200 ${
                      active
                        ? 'bg-[#252A2E] border-[#FFD21F] shadow-xs'
                        : 'bg-[#1B1F22] border-[#2C3237] hover:border-[#4B535A]'
                    }`}
                  >
                    <div className={`font-display text-xl font-bold uppercase tracking-wide leading-tight ${active ? 'text-[#FFD21F]' : 'text-[#F5F5F2]'}`}>
                      {opt.title}
                    </div>
                    <div className="text-[11px] text-[#9A9FA3] mt-0.5 leading-snug">{opt.subtitle}</div>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => handleLaunch(selectedRole)}
                className="font-mono inline-flex items-center justify-center gap-2 px-5 py-3 text-xs font-bold uppercase tracking-wide text-[#080A0C] bg-[#FFD21F] hover:bg-[#E6BC10] rounded-xl transition-all active:scale-[0.98]"
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span>Enter {ROLE_OPTIONS.find((r) => r.id === selectedRole)?.title}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>

            {/* Automatic school bus loading progress bar */}
            <div
              role="progressbar"
              aria-label="TrackIT loading progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress)}
            >
              <div className="flex items-center justify-between text-[11px] text-[#9A9FA3] mb-1 font-mono">
                <span className="font-medium">
                  {exiting
                    ? 'Departing for live route optimization...'
                    : progress < 100
                      ? 'Loading RFID, biometric scans & active routes...'
                      : 'Ready — click Enter to launch TrackIT'}
                </span>
                <span className="font-bold text-[#FFD21F] tabular-nums">
                  {Math.round(progress)}%
                </span>
              </div>

              <div className="relative pt-10 pointer-events-none select-none">
                <div className="relative h-3.5 bg-[#1B1F22] border border-[#2C3237] rounded-full overflow-hidden">
                  <div
                    className="absolute inset-y-0 left-0 w-[calc(100%+64px)] flex items-center animate-road-dash opacity-45"
                    aria-hidden="true"
                  >
                    {Array.from({ length: 42 }).map((_, idx) => (
                      <span key={idx} className="w-5 h-[2px] bg-[#9A9FA3] mr-4 rounded-full shrink-0" />
                    ))}
                  </div>
                  <div
                    className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#D9AF0E] via-[#FFD21F] to-[#FFE05A] transition-transform duration-700 ease-out rounded-full"
                    style={{
                      width: '100%',
                      transformOrigin: 'left center',
                      transform: `scaleX(${(exiting ? 100 : progress) / 100})`,
                    }}
                  />
                </div>

                <div
                  className="absolute pointer-events-none transition-[left,transform] duration-700 ease-out"
                  style={{
                    left: exiting ? 'calc(100% + 140px)' : `clamp(28px, ${progress}%, calc(100% - 28px))`,
                    top: '4px',
                    transform: 'translateX(-50%)',
                  }}
                >
                  <SchoolBusIcon size="md" moving={progress < 100 || exiting} />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

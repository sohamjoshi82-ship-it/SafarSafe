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
        <div className="pointer-events-auto inline-flex items-center gap-2.5 bg-white/90 border border-[#DCE7F7] rounded-xl px-3.5 py-2 shadow-xs">
          <span className="font-display text-lg font-bold tracking-tight text-[#1D4ED8]">
            TrackIT
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-[#334E7B] pl-2 border-l border-[#DCE7F7]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#1D4ED8]" />
            3D Live Intro
          </span>
        </div>

        <button
          type="button"
          data-music-toggle
          onClick={handleToggleMusic}
          aria-pressed={musicOn && musicActive}
          aria-label={musicOn && musicActive ? 'Mute intro music' : 'Play intro music'}
          className={`pointer-events-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold shadow-xs transition-colors ${
            musicOn
              ? 'bg-[#1D4ED8] text-white border-[#1E40AF] hover:bg-[#1E40AF]'
              : 'bg-white/92 text-[#334E7B] border-[#DCE7F7] hover:bg-white'
          }`}
        >
          {musicOn ? <Music className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          <span>{musicOn ? (musicActive ? 'Intro Music On' : 'Tap for Music') : 'Music Off'}</span>
        </button>
      </header>

      {/* Upper-center title strip keeping the center 3D scene unobstructed */}
      <div className="relative z-10 max-w-[760px] w-full mx-auto px-6 pt-2 text-center pointer-events-none mb-auto">
        <div className="inline-block rounded-2xl bg-white/82 border border-[#DCE7F7] px-5 py-3.5 shadow-sm">
          <h1
            id="splash-heading"
            className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-[#0F2957] leading-tight"
          >
            Smarter routes. Verified students. Instant alerts.
          </h1>
          <p className="text-xs sm:text-sm text-[#334E7B] mt-1.5 max-w-xl mx-auto">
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
          className="pointer-events-auto mb-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/92 border border-[#C9DCF8] text-[11px] font-semibold text-[#334E7B] hover:text-[#1D4ED8] shadow-xs transition-colors"
        >
          {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          {dockOpen ? 'Hide Controls' : 'Show Controls'}
        </button>

        {dockOpen && (
          <div className="pointer-events-auto w-full max-w-[940px] rounded-2xl bg-white/92 border border-[#DCE7F7] shadow-xl px-4 sm:px-6 py-4 space-y-3.5">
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
                        ? 'bg-[#EFF6FF] border-[#1D4ED8] shadow-xs'
                        : 'bg-white border-[#DCE7F7] hover:border-[#93B8F2]'
                    }`}
                  >
                    <div className={`font-display text-sm font-bold ${active ? 'text-[#1D4ED8]' : 'text-[#0F2957]'}`}>
                      {opt.title}
                    </div>
                    <div className="text-[11px] text-[#5B7399] mt-0.5 leading-snug">{opt.subtitle}</div>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => handleLaunch(selectedRole)}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 text-xs sm:text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-xl shadow-md shadow-[#1D4ED8]/20 transition-all active:scale-[0.98]"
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
              <div className="flex items-center justify-between text-[11px] text-[#334E7B] mb-1">
                <span className="font-medium">
                  {exiting
                    ? 'Departing for live route optimization...'
                    : progress < 100
                      ? 'Loading RFID, biometric scans & active routes...'
                      : 'Ready — click Enter to launch TrackIT'}
                </span>
                <span className="font-mono font-semibold text-[#1D4ED8] tabular-nums">
                  {Math.round(progress)}%
                </span>
              </div>

              <div className="relative pt-10 pointer-events-none select-none">
                <div className="relative h-3.5 bg-[#E6EFFC] border border-[#C9DCF8] rounded-full overflow-hidden shadow-inner">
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

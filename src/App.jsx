/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { BellRing, Box, Bus, Fuel, Pause, Play, RotateCcw, Siren, SlidersHorizontal, Volume2, VolumeX, X } from 'lucide-react';
import { DriverView } from './components/DriverView';
import { ForumIntroOverlay } from './components/ForumIntroOverlay';
import { ParentView } from './components/ParentView';
import { Scene3DBackground } from './components/Scene3DBackground';
import { SchoolView } from './components/SchoolView';
import { StartSplash } from './components/StartSplash';
import { TransportProvider, useTransport } from './context/TransportContext';
import { playForumChime } from './utils/soundEffects';

const NAV_ITEMS = [
  { id: 'parents', label: 'Parents' },
  { id: 'schools', label: 'Schools' },
  { id: 'drivers', label: 'Driver' },
];

const PITCH_SCENARIOS = [
  {
    id: 'morning_rush',
    label: 'Morning Pickup',
    desc: 'Standard active fleet run across 3 routes',
    icon: Bus,
    tone: 'brand',
  },
  {
    id: 'fuel_saver',
    label: 'Max Fuel Savings',
    desc: '4 absences skip detours & boost chart savings',
    icon: Fuel,
    tone: 'ok',
  },
  {
    id: 'approaching_stop',
    label: 'Bus Approaching',
    desc: 'R-04 nears Aarav’s stop & auto-fires push',
    icon: BellRing,
    tone: 'brand',
  },
  {
    id: 'accident_response',
    label: 'Accident SOS Drill',
    desc: 'Triggers siren, paused bus & escalation desk',
    icon: Siren,
    tone: 'sos',
  },
];

function shouldSkipIntro() {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

const AppShell = () => {
  const {
    role,
    setRole,
    simulationRunning,
    setSimulationRunning,
    soundEnabled,
    toggleSound,
    bg3dEnabled,
    toggleBg3d,
    toastMessage,
    clearToast,
    resetDemoData,
    activeScenarioId,
    applyPitchScenario,
  } = useTransport();

  const [showIntro, setShowIntro] = useState(() => !shouldSkipIntro());
  const [forumIntroRole, setForumIntroRole] = useState(null);
  const [introProgress, setIntroProgress] = useState(0.5);
  const [previewRole, setPreviewRole] = useState('parents');
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [showScenarios, setShowScenarios] = useState(false);
  const scenariosRef = useRef(null);

  useEffect(() => {
    const handleQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  useEffect(() => {
    if (!showScenarios) return;
    const handleOutside = (e) => {
      if (scenariosRef.current && !scenariosRef.current.contains(e.target)) {
        setShowScenarios(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') setShowScenarios(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [showScenarios]);

  const enterForum = useCallback(
    (nextRole) => {
      setRole(nextRole);
      setForumIntroRole(nextRole);
      playForumChime(nextRole, soundEnabled);
    },
    [setRole, soundEnabled]
  );

  const handleEnterFromSplash = (initialRole) => {
    setShowIntro(false);
    setRole(initialRole);
    setForumIntroRole(initialRole);
  };

  const handleCompleteForumIntro = useCallback(() => {
    setForumIntroRole(null);
  }, []);

  return (
    <div className="relative min-h-screen flex flex-col bg-[#080A0C] text-[#F5F5F2]">
      {/* Persistent interactive Three.js 3D background running across the entire app */}
      <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
        {bg3dEnabled ? (
          <>
            <Scene3DBackground
              progressRatio={showIntro ? introProgress : 0.6}
              activeRole={showIntro ? previewRole : role}
              mode={showIntro ? 'intro' : 'app'}
              simulationRunning={simulationRunning}
            />
            {!showIntro && (
              <div className="absolute inset-0 bg-gradient-to-b from-[#080A0C]/68 via-[#080A0C]/48 to-[#080A0C]/78" />
            )}
          </>
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#080A0C] via-[#111416] to-[#1B1F22]" />
        )}
      </div>

      {mapsQuotaExceeded && (
        <div className="relative z-50 bg-[#1B1F22] border-b border-[#FFD21F]/40 text-[#F5F5F2] px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-[#FFD21F] hover:text-[#FFE05A]"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {showIntro && (
        <StartSplash
          onEnter={handleEnterFromSplash}
          onProgressChange={setIntroProgress}
          onRolePreview={setPreviewRole}
        />
      )}

      {!showIntro && forumIntroRole && (
        <ForumIntroOverlay role={forumIntroRole} onComplete={handleCompleteForumIntro} />
      )}

      {!showIntro && (
        <>
      <header className="sticky top-0 z-30 bg-[#111416]/94 border-b border-[#2C3237] shadow-md">
        <div className="max-w-[1360px] mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-8">
          <button
            type="button"
            onClick={() => {
              if (role !== 'parents') enterForum('parents');
            }}
            className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide uppercase text-[#FFD21F] whitespace-nowrap shrink-0 leading-none"
          >
            Track<span className="text-[#F5F5F2]">IT</span>
          </button>

          <nav className="hidden md:flex items-center gap-8" aria-label="Primary stakeholder views">
            {NAV_ITEMS.map((item) => {
              const active = role === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (role !== item.id) enterForum(item.id);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`font-mono py-1 text-xs font-semibold uppercase tracking-wider whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    active
                      ? 'text-[#FFD21F] border-[#FFD21F]'
                      : 'text-[#9A9FA3] border-transparent hover:text-[#F5F5F2]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <div className="relative" ref={scenariosRef}>
              <button
                type="button"
                onClick={() => setShowScenarios((prev) => !prev)}
                aria-expanded={showScenarios}
                aria-haspopup="menu"
                aria-label="Open demo pitch scenarios"
                className={`font-mono inline-flex items-center justify-center gap-1.5 px-2.5 h-[38px] rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                  showScenarios
                    ? 'bg-[#252A2E] text-[#FFD21F] border-[#FFD21F]'
                    : 'bg-[#1B1F22] text-[#F5F5F2] border-[#2C3237] hover:border-[#FFD21F]/60 hover:text-[#FFD21F]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Scenarios</span>
              </button>

              {showScenarios && (
                <div
                  role="menu"
                  aria-label="One-click pitch scenarios"
                  className="absolute right-0 mt-2 w-72 rounded-xl bg-[#111416] border border-[#2C3237] shadow-2xl p-2 z-50 space-y-1"
                >
                  <div className="px-2.5 pt-1.5 pb-1 flex items-center justify-between border-b border-[#2C3237]">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#9A9FA3]">
                      Pitch Scenario Presets
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowScenarios(false)}
                      aria-label="Close scenarios menu"
                      className="text-[#9A9FA3] hover:text-[#F5F5F2]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {PITCH_SCENARIOS.map((sc) => {
                    const Icon = sc.icon;
                    const active = activeScenarioId === sc.id;
                    const iconTone =
                      sc.tone === 'sos'
                        ? 'text-[#F04444]'
                        : sc.tone === 'ok'
                          ? 'text-[#4ADE80]'
                          : 'text-[#FFD21F]';
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          applyPitchScenario(sc.id);
                          setShowScenarios(false);
                        }}
                        className={`w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg text-left border transition-colors ${
                          active
                            ? 'bg-[#252A2E] border-[#FFD21F]/60'
                            : 'bg-transparent border-transparent hover:bg-[#1B1F22] hover:border-[#2C3237]'
                        }`}
                      >
                        <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconTone}`} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] font-bold uppercase tracking-wide text-[#F5F5F2]">
                              {sc.label}
                            </span>
                            {active && (
                              <span className="font-mono text-[9px] font-bold uppercase text-[#FFD21F]">
                                active
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#9A9FA3] leading-snug mt-0.5">{sc.desc}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleBg3d}
              aria-pressed={bg3dEnabled}
              aria-label={bg3dEnabled ? 'Disable 3D background' : 'Enable 3D background'}
              title={bg3dEnabled ? '3D background ON (click for static mode)' : '3D background OFF (click to enable 3D)'}
              className={`font-mono inline-flex items-center justify-center gap-1.5 px-2.5 h-[38px] rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                bg3dEnabled
                  ? 'bg-[#252A2E] text-[#FFD21F] border-[#FFD21F]/40 hover:border-[#FFD21F]'
                  : 'bg-[#1B1F22] text-[#9A9FA3] border-[#2C3237] hover:text-[#F5F5F2]'
              }`}
            >
              <Box className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">{bg3dEnabled ? '3D On' : '3D Off'}</span>
            </button>
            <button
              type="button"
              onClick={toggleSound}
              aria-pressed={soundEnabled}
              aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              title={soundEnabled ? 'Sound alerts ON' : 'Sound alerts OFF'}
              className={`inline-flex items-center justify-center w-[38px] h-[38px] rounded-lg border transition-colors ${
                soundEnabled
                  ? 'bg-[#252A2E] text-[#FFD21F] border-[#FFD21F]/40 hover:border-[#FFD21F]'
                  : 'bg-[#1B1F22] text-[#9A9FA3] border-[#2C3237] hover:text-[#F5F5F2]'
              }`}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setSimulationRunning(!simulationRunning)}
              aria-pressed={simulationRunning}
              className="font-mono inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 text-xs font-bold text-[#080A0C] bg-[#FFD21F] hover:bg-[#E6BC10] rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
            >
              {simulationRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {simulationRunning ? 'Pause Live' : 'Resume Live'}
            </button>
          </div>
        </div>

        <nav
          className="md:hidden border-t border-[#2C3237] px-3 py-1.5 flex items-center justify-around bg-[#111416]"
          aria-label="Mobile stakeholder views"
        >
          {NAV_ITEMS.map((item) => {
            const active = role === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (role !== item.id) enterForum(item.id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`font-mono px-4 py-1.5 text-xs font-semibold uppercase tracking-wide rounded-md whitespace-nowrap shrink-0 ${
                  active ? 'bg-[#252A2E] text-[#FFD21F]' : 'text-[#9A9FA3]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="relative z-10 flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {role === 'parents' && <ParentView />}
        {role === 'schools' && <SchoolView />}
        {role === 'drivers' && <DriverView />}
      </main>

      <footer className="relative z-10 border-t border-[#2C3237] bg-[#111416]/94 mt-auto">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#9A9FA3]">
          <span>TrackIT · RFID & Biometrics, fuel-optimal routing, and Sickness / SOS / Accident alerts.</span>
          <div className="flex items-center gap-4 self-start sm:self-center font-mono">
            <button
              type="button"
              onClick={() => setShowIntro(true)}
              className="inline-flex items-center gap-1.5 text-[#FFD21F] hover:text-[#FFE05A] font-medium whitespace-nowrap"
            >
              <Play className="w-3 h-3" />
              Replay intro
            </button>
            <button
              type="button"
              onClick={resetDemoData}
              className="inline-flex items-center gap-1.5 text-[#9A9FA3] hover:text-[#F5F5F2] font-medium whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset demo data
            </button>
          </div>
        </div>
      </footer>
        </>
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 left-4 right-4 sm:left-auto sm:right-5 z-50 sm:max-w-sm rounded-xl border shadow-2xl px-4 py-3 flex items-center justify-between gap-3 text-xs font-medium ${
            toastMessage.tone === 'critical'
              ? 'bg-[#2A1010] text-[#F5F5F2] border-[#F04444]'
              : toastMessage.tone === 'warning'
                ? 'bg-[#252A2E] text-[#FFD21F] border-[#FFD21F]/60'
                : toastMessage.tone === 'success'
                  ? 'bg-[#10241A] text-[#4ADE80] border-[#4ADE80]/60'
                  : 'bg-[#252A2E] text-[#F5F5F2] border-[#3A4249]'
          }`}
        >
          <span>{toastMessage.text}</span>
          <button type="button" onClick={clearToast} aria-label="Dismiss notification" className="opacity-75 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};

export default function App() {
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

  const content = (
    <TransportProvider>
      <AppShell />
    </TransportProvider>
  );

  if (!mapsApiKey) {
    return content;
  }

  return (
    <APIProvider apiKey={mapsApiKey} language="en" region="IN">
      {content}
    </APIProvider>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Fingerprint,
  RotateCcw,
  ScanFace,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import { useTransport } from '../context/TransportContext';
import {
  announceStudentScan,
  buildScanAnnouncementText,
  playScanRetrySound,
  playScanSuccessSound,
  playScanTapSound,
  stopAnnouncement,
} from '../utils/soundEffects';

const METHOD_META = {
  'RFID Card': {
    title: 'RFID Smart Card Tap',
    prompt: 'Tap student RFID card on bus reader',
    scanningLabel: 'Reading encrypted NFC sector...',
    successLabel: 'RFID Tag Authenticated',
    icon: Wifi,
  },
  Fingerprint: {
    title: 'Biometric Fingerprint Scan',
    prompt: 'Place thumb firmly on optical sensor',
    scanningLabel: 'Matching minutiae ridge template...',
    successLabel: 'Biometric Print Matched',
    icon: Fingerprint,
  },
  'Face Match': {
    title: 'AI-Free Local Face Match',
    prompt: 'Look toward the cabin boarding reticle',
    scanningLabel: 'Verifying enrolled student geometry...',
    successLabel: 'Identity Verified',
    icon: ScanFace,
  },
};

export const ScanSimulatorModal = ({ student, route, action, initialMethod = 'RFID Card', onClose }) => {
  const { recordStudentScan, soundEnabled, toggleSound } = useTransport();
  const [method, setMethod] = useState(initialMethod);
  const [phase, setPhase] = useState('idle'); // 'idle' | 'scanning' | 'verified' | 'mismatch'
  const [progress, setProgress] = useState(0);
  const [announcementText, setAnnouncementText] = useState('');
  const timerRef = useRef(null);
  const intervalRef = useRef(null);
  const speechTimerRef = useRef(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const meta = METHOD_META[method] ?? METHOD_META['RFID Card'];
  const Icon = meta.icon;
  const stop = route?.stops.find((st) => st.id === student?.stopId);
  const idRef = method === 'RFID Card' ? student?.rfidTag : student?.biometricId;

  const clearTimers = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (intervalRef.current) window.clearInterval(intervalRef.current);
    if (speechTimerRef.current) window.clearTimeout(speechTimerRef.current);
  };

  useEffect(() => {
    if (!soundEnabled) {
      stopAnnouncement();
    }
  }, [soundEnabled]);

  useEffect(() => {
    return () => {
      clearTimers();
      stopAnnouncement();
    };
  }, []);

  const speakAnnouncement = (force = false) => {
    const enabled = force ? true : soundEnabledRef.current;
    const text = announceStudentScan({
      studentName: student.name,
      action,
      enabled,
    });
    setAnnouncementText(text);
  };

  const startScan = (simulateMismatch = false) => {
    clearTimers();
    stopAnnouncement();
    setAnnouncementText('');
    setPhase('scanning');
    setProgress(8);
    playScanTapSound(soundEnabledRef.current);

    const startTime = Date.now();
    const durationMs = 1050;

    intervalRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startTime;
      const pct = Math.min(96, Math.round(8 + (elapsed / durationMs) * 88));
      setProgress(pct);
    }, 60);

    timerRef.current = window.setTimeout(() => {
      clearTimers();
      if (simulateMismatch) {
        setProgress(48);
        setPhase('mismatch');
        playScanRetrySound(soundEnabledRef.current);
        return;
      }

      setProgress(100);
      setPhase('verified');
      const liveText = buildScanAnnouncementText(student.name, action);
      setAnnouncementText(liveText);
      playScanSuccessSound(soundEnabledRef.current);
      recordStudentScan(student.id, action, method, { silentSound: true });

      speechTimerRef.current = window.setTimeout(() => {
        if (soundEnabledRef.current) {
          announceStudentScan({
            studentName: student.name,
            action,
            enabled: true,
          });
        }
      }, 260);
    }, durationMs);
  };

  // Auto-trigger scan once when opened for snappy PBL demo flow
  useEffect(() => {
    if (!student) return;
    const boot = window.setTimeout(() => {
      startScan(false);
    }, 220);
    return () => window.clearTimeout(boot);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student?.id]);

  if (!student) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#080A0C]/80 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scan-sim-heading"
    >
      <div className="bg-[#1B1F22] rounded-2xl border border-[#2C3237] shadow-2xl max-w-md w-full overflow-hidden">
        <div className="px-5 py-4 border-b border-[#2C3237] flex items-center justify-between bg-[#111416]">
          <div>
            <h3 id="scan-sim-heading" className="font-display text-xl font-bold uppercase tracking-wide text-[#F5F5F2]">
              {meta.title}
            </h3>
            <p className="font-mono text-[11px] text-[#9A9FA3] mt-0.5">
              {student.name} · {action === 'boarded' ? 'Boarding Verification' : 'Exit Verification'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Mute scanner sound' : 'Unmute scanner sound'}
              className="p-2 rounded-lg text-[#9A9FA3] hover:bg-[#252A2E] transition-colors"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-[#FFD21F]" /> : <VolumeX className="w-4 h-4 text-[#9A9FA3]" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close scanner"
              className="p-2 rounded-lg text-[#9A9FA3] hover:text-[#F5F5F2] hover:bg-[#252A2E] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {/* Method switcher */}
          <div className="grid grid-cols-3 gap-1.5">
            {Object.keys(METHOD_META).map((m) => {
              const active = method === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    clearTimers();
                    setMethod(m);
                    setPhase('idle');
                    setProgress(0);
                  }}
                  className={`px-2 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wide border transition-colors ${
                    active
                      ? 'bg-[#FFD21F] text-[#080A0C] border-[#FFD21F]'
                      : 'bg-[#252A2E] text-[#9A9FA3] border-[#2C3237] hover:text-[#F5F5F2] hover:border-[#4B535A]'
                  }`}
                >
                  {m.split(' ')[0]}
                </button>
              );
            })}
          </div>

          {/* Animated Reader Viewport */}
          <div className="relative rounded-2xl border border-[#2C3237] bg-gradient-to-b from-[#111416] to-[#080A0C] py-8 px-4 flex flex-col items-center justify-center overflow-hidden min-h-[190px]">
            {/* Ripple rings for RFID during scan */}
            {phase === 'scanning' && method === 'RFID Card' && (
              <>
                <span className="absolute w-24 h-24 rounded-full border-2 border-[#FFD21F]/55 animate-nfc-ripple" aria-hidden="true" />
                <span
                  className="absolute w-24 h-24 rounded-full border-2 border-[#FFD21F]/35 animate-nfc-ripple"
                  style={{ animationDelay: '0.45s' }}
                  aria-hidden="true"
                />
              </>
            )}

            {/* Center sensor graphic */}
            <div
              className={`relative w-24 h-24 rounded-2xl border-2 flex items-center justify-center overflow-hidden transition-colors ${
                phase === 'verified'
                  ? 'bg-[#10241A] border-[#4ADE80] text-[#4ADE80] animate-scan-pop'
                  : phase === 'mismatch'
                    ? 'bg-[#2A1010] border-[#F04444] text-[#F04444]'
                    : 'bg-[#1B1F22] border-[#FFD21F] text-[#FFD21F]'
              }`}
            >
              {phase === 'verified' ? (
                <CheckCircle2 className="w-12 h-12" />
              ) : (
                <Icon className="w-11 h-11" />
              )}

              {/* Optical scan sweep line for Fingerprint / Face Match */}
              {phase === 'scanning' && (method === 'Fingerprint' || method === 'Face Match') && (
                <div className="absolute inset-x-0 top-0 bottom-0 pointer-events-none">
                  <div className="w-full h-1 bg-[#FFD21F] shadow-[0_0_14px_#FFD21F] animate-scan-line" />
                </div>
              )}
            </div>

            <div className="mt-4 text-center">
              <div
                className={`text-sm font-bold ${
                  phase === 'verified'
                    ? 'text-[#4ADE80]'
                    : phase === 'mismatch'
                      ? 'text-[#F04444]'
                      : 'text-[#F5F5F2]'
                }`}
              >
                {phase === 'verified'
                  ? meta.successLabel
                  : phase === 'mismatch'
                    ? 'Read incomplete — please tap again'
                    : phase === 'scanning'
                      ? meta.scanningLabel
                      : meta.prompt}
              </div>
              <div className="text-[11px] text-[#9A9FA3] font-mono mt-1 tabular-nums">
                {idRef} · {stop?.name ?? 'Assigned Stop'}
              </div>
            </div>
          </div>

          {/* Scan Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wide text-[#9A9FA3]">
              <span>{phase === 'verified' ? 'Synced to Parents & School' : 'Reader Signal Strength'}</span>
              <span
                className={`font-bold tabular-nums ${
                  phase === 'verified'
                    ? 'text-[#4ADE80]'
                    : phase === 'mismatch'
                      ? 'text-[#F04444]'
                      : 'text-[#FFD21F]'
                }`}
              >
                {progress}%
              </span>
            </div>
            <div className="h-2 bg-[#111416] rounded-full overflow-hidden border border-[#2C3237]">
              <div
                className={`h-full rounded-full transition-all duration-150 ${
                  phase === 'verified'
                    ? 'bg-[#4ADE80]'
                    : phase === 'mismatch'
                      ? 'bg-[#F04444]'
                      : 'bg-[#FFD21F]'
                }`}
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          {/* Student safety & credential snapshot */}
          <div className="grid grid-cols-2 gap-2.5 text-xs bg-[#111416] border border-[#2C3237] rounded-xl p-3">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-wide text-[#9A9FA3]">Credential Verified</div>
              <div className="font-mono font-semibold text-[#F5F5F2] mt-0.5">{idRef}</div>
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-wide text-[#9A9FA3]">Blood Group</div>
              <div className="font-mono font-bold text-[#FFD21F] mt-0.5">{student.bloodGroup ?? 'Not recorded'}</div>
            </div>
          </div>

          {phase === 'verified' && announcementText && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center justify-between gap-3 rounded-xl border border-[#4ADE80]/45 bg-[#10241A] px-3.5 py-2.5 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Volume2 className={`w-4 h-4 shrink-0 ${soundEnabled ? 'text-[#4ADE80]' : 'text-[#9A9FA3]'}`} />
                <div className="min-w-0">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wide text-[#4ADE80]">
                    {soundEnabled ? 'Voice Announcement' : 'Announcement Muted'}
                  </div>
                  <div className="font-semibold text-[#F5F5F2] truncate">“{announcementText}”</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => speakAnnouncement(true)}
                className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#252A2E] border border-[#4ADE80]/40 text-[#4ADE80] font-mono text-[10px] font-bold uppercase hover:bg-[#163424] transition-colors"
              >
                Replay
              </button>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {phase === 'verified' ? (
              <>
                <button
                  type="button"
                  onClick={() => startScan(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 font-mono text-[11px] font-bold uppercase text-[#9A9FA3] hover:text-[#F5F5F2] hover:bg-[#252A2E] rounded-lg transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Test Retry Alert
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2 font-mono text-[11px] font-bold uppercase tracking-wide text-[#080A0C] bg-[#4ADE80] hover:bg-[#38C86E] rounded-lg transition-colors"
                >
                  Done
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => startScan(true)}
                  disabled={phase === 'scanning'}
                  className="px-3 py-2 font-mono text-[11px] font-bold uppercase text-[#F04444] hover:bg-[#2A1010] rounded-lg disabled:opacity-50 transition-colors"
                >
                  Simulate Misread
                </button>
                <button
                  type="button"
                  onClick={() => startScan(false)}
                  disabled={phase === 'scanning'}
                  className="inline-flex items-center gap-1.5 px-5 py-2 font-mono text-[11px] font-bold uppercase tracking-wide text-[#080A0C] bg-[#FFD21F] hover:bg-[#E6BC10] rounded-lg disabled:opacity-60 transition-colors"
                >
                  <Icon className="w-3.5 h-3.5" />
                  {phase === 'scanning' ? 'Scanning...' : phase === 'mismatch' ? 'Retry Scan' : 'Start Scan'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

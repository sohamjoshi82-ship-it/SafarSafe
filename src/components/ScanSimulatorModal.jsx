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
  'Bluetooth Beacon': {
    title: 'BLE Proximity Beacon',
    prompt: 'Detecting student bag beacon near door',
    scanningLabel: 'Confirming RSSI proximity handshake...',
    successLabel: 'Beacon Signal Verified',
    icon: Wifi,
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
      className="fixed inset-0 z-50 bg-[#0F2957]/45 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scan-sim-heading"
    >
      <div className="bg-white rounded-2xl border border-[#DCE7F7] shadow-2xl max-w-md w-full overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EBF2FC] flex items-center justify-between bg-[#F8FBFF]">
          <div>
            <h3 id="scan-sim-heading" className="font-display text-base font-bold text-[#0F2957]">
              {meta.title}
            </h3>
            <p className="text-xs text-[#5B7399] mt-0.5">
              {student.name} · {action === 'boarded' ? 'Boarding Verification' : 'Exit Verification'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Mute scanner sound' : 'Unmute scanner sound'}
              className="p-2 rounded-lg text-[#334E7B] hover:bg-[#EBF2FC] transition-colors"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-[#1D4ED8]" /> : <VolumeX className="w-4 h-4 text-[#5B7399]" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close scanner"
              className="p-2 rounded-lg text-[#5B7399] hover:text-[#0F2957] hover:bg-[#EBF2FC]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {/* Method switcher */}
          <div className="grid grid-cols-4 gap-1.5">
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
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                    active
                      ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                      : 'bg-[#F6F9FE] text-[#334E7B] border-[#DCE7F7] hover:bg-[#EFF6FF]'
                  }`}
                >
                  {m.split(' ')[0]}
                </button>
              );
            })}
          </div>

          {/* Animated Reader Viewport */}
          <div className="relative rounded-2xl border border-[#DCE7F7] bg-gradient-to-b from-[#F8FBFF] to-[#EBF3FE] py-8 px-4 flex flex-col items-center justify-center overflow-hidden min-h-[190px]">
            {/* Ripple rings for RFID/BLE during scan */}
            {phase === 'scanning' && (method === 'RFID Card' || method === 'Bluetooth Beacon') && (
              <>
                <span className="absolute w-24 h-24 rounded-full border-2 border-[#1D4ED8]/50 animate-nfc-ripple" aria-hidden="true" />
                <span
                  className="absolute w-24 h-24 rounded-full border-2 border-[#3B82F6]/45 animate-nfc-ripple"
                  style={{ animationDelay: '0.45s' }}
                  aria-hidden="true"
                />
              </>
            )}

            {/* Center sensor graphic */}
            <div
              className={`relative w-24 h-24 rounded-2xl border-2 flex items-center justify-center overflow-hidden transition-colors ${
                phase === 'verified'
                  ? 'bg-emerald-50 border-emerald-500 text-emerald-700 animate-scan-pop'
                  : phase === 'mismatch'
                    ? 'bg-amber-50 border-amber-500 text-amber-700'
                    : 'bg-white border-[#1D4ED8] text-[#1D4ED8] shadow-sm'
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
                  <div className="w-full h-1 bg-[#1D4ED8] shadow-[0_0_12px_#1D4ED8] animate-scan-line" />
                </div>
              )}
            </div>

            <div className="mt-4 text-center">
              <div
                className={`text-sm font-bold ${
                  phase === 'verified'
                    ? 'text-emerald-800'
                    : phase === 'mismatch'
                      ? 'text-amber-800'
                      : 'text-[#0F2957]'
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
              <div className="text-[11px] text-[#5B7399] font-mono mt-1 tabular-nums">
                {idRef} · {stop?.name ?? 'Assigned Stop'}
              </div>
            </div>
          </div>

          {/* Scan Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-medium text-[#334E7B]">
              <span>{phase === 'verified' ? 'Synced to Parents & School' : 'Reader Signal Strength'}</span>
              <span className="font-mono font-semibold text-[#1D4ED8] tabular-nums">{progress}%</span>
            </div>
            <div className="h-2 bg-[#E6EFFC] rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-150 ${
                  phase === 'verified'
                    ? 'bg-emerald-600'
                    : phase === 'mismatch'
                      ? 'bg-amber-500'
                      : 'bg-[#1D4ED8]'
                }`}
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          {/* Student safety & credential snapshot */}
          <div className="grid grid-cols-2 gap-2.5 text-xs bg-[#F6F9FE] border border-[#DCE7F7] rounded-xl p-3">
            <div>
              <div className="text-[#5B7399]">Credential Verified</div>
              <div className="font-mono font-semibold text-[#0F2957] mt-0.5">{idRef}</div>
            </div>
            <div>
              <div className="text-[#5B7399]">Blood Group</div>
              <div className="font-semibold text-[#0F2957] mt-0.5">{student.bloodGroup ?? 'Not recorded'}</div>
            </div>
          </div>

          {phase === 'verified' && announcementText && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Volume2 className={`w-4 h-4 shrink-0 ${soundEnabled ? 'text-emerald-700' : 'text-[#5B7399]'}`} />
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-800">
                    {soundEnabled ? 'Voice Announcement' : 'Announcement Muted'}
                  </div>
                  <div className="font-semibold text-[#0F2957] truncate">“{announcementText}”</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => speakAnnouncement(true)}
                className="shrink-0 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-800 font-semibold hover:bg-emerald-100 transition-colors"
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
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#334E7B] hover:bg-[#F3F7FD] rounded-lg"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Test Retry Alert
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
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
                  className="px-3 py-2 text-xs font-medium text-amber-800 hover:bg-amber-50 rounded-lg disabled:opacity-50"
                >
                  Simulate Misread
                </button>
                <button
                  type="button"
                  onClick={() => startScan(false)}
                  disabled={phase === 'scanning'}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg disabled:opacity-60"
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

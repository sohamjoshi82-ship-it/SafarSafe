import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BatteryFull,
  Bell,
  BellRing,
  Bus,
  Camera,
  CheckCircle2,
  Clock,
  Flashlight,
  MapPin,
  Phone,
  Radio,
  Send,
  ShieldCheck,
  Smartphone,
  Trash2,
  Vibrate,
  Volume2,
  Wifi,
  X,
} from 'lucide-react';
import { buildArrivalPushPayload, evaluateArrivalTrigger } from '../utils/transportLogic';
import { playPushNotificationChime } from '../utils/soundEffects';

const ALERT_STAGES = [
  { id: 'approaching', label: 'Approaching', hint: 'Pre-arrival ETA reminder' },
  { id: 'arrived', label: 'At Stop', hint: 'Bus reached pickup point' },
  { id: 'boarded', label: 'Boarded', hint: 'RFID / biometric verified' },
  { id: 'delayed', label: 'Delayed', hint: 'Traffic slow-down update' },
];

const LEAD_TIME_OPTIONS = [
  { id: 'live', label: 'Live ETA' },
  { id: '5', label: '5 min' },
  { id: '2', label: '2 min' },
];

const ACCENT_CLASSES = {
  brand: {
    border: 'border-[#FFD21F]/55',
    badge: 'bg-[#FFD21F] text-[#080A0C]',
    iconWrap: 'bg-[#FFD21F] text-[#080A0C]',
    dot: 'bg-[#FFD21F]',
    text: 'text-[#FFD21F]',
  },
  ok: {
    border: 'border-[#4ADE80]/55',
    badge: 'bg-[#4ADE80] text-[#080A0C]',
    iconWrap: 'bg-[#4ADE80] text-[#080A0C]',
    dot: 'bg-[#4ADE80]',
    text: 'text-[#4ADE80]',
  },
  sos: {
    border: 'border-[#F04444]/65',
    badge: 'bg-[#F04444] text-white',
    iconWrap: 'bg-[#F04444] text-white',
    dot: 'bg-[#F04444]',
    text: 'text-[#F04444]',
  },
};

function formatClock(date) {
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatDateLabel(date) {
  return date.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });
}

function formatShortTime(date) {
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

export const PushNotificationPreview = ({
  child,
  route,
  stopName,
  etaMinutes,
  routeProgress = 0,
  stopProgress = -1,
  attendanceStatus = 'awaiting',
  isNotGoing,
  driver,
  soundEnabled,
  onViewMap,
}) => {
  const [stage, setStage] = useState('approaching');
  const [platform, setPlatform] = useState('ios');
  const [leadMode, setLeadMode] = useState('live');
  const [autoFireEnabled, setAutoFireEnabled] = useState(true);
  const [playSound, setPlaySound] = useState(true);
  const [simulateVibrate, setSimulateVibrate] = useState(true);
  const [activeNotification, setActiveNotification] = useState(null);
  const [isVibrating, setIsVibrating] = useState(false);
  const [actionFeedback, setActionFeedback] = useState('');
  const [testHistory, setTestHistory] = useState([]);
  const [now, setNow] = useState(() => new Date());
  const firedStagesRef = useRef([]);
  const prevProgressRef = useRef(routeProgress);
  const vibrateTimerRef = useRef(null);
  const feedbackTimerRef = useRef(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    return () => {
      if (vibrateTimerRef.current) window.clearTimeout(vibrateTimerRef.current);
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const effectiveEta = useMemo(() => {
    if (leadMode === '5') return 5;
    if (leadMode === '2') return 2;
    return etaMinutes > 0 ? etaMinutes : 3;
  }, [leadMode, etaMinutes]);

  const draftPayload = useMemo(
    () =>
      buildArrivalPushPayload({
        studentName: child?.name,
        routeCode: route?.code,
        vehicleNumber: route?.vehicleNumber,
        stopName,
        etaMinutes: effectiveEta,
        stage,
        isNotGoing,
        driverName: driver?.name,
        timestampLabel: 'now',
      }),
    [child?.name, route?.code, route?.vehicleNumber, stopName, effectiveEta, stage, isNotGoing, driver?.name]
  );

  // Reset auto-fire tracking when switching children/routes
  useEffect(() => {
    firedStagesRef.current = [];
    prevProgressRef.current = routeProgress;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [child?.id, route?.id]);

  // Keep live preview in sync when the parent switches child or route
  useEffect(() => {
    if (!activeNotification) return;
    setActiveNotification((prev) =>
      prev
        ? {
            ...draftPayload,
            instanceKey: prev.instanceKey,
            sentAt: prev.sentAt,
            isAuto: prev.isAuto,
          }
        : null
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [child?.id, route?.id, isNotGoing]);

  const triggerTestPush = (overrideStage, options = {}) => {
    const { isAuto = false } = options;
    const targetStage = typeof overrideStage === 'string' ? overrideStage : stage;
    if (!isAuto && targetStage !== stage) setStage(targetStage);

    const sentDate = new Date();
    const etaForPayload = isAuto ? Math.max(1, etaMinutes || 3) : effectiveEta;
    const payload = buildArrivalPushPayload({
      studentName: child?.name,
      routeCode: route?.code,
      vehicleNumber: route?.vehicleNumber,
      stopName,
      etaMinutes: etaForPayload,
      stage: targetStage,
      isNotGoing,
      driverName: driver?.name,
      timestampLabel: 'now',
    });

    const instanceKey = `${targetStage}-${sentDate.getTime()}`;
    setActiveNotification({
      ...payload,
      instanceKey,
      isAuto,
      sentAt: formatShortTime(sentDate),
    });
    setActionFeedback('');

    setTestHistory((prev) => [
      {
        id: instanceKey,
        stage: targetStage,
        badge: payload.badge,
        accent: payload.accent,
        title: payload.title,
        platform,
        isAuto,
        time: formatShortTime(sentDate),
      },
      ...prev.slice(0, 3),
    ]);

    if (playSound && soundEnabled) {
      playPushNotificationChime(targetStage, true);
    }

    if (simulateVibrate) {
      setIsVibrating(false);
      if (vibrateTimerRef.current) window.clearTimeout(vibrateTimerRef.current);
      window.requestAnimationFrame(() => {
        setIsVibrating(true);
        vibrateTimerRef.current = window.setTimeout(() => setIsVibrating(false), 420);
      });
      if (!isAuto && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate([80, 40, 80]);
        } catch {
          // Ignore unsupported vibrate calls
        }
      }
    }
  };

  // Auto-fire arrival notifications as the live bus moves toward/past the stop
  useEffect(() => {
    if (!autoFireEnabled) return;
    if (prevProgressRef.current - routeProgress > 0.1) {
      firedStagesRef.current = [];
    }
    prevProgressRef.current = routeProgress;

    const { stage: nextStage, shouldReset } = evaluateArrivalTrigger({
      routeProgress,
      stopProgress,
      etaMinutes,
      attendanceStatus,
      isNotGoing,
      firedStages: firedStagesRef.current,
    });

    if (shouldReset) {
      firedStagesRef.current = [];
      return;
    }

    if (nextStage) {
      firedStagesRef.current = [...firedStagesRef.current, nextStage];
      triggerTestPush(nextStage, { isAuto: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFireEnabled, routeProgress, stopProgress, etaMinutes, attendanceStatus, isNotGoing, child?.id]);

  const handleNotificationAction = () => {
    if (!activeNotification) return;
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);

    if (activeNotification.actionLabel === 'View Live Map') {
      setActionFeedback('Opened live bus map for tracking');
      onViewMap?.();
    } else {
      setActionFeedback('Alert acknowledged on parent phone');
    }

    feedbackTimerRef.current = window.setTimeout(() => setActionFeedback(''), 2800);
  };

  const shownPayload = activeNotification ?? null;
  const shownAccent = shownPayload ? ACCENT_CLASSES[shownPayload.accent] ?? ACCENT_CLASSES.brand : ACCENT_CLASSES.brand;
  const ShownIcon =
    shownPayload?.stage === 'delayed'
      ? AlertTriangle
      : shownPayload?.stage === 'boarded'
        ? ShieldCheck
        : shownPayload?.stage === 'arrived'
          ? MapPin
          : Bus;

  return (
    <section
      aria-label="Simulated push notification preview"
      className="bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl p-4 sm:p-5"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left: Notification Builder & Test Controls */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <BellRing className="w-4 h-4 text-[#FFD21F]" />
                <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#F5F5F2]">
                  Push Notification Preview
                </h2>
              </div>
              <p className="text-xs text-[#9A9FA3] mt-0.5">
                Test how TrackIT bus arrival alerts appear on a parent&apos;s mobile lock screen for{' '}
                <span className="text-[#F5F5F2] font-medium">{child?.name}</span> ({route?.code}).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAutoFireEnabled((prev) => !prev)}
              aria-pressed={autoFireEnabled}
              className={`font-mono inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded border transition-colors ${
                autoFireEnabled
                  ? 'bg-[#10241A] border-[#4ADE80]/50 text-[#4ADE80]'
                  : 'bg-[#111416] border-[#2C3237] text-[#9A9FA3] hover:text-[#F5F5F2]'
              }`}
            >
              <Radio className={`w-3 h-3 ${autoFireEnabled ? 'animate-pulse' : ''}`} />
              {autoFireEnabled ? 'Auto-Fire Live' : 'Manual Only'}
            </button>
          </div>

          {/* Alert Stage Selector */}
          <div className="space-y-1.5">
            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#9A9FA3]">
              1. Choose Bus Arrival Alert
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ALERT_STAGES.map((item) => {
                const active = stage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setStage(item.id)}
                    aria-pressed={active}
                    className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      active
                        ? 'bg-[#252A2E] border-[#FFD21F] text-[#FFD21F]'
                        : 'bg-[#111416] border-[#2C3237] text-[#F5F5F2] hover:border-[#4B535A]'
                    }`}
                  >
                    <div className="font-mono text-[11px] font-bold uppercase tracking-wide">{item.label}</div>
                    <div className="text-[10px] text-[#9A9FA3] mt-0.5 leading-snug">{item.hint}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Lead Time & Device Chrome Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#9A9FA3]">
                2. Device Lock Screen
              </div>
              <div className="inline-flex w-full bg-[#111416] p-1 rounded-lg border border-[#2C3237]">
                <button
                  type="button"
                  onClick={() => setPlatform('ios')}
                  aria-pressed={platform === 'ios'}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 font-mono text-[11px] font-bold uppercase py-1.5 rounded-md transition-colors ${
                    platform === 'ios' ? 'bg-[#FFD21F] text-[#080A0C]' : 'text-[#9A9FA3] hover:text-[#F5F5F2]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  iOS
                </button>
                <button
                  type="button"
                  onClick={() => setPlatform('android')}
                  aria-pressed={platform === 'android'}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 font-mono text-[11px] font-bold uppercase py-1.5 rounded-md transition-colors ${
                    platform === 'android' ? 'bg-[#FFD21F] text-[#080A0C]' : 'text-[#9A9FA3] hover:text-[#F5F5F2]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Android
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#9A9FA3]">
                3. Trigger Timing
              </div>
              <div className="inline-flex w-full bg-[#111416] p-1 rounded-lg border border-[#2C3237]">
                {LEAD_TIME_OPTIONS.map((opt) => {
                  const active = leadMode === opt.id;
                  const label =
                    opt.id === 'live' ? `Live (${etaMinutes > 0 ? etaMinutes : 3}m)` : opt.label;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLeadMode(opt.id)}
                      aria-pressed={active}
                      className={`flex-1 font-mono text-[10px] font-bold uppercase py-1.5 px-1.5 rounded-md transition-colors whitespace-nowrap ${
                        active ? 'bg-[#252A2E] text-[#FFD21F] border border-[#FFD21F]/40' : 'text-[#9A9FA3] hover:text-[#F5F5F2]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Toggles + Send Action */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#9A9FA3]">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={playSound}
                  onChange={(e) => setPlaySound(e.target.checked)}
                  className="accent-[#FFD21F] w-3.5 h-3.5 rounded"
                />
                <Volume2 className="w-3.5 h-3.5 text-[#FFD21F]" />
                <span>Chime {!soundEnabled && <span className="font-mono text-[10px]">(muted)</span>}</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={simulateVibrate}
                  onChange={(e) => setSimulateVibrate(e.target.checked)}
                  className="accent-[#FFD21F] w-3.5 h-3.5 rounded"
                />
                <Vibrate className="w-3.5 h-3.5 text-[#FFD21F]" />
                <span>Vibrate</span>
              </label>
            </div>

            <div className="flex items-center gap-2 font-mono">
              {activeNotification && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveNotification(null);
                    setActionFeedback('');
                  }}
                  className="px-3 py-2 text-xs font-semibold text-[#9A9FA3] hover:text-[#F5F5F2] border border-[#2C3237] hover:border-[#4B535A] rounded-lg transition-colors"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => triggerTestPush()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wide text-[#080A0C] bg-[#FFD21F] hover:bg-[#E6BC10] rounded-lg transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                Send Test Push
              </button>
            </div>
          </div>

          {/* Draft Payload Summary / Recent Tests */}
          <div className="bg-[#111416] border border-[#2C3237] rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#9A9FA3] inline-flex items-center gap-1.5">
                <Clock className="w-3 h-3 text-[#FFD21F]" />
                {testHistory.length > 0 ? 'Recent Test Alerts' : 'Next Alert Message Preview'}
              </span>
              {testHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTestHistory([])}
                  className="inline-flex items-center gap-1 font-mono text-[10px] text-[#9A9FA3] hover:text-[#F04444] transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear log
                </button>
              )}
            </div>

            {testHistory.length === 0 ? (
              <div className="text-xs space-y-0.5">
                <div className="font-semibold text-[#F5F5F2]">{draftPayload.title}</div>
                <div className="text-[#9A9FA3] leading-relaxed">{draftPayload.body}</div>
              </div>
            ) : (
              <ul className="divide-y divide-[#2C3237]">
                {testHistory.map((entry) => {
                  const style = ACCENT_CLASSES[entry.accent] ?? ACCENT_CLASSES.brand;
                  return (
                    <li key={entry.id} className="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`} />
                        <span className="font-medium text-[#F5F5F2] truncate">{entry.title}</span>
                        {entry.isAuto && (
                          <span className="font-mono text-[9px] font-bold uppercase text-[#4ADE80] px-1.5 py-0.5 rounded bg-[#10241A] border border-[#4ADE80]/35 shrink-0">
                            auto
                          </span>
                        )}
                        <span className="hidden sm:inline font-mono text-[9px] uppercase text-[#9A9FA3] px-1.5 py-0.5 rounded bg-[#1B1F22] border border-[#2C3237] shrink-0">
                          {entry.platform}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-[#9A9FA3] tabular-nums shrink-0">{entry.time}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Right: Simulated Mobile Lock-Screen Device */}
        <div className="lg:col-span-5 flex justify-center">
          <div
            className={`relative w-full max-w-[300px] rounded-[34px] border-[6px] border-[#252A2E] bg-[#080A0C] shadow-2xl overflow-hidden ring-1 ring-[#2C3237] ${
              isVibrating ? 'animate-phone-vibrate' : ''
            }`}
            aria-label={`Simulated ${platform === 'ios' ? 'iOS' : 'Android'} mobile lock screen`}
          >
            {/* Subtle side hardware accent */}
            <div className="bg-gradient-to-b from-[#14181C] via-[#0B0E11] to-[#080A0C] min-h-[420px] flex flex-col justify-between p-3.5 relative">
              {/* Top Status Bar & Notch/Punch Hole */}
              <div className="space-y-4">
                <div className="flex items-center justify-between text-[10px] font-mono text-[#F5F5F2]/85 px-1">
                  <span className="font-semibold tabular-nums">{formatClock(now)}</span>

                  {platform === 'ios' ? (
                    <div
                      className="w-20 h-5 rounded-full bg-black border border-[#1B1F22] flex items-center justify-end pr-1.5"
                      aria-hidden="true"
                    >
                      <span className="w-2 h-2 rounded-full bg-[#1B1F22]" />
                    </div>
                  ) : (
                    <div
                      className="w-2.5 h-2.5 rounded-full bg-black border border-[#2C3237]"
                      aria-hidden="true"
                    />
                  )}

                  <div className="flex items-center gap-1 text-[#F5F5F2]/85">
                    <Wifi className="w-3 h-3" />
                    <BatteryFull className="w-3.5 h-3.5" />
                  </div>
                </div>

                {/* Lock Screen Clock */}
                <div className="text-center pt-1 pb-2">
                  <div className="font-mono text-[10px] uppercase tracking-widest text-[#9A9FA3]">
                    {formatDateLabel(now)}
                  </div>
                  <div
                    className={`font-display text-6xl font-extrabold text-[#F5F5F2] tabular-nums leading-none mt-1 ${
                      platform === 'ios' ? 'tracking-tight' : 'tracking-wide'
                    }`}
                  >
                    {formatClock(now)}
                  </div>
                </div>

                {/* Notification Slot */}
                <div className="min-h-[168px] flex flex-col justify-start">
                  {shownPayload ? (
                    <div
                      key={shownPayload.instanceKey}
                      role="status"
                      aria-live="polite"
                      data-testid="mock-push-banner"
                      className={`animate-push-drop border ${shownAccent.border} ${
                        platform === 'ios' ? 'rounded-2xl bg-[#1B1F22]/96' : 'rounded-xl bg-[#1B1F22]'
                      } p-3 shadow-xl space-y-2.5`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${shownAccent.iconWrap}`}
                          >
                            <ShownIcon className="w-3.5 h-3.5" />
                          </span>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-mono text-[10px] font-bold tracking-wider text-[#F5F5F2]">
                              TRACKIT
                            </span>
                            <span className={`font-mono text-[9px] font-bold px-1.5 py-0.5 rounded ${shownAccent.badge}`}>
                              {shownPayload.badge}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="font-mono text-[10px] text-[#9A9FA3]">{shownPayload.timestampLabel}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveNotification(null);
                              setActionFeedback('');
                            }}
                            aria-label="Dismiss preview notification"
                            className="p-0.5 text-[#9A9FA3] hover:text-[#F5F5F2] rounded"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="text-[13px] font-bold text-[#F5F5F2] leading-snug">
                          {shownPayload.title}
                        </div>
                        <p className="text-[11px] text-[#9A9FA3] leading-relaxed">
                          {shownPayload.body}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={handleNotificationAction}
                          className={`flex-1 font-mono text-[10px] font-bold uppercase tracking-wide py-1.5 px-2.5 rounded-md border transition-colors ${
                            shownPayload.accent === 'ok'
                              ? 'bg-[#10241A] border-[#4ADE80]/40 text-[#4ADE80] hover:bg-[#163424]'
                              : shownPayload.accent === 'sos'
                                ? 'bg-[#2A1010] border-[#F04444]/40 text-[#F04444] hover:bg-[#3A1616]'
                                : 'bg-[#252A2E] border-[#FFD21F]/40 text-[#FFD21F] hover:bg-[#2E3439]'
                          }`}
                        >
                          {shownPayload.actionLabel}
                        </button>
                        {driver?.phone && (
                          <a
                            href={`tel:${driver.phone.replace(/\s+/g, '')}`}
                            aria-label="Call bus driver from notification"
                            className="inline-flex items-center justify-center p-1.5 rounded-md bg-[#252A2E] border border-[#2C3237] text-[#F5F5F2] hover:border-[#FFD21F]"
                          >
                            <Phone className="w-3.5 h-3.5 text-[#FFD21F]" />
                          </a>
                        )}
                      </div>

                      {actionFeedback && (
                        <div className="flex items-center gap-1.5 font-mono text-[10px] text-[#4ADE80] pt-0.5">
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                          <span>{actionFeedback}</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-[#2C3237] bg-[#111416]/75 p-4 text-center space-y-2">
                      <Bell className="w-5 h-5 text-[#9A9FA3] mx-auto" />
                      <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#F5F5F2]">
                        No Active Test Push
                      </div>
                      <p className="text-[11px] text-[#9A9FA3] leading-snug">
                        Click <span className="text-[#FFD21F] font-semibold">Send Test Push</span> to preview a live arrival banner on this phone.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Lock Screen Footer Controls */}
              <div className="space-y-3 pt-4">
                <div className="flex items-center justify-between px-3">
                  <span
                    className="w-9 h-9 rounded-full bg-[#1B1F22]/90 border border-[#2C3237] flex items-center justify-center text-[#9A9FA3]"
                    aria-hidden="true"
                  >
                    <Flashlight className="w-4 h-4" />
                  </span>
                  <span className="font-mono text-[9px] uppercase tracking-widest text-[#9A9FA3]/75">
                    {route?.code} · {stopName?.split(' ')[0]}
                  </span>
                  <span
                    className="w-9 h-9 rounded-full bg-[#1B1F22]/90 border border-[#2C3237] flex items-center justify-center text-[#9A9FA3]"
                    aria-hidden="true"
                  >
                    <Camera className="w-4 h-4" />
                  </span>
                </div>
                <div className="mx-auto w-24 h-1 rounded-full bg-[#F5F5F2]/35" aria-hidden="true" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

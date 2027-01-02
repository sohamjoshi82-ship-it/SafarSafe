import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Fingerprint,
  Fuel,
  HeartPulse,
  Megaphone,
  Phone,
  RotateCcw,
  ShieldAlert,
  Siren,
  UserX,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useTransport } from '../context/TransportContext';
import { computeEtaMinutes, formatINR } from '../utils/transportLogic';
import { announceSafetyAlert, startAccidentSiren, stopAccidentSiren } from '../utils/soundEffects';
import { AlertTimeline } from './AlertTimeline';
import { PushNotificationPreview } from './PushNotificationPreview';
import { RouteComparisonCard } from './RouteComparisonCard';
import { SchoolBusProgressBar } from './SchoolBusProgressBar';
import { TransitMap } from './TransitMap';

const ABSENCE_REASONS = ['Fever / Sick today', 'Parent drop-off', 'Family travel', 'Doctor appointment'];

export const ParentView = () => {
  const {
    routes,
    students,
    drivers,
    attendanceEvents,
    alerts,
    optimizations,
    simulationRunning,
    selectedChildId,
    setSelectedChildId,
    markStudentNotGoing,
    restoreStudentGoing,
    sendSafetyAlert,
    acknowledgeAlert,
    soundEnabled,
    silencedSirenIds,
    silenceAccidentSiren,
    resumeAccidentSiren,
  } = useTransport();

  const parentChildren = students.filter((s) => s.isParentChild);
  const activeChild = parentChildren.find((c) => c.id === selectedChildId) ?? parentChildren[0];
  const activeRoute = routes.find((r) => r.id === activeChild.routeId) ?? routes[0];
  const opt = optimizations[activeRoute.id];
  const driver = drivers.find((d) => d.id === activeRoute.driverId);
  const childStopMeta = opt.stopMeta.find((m) => m.stop.id === activeChild.stopId);

  const [showAbsentModal, setShowAbsentModal] = useState(false);
  const [absentReason, setAbsentReason] = useState(ABSENCE_REASONS[0]);
  const [showAlertModal, setShowAlertModal] = useState(null);
  const [alertNote, setAlertNote] = useState('');
  const [forcedSirenId, setForcedSirenId] = useState(null);
  const mapCardRef = useRef(null);

  const routeAlerts = alerts.filter((a) => a.routeId === activeRoute.id);
  const activeRouteAlerts = routeAlerts.filter((a) => a.status !== 'resolved');
  const activeAccidentAlert = activeRouteAlerts.find((a) => a.type === 'accident') ?? null;
  const isSirenSilenced = activeAccidentAlert ? silencedSirenIds.includes(activeAccidentAlert.id) : false;
  const shouldSoundSiren = Boolean(
    activeAccidentAlert &&
      soundEnabled &&
      ((!activeAccidentAlert.acknowledgedByParent && !isSirenSilenced) || forcedSirenId === activeAccidentAlert.id)
  );

  useEffect(() => {
    if (shouldSoundSiren) {
      startAccidentSiren(true);
    } else {
      stopAccidentSiren();
    }
    return () => {
      stopAccidentSiren();
    };
  }, [shouldSoundSiren]);

  const childEvents = attendanceEvents
    .filter((e) => e.studentId === activeChild.id || e.routeId === activeRoute.id)
    .slice(0, 6);

  const etaMinutes =
    childStopMeta && childStopMeta.status === 'active'
      ? computeEtaMinutes(
          opt.optimizedDistanceKm,
          activeRoute.progress,
          childStopMeta.progress,
          activeRoute.speedKmh,
          activeRoute.segmentTraffic
        )
      : 0;

  const isNotGoing = activeChild.attendanceStatus === 'on_leave';

  const handleConfirmAlert = (e) => {
    e.preventDefault();
    if (!showAlertModal) return;
    sendSafetyAlert({
      type: showAlertModal,
      routeId: activeRoute.id,
      studentId: showAlertModal === 'sickness' ? activeChild.id : undefined,
      message:
        alertNote.trim() ||
        (showAlertModal === 'sickness'
          ? `${activeChild.name} is feeling unwell. Please check on board.`
          : showAlertModal === 'accident'
            ? 'Parent reported a possible road incident near route corridor.'
            : `Parent requested immediate SOS assistance for ${activeChild.name}.`),
      reportedBy: `${activeChild.parentName} (Parent)`,
    });
    if (showAlertModal === 'accident' && soundEnabled) {
      startAccidentSiren(true);
    }
    setAlertNote('');
    setShowAlertModal(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#9A9FA3]">Parent Safety & Live Route View</p>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-wide uppercase text-[#F5F5F2] leading-none mt-1">
            {activeChild.name}
          </h1>
          <p className="font-mono text-xs text-[#9A9FA3] mt-1.5 tabular-nums">
            Grade {activeChild.grade}-{activeChild.section} · Route <span className="text-[#FFD21F] font-semibold">{activeRoute.code}</span> · {activeRoute.vehicleNumber}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex bg-[#111416] p-1 rounded-lg border border-[#2C3237]">
            {parentChildren.map((child) => {
              const routeCode = routes.find((r) => r.id === child.routeId)?.code ?? '';
              const active = child.id === activeChild.id;
              return (
                <button
                  key={child.id}
                  type="button"
                  onClick={() => setSelectedChildId(child.id)}
                  className={`font-mono px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    active ? 'bg-[#FFD21F] text-[#080A0C]' : 'text-[#9A9FA3] hover:text-[#F5F5F2]'
                  }`}
                >
                  {child.name.split(' ')[0]} · {routeCode}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowAlertModal('sos')}
            className="font-mono inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold uppercase tracking-wide text-[#F5F5F2] bg-[#F04444] hover:bg-[#DC2626] rounded-lg whitespace-nowrap"
          >
            <Siren className="w-3.5 h-3.5" />
            SOS Alert
          </button>
        </div>
      </div>

      {activeAccidentAlert && (
        <div
          role="alert"
          aria-live="assertive"
          className={`rounded-xl border-2 px-4 py-3.5 bg-[#2A1010]/95 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
            shouldSoundSiren ? 'animate-siren-border shadow-lg' : 'border-[#F04444]/60'
          }`}
        >
          <div className="flex items-start gap-3">
            <span
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-[#080A0C] ${
                shouldSoundSiren ? 'animate-siren-strobe text-white' : 'bg-[#F04444] text-white'
              }`}
            >
              <Siren className="w-5 h-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-xl font-bold uppercase tracking-wide text-[#F5F5F2]">
                  Accident Siren {shouldSoundSiren ? 'Active' : isSirenSilenced ? 'Silenced' : !soundEnabled ? 'Muted' : 'Standby'} · Route {activeRoute.code}
                </span>
                <span
                  className={`font-mono text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                    shouldSoundSiren
                      ? 'bg-[#F04444] text-white border-[#F04444]'
                      : 'bg-[#1B1F22] text-[#F04444] border-[#F04444]/50'
                  }`}
                >
                  {shouldSoundSiren ? 'Sounding' : activeAccidentAlert.acknowledgedByParent ? 'Acknowledged' : isSirenSilenced ? 'Silenced' : !soundEnabled ? 'Audio Muted' : 'Standby'}
                </span>
              </div>
              <p className="text-xs text-[#F5F5F2]/90 mt-0.5">
                {activeAccidentAlert.message} · <span className="font-mono tabular-nums text-[#FFD21F]">{activeAccidentAlert.locationLabel}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 font-mono">
            {shouldSoundSiren ? (
              <button
                type="button"
                onClick={() => {
                  setForcedSirenId(null);
                  stopAccidentSiren();
                  silenceAccidentSiren(activeAccidentAlert.id);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#1B1F22] text-[#F5F5F2] border border-[#F04444]/60 hover:bg-[#252A2E]"
              >
                <VolumeX className="w-3.5 h-3.5" />
                Silence Siren
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setForcedSirenId(activeAccidentAlert.id);
                  resumeAccidentSiren(activeAccidentAlert.id);
                  startAccidentSiren(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#F04444] hover:bg-[#DC2626] text-white"
              >
                <Volume2 className="w-3.5 h-3.5" />
                Sound Siren
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setForcedSirenId(null);
                stopAccidentSiren();
                silenceAccidentSiren(activeAccidentAlert.id);
                announceSafetyAlert({
                  type: 'accident',
                  routeCode: activeRoute.code,
                  locationLabel: activeAccidentAlert.locationLabel,
                  enabled: true,
                });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#252A2E] text-[#FFD21F] border border-[#FFD21F]/40 hover:border-[#FFD21F]"
            >
              <Megaphone className="w-3.5 h-3.5" />
              Speak Alert
            </button>

            {!activeAccidentAlert.acknowledgedByParent && (
              <button
                type="button"
                onClick={() => {
                  setForcedSirenId(null);
                  stopAccidentSiren();
                  silenceAccidentSiren(activeAccidentAlert.id);
                  acknowledgeAlert(activeAccidentAlert.id, true);
                }}
                className="px-3 py-1.5 text-xs font-bold rounded-lg bg-[#FFD21F] hover:bg-[#E6BC10] text-[#080A0C]"
              >
                Acknowledge
              </button>
            )}

            {driver && (
              <a
                href={`tel:${driver.phone.replace(/\s+/g, '')}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#1B1F22] text-[#F5F5F2] border border-[#2C3237] hover:border-[#FFD21F]"
              >
                <Phone className="w-3.5 h-3.5 text-[#FFD21F]" />
                Call Driver
              </a>
            )}
          </div>
        </div>
      )}

      {activeRouteAlerts.length > 0 && (
        <div className="space-y-3">
          {activeRouteAlerts.map((al) => {
            const isOwnChildAlert = al.studentId === activeChild.id;
            const linkedStudent = isOwnChildAlert ? activeChild : null;
            return (
              <AlertTimeline
                key={al.id}
                alert={al}
                student={linkedStudent}
                showMedicalDetails={isOwnChildAlert}
                defaultExpanded={false}
                compact
                showActions={!al.acknowledgedByParent}
                onSpeak={(alertItem) => {
                  if (alertItem.type === 'accident') {
                    setForcedSirenId(null);
                    stopAccidentSiren();
                    silenceAccidentSiren(alertItem.id);
                  }
                  announceSafetyAlert({
                    type: alertItem.type,
                    routeCode: alertItem.routeCode,
                    studentName: isOwnChildAlert ? activeChild.name : undefined,
                    locationLabel: alertItem.locationLabel,
                    enabled: true,
                  });
                }}
                onAcknowledge={(id) => {
                  if (al.type === 'accident') {
                    stopAccidentSiren();
                    silenceAccidentSiren(id);
                  }
                  acknowledgeAlert(id, true);
                }}
              />
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div ref={mapCardRef} className="lg:col-span-8 bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#F5F5F2]">Live Fuel-Optimized Route Map</h2>
              <p className="text-xs text-[#9A9FA3]">
                {activeRoute.name} · Stop: {childStopMeta?.stop.name ?? 'Assigned stop'}
              </p>
            </div>
            {opt.isOptimized && (
              <span className="font-mono inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#10241A] border border-[#4ADE80]/40 text-[#4ADE80] text-xs font-semibold tabular-nums">
                <Fuel className="w-3.5 h-3.5" />
                {opt.skippedStops.length} stop skipped · -{opt.distanceSavedKm.toFixed(1)} km
              </span>
            )}
          </div>

          <TransitMap
            routes={routes}
            activeRouteId={activeRoute.id}
            highlightStopId={activeChild.stopId}
            alerts={alerts}
            heightClass="h-[360px] sm:h-[420px]"
          />

          <SchoolBusProgressBar
            percent={Math.round(activeRoute.progress * 100)}
            label={`${activeRoute.code} Optimized Trip Progress`}
            rightText={`${opt.optimizedDistanceKm.toFixed(1)} km active`}
            moving={simulationRunning && activeRoute.activeStatus !== 'alert'}
            delayed={activeRoute.activeStatus === 'alert'}
            stops={opt.activeStops.map((st, idx) => ({
              label: st.isSchool ? 'DPS Campus' : st.name,
              position: opt.activeStops.length > 1 ? Math.round((idx / (opt.activeStops.length - 1)) * 100) : 0,
              active: st.id === activeChild.stopId,
            }))}
          />
        </div>

        <div className="lg:col-span-4 flex flex-col gap-4">
          <div className="bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#9A9FA3]">Student ETA & Attendance</span>
              <Fingerprint className="w-4 h-4 text-[#FFD21F]" />
            </div>

            <div>
              <div className="font-display text-5xl font-extrabold text-[#FFD21F] tabular-nums leading-none">
                {isNotGoing ? 'Skipped' : etaMinutes > 0 ? `${etaMinutes} min` : 'At Stop'}
              </div>
              <p className="text-xs text-[#9A9FA3] mt-1.5">
                {isNotGoing
                  ? `Bus ${activeRoute.code} re-routed around ${childStopMeta?.stop.name ?? 'your stop'}`
                  : activeChild.attendanceStatus === 'boarded'
                    ? `Boarded safely via ${activeChild.lastScanMethod} at ${activeChild.lastScanTime}`
                    : activeChild.attendanceStatus === 'alighted'
                      ? `Reached safely via ${activeChild.lastScanMethod} at ${activeChild.lastScanTime}`
                      : `Awaiting RFID / Biometric scan at ${childStopMeta?.stop.name}`}
              </p>
            </div>

            <div className="bg-[#252A2E] border border-[#2C3237] rounded-lg p-3 grid grid-cols-2 gap-2 text-xs">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#9A9FA3]">RFID Tag</div>
                <div className="font-mono font-semibold text-[#F5F5F2] mt-0.5">{activeChild.rfidTag}</div>
              </div>
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#9A9FA3]">Biometric ID</div>
                <div className="font-mono font-semibold text-[#F5F5F2] mt-0.5">{activeChild.biometricId}</div>
              </div>
              <div className="col-span-2 pt-2 border-t border-[#2C3237]">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#9A9FA3]">
                  Medical Note · <span className="text-[#FFD21F] font-bold">{activeChild.bloodGroup ?? 'O+'}</span>
                </div>
                <div className="text-[#F5F5F2] mt-0.5">{activeChild.medicalNotes ?? 'No known allergies.'}</div>
              </div>
            </div>

            {!isNotGoing ? (
              <button
                type="button"
                onClick={() => setShowAbsentModal(true)}
                className="font-mono w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-[#080A0C] bg-[#FFD21F] hover:bg-[#E6BC10] rounded-lg transition-colors"
              >
                <UserX className="w-4 h-4" />
                Not Going Today (Optimize)
              </button>
            ) : (
              <button
                type="button"
                onClick={() => restoreStudentGoing(activeChild.id, 'Parent App')}
                className="font-mono w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-[#4ADE80] bg-[#10241A] hover:bg-[#153022] border border-[#4ADE80]/50 rounded-lg transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                Restore Pickup (Add Stop Back)
              </button>
            )}
          </div>

          <div className="bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-display text-xl font-bold uppercase tracking-wide text-[#F5F5F2]">Fuel Optimization Savings</span>
              <Fuel className="w-4 h-4 text-[#4ADE80]" />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-2.5 rounded-lg bg-[#252A2E] border border-[#2C3237]">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#9A9FA3]">Distance Saved</div>
                <div className="font-display text-2xl font-bold text-[#F5F5F2] tabular-nums mt-0.5 leading-none">
                  {opt.distanceSavedKm.toFixed(1)} km
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#10241A] border border-[#4ADE80]/35">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#4ADE80]">Fuel Saved</div>
                <div className="font-display text-2xl font-bold text-[#4ADE80] tabular-nums mt-0.5 leading-none">
                  {opt.fuelSavedLitres.toFixed(2)} L
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#252A2E] border border-[#2C3237]">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#9A9FA3]">Cost Saved</div>
                <div className="font-display text-2xl font-bold text-[#FFD21F] tabular-nums mt-0.5 leading-none">
                  {formatINR(opt.fuelCostSavedInr)}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#252A2E] border border-[#2C3237]">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#9A9FA3]">CO₂ Avoided</div>
                <div className="font-display text-2xl font-bold text-[#F5F5F2] tabular-nums mt-0.5 leading-none">
                  {opt.co2SavedKg.toFixed(2)} kg
                </div>
              </div>
            </div>
            <p className="font-mono text-[11px] text-[#9A9FA3] tabular-nums">
              Original {opt.originalDistanceKm.toFixed(1)} km → Optimized {opt.optimizedDistanceKm.toFixed(1)} km ({opt.efficiencyGainPercent}% shorter)
            </p>
          </div>

          <div className="bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-display text-xl font-bold uppercase tracking-wide text-[#F5F5F2]">Alert & Driver Contact</span>
              <ShieldAlert className="w-4 h-4 text-[#F04444]" />
            </div>
            <div className="grid grid-cols-2 gap-2 font-mono">
              <button
                type="button"
                onClick={() => setShowAlertModal('sickness')}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-[#080A0C] bg-[#FFD21F] hover:bg-[#E6BC10] rounded-lg"
              >
                <HeartPulse className="w-3.5 h-3.5" />
                Report Sickness
              </button>
              <button
                type="button"
                onClick={() => setShowAlertModal('accident')}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-[#F04444] hover:bg-[#DC2626] rounded-lg"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Report Accident
              </button>
            </div>
            {driver && (
              <div className="flex items-center justify-between pt-2 border-t border-[#2C3237] text-xs">
                <div>
                  <div className="font-semibold text-[#F5F5F2]">{driver.name}</div>
                  <div className="font-mono text-[#9A9FA3]">{driver.phone}</div>
                </div>
                <a
                  href={`tel:${driver.phone.replace(/\s+/g, '')}`}
                  className="font-mono inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#252A2E] text-[#FFD21F] border border-[#FFD21F]/40 font-semibold hover:border-[#FFD21F]"
                >
                  <Phone className="w-3.5 h-3.5" />
                  Call
                </a>
              </div>
            )}
          </div>
        </div>
      </div>

      <RouteComparisonCard route={activeRoute} opt={opt} />

      <PushNotificationPreview
        child={activeChild}
        route={activeRoute}
        stopName={childStopMeta?.stop.name ?? 'Assigned stop'}
        etaMinutes={etaMinutes}
        routeProgress={activeRoute.progress}
        stopProgress={childStopMeta?.progress ?? -1}
        attendanceStatus={activeChild.attendanceStatus}
        isNotGoing={isNotGoing}
        driver={driver}
        soundEnabled={soundEnabled}
        onViewMap={() => {
          mapCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl p-4 space-y-3">
          <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#F5F5F2]">RFID & Biometric Activity ({activeRoute.code})</h2>
          <div className="divide-y divide-[#2C3237]">
            {childEvents.map((ev) => {
              const stu = students.find((s) => s.id === ev.studentId);
              return (
                <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-[#F5F5F2]">
                      {stu?.name ?? 'Student'} ·{' '}
                      <span className={ev.type === 'not_going' ? 'text-[#FFD21F]' : ev.type === 'boarded' ? 'text-[#4ADE80]' : 'text-[#F5F5F2]'}>
                        {ev.type === 'boarded'
                          ? 'Boarded'
                          : ev.type === 'alighted'
                            ? 'Alighted'
                            : ev.type === 'not_going'
                              ? 'Not Going Today'
                              : 'Restored'}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-[#9A9FA3] mt-0.5">
                      {ev.method} · {ev.stopName} {ev.tagRef ? `· ${ev.tagRef}` : ''}
                    </div>
                  </div>
                  <span className="font-mono text-[#9A9FA3] tabular-nums shrink-0">{ev.timestamp}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl p-4 space-y-3">
          <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#F5F5F2]">Sickness / SOS / Accident Alert Feed</h2>
          {routeAlerts.length === 0 ? (
            <p className="text-xs text-[#9A9FA3] py-6 text-center">No safety alerts on route {activeRoute.code}.</p>
          ) : (
            <div className="divide-y divide-[#2C3237]">
              {routeAlerts.map((al) => (
                <div key={al.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-[#F5F5F2] flex items-center gap-1.5">
                      <span className={`font-mono uppercase text-[10px] font-bold ${al.type === 'sickness' ? 'text-[#FFD21F]' : 'text-[#F04444]'}`}>
                        {al.type}
                      </span>
                      <span>· {al.title}</span>
                    </div>
                    <p className="text-[#9A9FA3] mt-0.5">{al.message}</p>
                    <p className="text-[11px] text-[#9A9FA3] mt-0.5 font-mono tabular-nums">
                      {al.locationLabel} · Status: {al.status}
                    </p>
                  </div>
                  <span className="font-mono text-[#9A9FA3] tabular-nums shrink-0">{al.timestamp}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {showAbsentModal && (
        <div className="fixed inset-0 z-50 bg-[#080A0C]/75 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-[#1B1F22] rounded-2xl border border-[#2C3237] shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold uppercase tracking-wide text-[#F5F5F2]">Mark {activeChild.name} Not Going</h3>
              <button type="button" onClick={() => setShowAbsentModal(false)} className="text-[#9A9FA3] hover:text-[#F5F5F2]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#9A9FA3]">
              If no other student is boarding at <strong className="text-[#F5F5F2]">{childStopMeta?.stop.name}</strong>, route{' '}
              <strong className="text-[#FFD21F]">{activeRoute.code}</strong> will automatically skip that stop and recalculate the shortest fuel-efficient path on Google Maps.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {ABSENCE_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setAbsentReason(r)}
                  className={`px-3 py-2 text-xs font-medium rounded-lg border text-left ${
                    absentReason === r
                      ? 'bg-[#252A2E] border-[#FFD21F] text-[#FFD21F]'
                      : 'bg-[#111416] border-[#2C3237] text-[#F5F5F2]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2 font-mono">
              <button
                type="button"
                onClick={() => setShowAbsentModal(false)}
                className="px-4 py-2 text-xs font-medium text-[#9A9FA3] hover:text-[#F5F5F2] rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  markStudentNotGoing(activeChild.id, absentReason, 'Parent App');
                  setShowAbsentModal(false);
                }}
                className="px-4 py-2 text-xs font-bold text-[#080A0C] bg-[#FFD21F] hover:bg-[#E6BC10] rounded-lg"
              >
                Confirm & Optimize
              </button>
            </div>
          </div>
        </div>
      )}

      {showAlertModal && (
        <div className="fixed inset-0 z-50 bg-[#080A0C]/75 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleConfirmAlert} className="bg-[#1B1F22] rounded-2xl border border-[#2C3237] shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold uppercase tracking-wide text-[#F5F5F2]">
                Send {showAlertModal === 'sos' ? 'SOS' : showAlertModal === 'accident' ? 'Accident' : 'Sickness'} Alert
              </h3>
              <button type="button" onClick={() => setShowAlertModal(null)} className="text-[#9A9FA3] hover:text-[#F5F5F2]">
                <X className="w-5 h-5" />
              </button>
            </div>
            {showAlertModal === 'accident' && (
              <p className="text-xs text-[#F5F5F2] bg-[#2A1010] border border-[#F04444]/60 rounded-lg p-2.5 flex items-start gap-2">
                <Siren className="w-4 h-4 shrink-0 mt-0.5 text-[#F04444]" />
                <span>
                  Dispatching an accident alert sounds the continuous emergency siren on the Parent screen and pauses bus movement on {activeRoute.code}.
                </span>
              </p>
            )}
            <textarea
              rows={3}
              value={alertNote}
              onChange={(e) => setAlertNote(e.target.value)}
              placeholder={`Describe the ${showAlertModal === 'sos' ? 'SOS' : showAlertModal} situation for ${activeRoute.code}...`}
              className="w-full bg-[#111416] border border-[#2C3237] rounded-lg p-3 text-xs text-[#F5F5F2] placeholder:text-[#9A9FA3]/70 focus:outline-none focus:ring-2 focus:ring-[#FFD21F]"
            />
            <div className="flex justify-end gap-2 font-mono">
              <button type="button" onClick={() => setShowAlertModal(null)} className="px-4 py-2 text-xs text-[#9A9FA3] hover:text-[#F5F5F2]">
                Cancel
              </button>
              <button
                type="submit"
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg ${
                  showAlertModal === 'sickness' ? 'bg-[#FFD21F] hover:bg-[#E6BC10] text-[#080A0C]' : 'bg-[#F04444] hover:bg-[#DC2626] text-white'
                }`}
              >
                {showAlertModal === 'accident' && <Siren className="w-3.5 h-3.5" />}
                {showAlertModal === 'accident' ? 'Dispatch & Sound Siren' : 'Dispatch Alert Now'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Fingerprint,
  Fuel,
  HeartPulse,
  Leaf,
  MapPin,
  Navigation,
  RotateCcw,
  ScanFace,
  Siren,
  UserX,
  Wifi,
  X,
} from 'lucide-react';
import { useTransport } from '../context/TransportContext';
import { formatINR, getNextActiveStop } from '../utils/transportLogic';
import { ScanSimulatorModal } from './ScanSimulatorModal';
import { SchoolBusProgressBar } from './SchoolBusProgressBar';

const SCAN_METHODS = [
  { id: 'RFID Card', label: 'RFID Card', icon: <Wifi className="w-3.5 h-3.5" /> },
  { id: 'Fingerprint', label: 'Fingerprint', icon: <Fingerprint className="w-3.5 h-3.5" /> },
  { id: 'Face Match', label: 'Face Match', icon: <ScanFace className="w-3.5 h-3.5" /> },
];

export const DriverView = () => {
  const {
    routes,
    students,
    drivers,
    optimizations,
    simulationRunning,
    selectedDriverRouteId,
    setSelectedDriverRouteId,
    markStudentNotGoing,
    restoreStudentGoing,
    sendSafetyAlert,
  } = useTransport();

  const route = routes.find((r) => r.id === selectedDriverRouteId) ?? routes[0];
  const driver = drivers.find((d) => d.id === route.driverId);
  const opt = optimizations[route.id];
  const routeStudents = students.filter((s) => s.routeId === route.id);
  const nextStop = getNextActiveStop(route, opt, students);

  const [scanMethod, setScanMethod] = useState('RFID Card');
  const [activeScan, setActiveScan] = useState(null); // { student, action }
  const [alertModal, setAlertModal] = useState(null);
  const [alertStudentId, setAlertStudentId] = useState(routeStudents[0]?.id ?? '');
  const [alertNote, setAlertNote] = useState('');

  const handleDispatchAlert = (e) => {
    e.preventDefault();
    if (!alertModal) return;
    sendSafetyAlert({
      type: alertModal,
      routeId: route.id,
      studentId: alertModal === 'sickness' ? alertStudentId : undefined,
      message:
        alertNote.trim() ||
        (alertModal === 'sickness'
          ? 'Student feeling unwell on board. Medical check requested on arrival.'
          : alertModal === 'accident'
            ? 'Minor collision reported on route. All students currently safe inside bus; school notified.'
            : 'Driver activated SOS emergency alert. Please contact vehicle immediately.'),
      reportedBy: `${driver?.name ?? 'Driver'} (${route.code})`,
    });
    setAlertNote('');
    setAlertModal(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#9A9FA3]">Driver Console · Simplified Operations</p>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-wide uppercase text-[#F5F5F2] leading-none mt-1">
            {driver?.name ?? 'Assigned Driver'}
          </h1>
          <p className="font-mono text-xs text-[#9A9FA3] mt-1.5">
            Route <span className="text-[#FFD21F] font-semibold">{route.code}</span> · {route.vehicleNumber} · {route.name}
          </p>
        </div>

        <select
          aria-label="Select driver route"
          value={route.id}
          onChange={(e) => setSelectedDriverRouteId(e.target.value)}
          className="font-mono border border-[#2C3237] bg-[#1B1F22] rounded-lg px-3.5 py-2 text-xs font-semibold text-[#F5F5F2]"
        >
          {routes.map((r) => (
            <option key={r.id} value={r.id}>
              {r.code} · {r.vehicleNumber} ({r.name})
            </option>
          ))}
        </select>
      </div>

      <div className="bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl p-4">
        <SchoolBusProgressBar
          percent={Math.round(route.progress * 100)}
          label={`${route.code} Live Fuel-Optimized Route (${opt.activeStops.length} active · ${opt.skippedStops.length} skipped)`}
          rightText={`-${opt.fuelSavedLitres.toFixed(2)} L saved`}
          moving={simulationRunning && route.activeStatus !== 'alert'}
          delayed={route.activeStatus === 'alert'}
          stops={opt.activeStops.map((st, idx) => ({
            label: st.isSchool ? 'DPS Campus' : st.name,
            position: opt.activeStops.length > 1 ? Math.round((idx / (opt.activeStops.length - 1)) * 100) : 0,
          }))}
        />
      </div>

      {nextStop && (
        <section
          aria-label="Next stop boarding checklist"
          className="bg-[#1B1F22]/92 border border-[#FFD21F]/45 rounded-xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#FFD21F] text-[#080A0C] flex items-center justify-center shrink-0">
                <Navigation className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#252A2E] border border-[#FFD21F]/45 text-[#FFD21F]">
                    Next Stop · {nextStop.stopNumber} of {nextStop.totalActiveStops}
                  </span>
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#9A9FA3]">
                    Scheduled {nextStop.stop.scheduledTime}
                  </span>
                  {nextStop.skippedAhead.length > 0 && (
                    <span className="font-mono text-[10px] font-semibold text-[#4ADE80]">
                      · Bypassing {nextStop.skippedAhead.length} empty stop{nextStop.skippedAhead.length === 1 ? '' : 's'}
                    </span>
                  )}
                </div>
                <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-wide text-[#F5F5F2] leading-tight mt-1">
                  {nextStop.stop.name}
                </h2>
                <p className="text-xs text-[#9A9FA3] flex items-center gap-1.5 mt-0.5">
                  <MapPin className="w-3.5 h-3.5 text-[#FFD21F] shrink-0" />
                  {nextStop.stop.area} · {nextStop.stopsRemaining} stop{nextStop.stopsRemaining === 1 ? '' : 's'} remaining after this
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 shrink-0 border-t md:border-t-0 md:border-l border-[#2C3237] pt-3 md:pt-0 md:pl-5">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#9A9FA3]">ETA</div>
                <div className={`font-display text-3xl font-extrabold tabular-nums leading-none mt-0.5 ${nextStop.isArrivingNow ? 'text-[#4ADE80]' : 'text-[#FFD21F]'}`}>
                  {nextStop.isArrivingNow ? 'Arriving' : `${nextStop.etaMinutes} min`}
                </div>
              </div>
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#9A9FA3]">Checked In</div>
                <div className="font-display text-3xl font-extrabold text-[#F5F5F2] tabular-nums leading-none mt-0.5">
                  {nextStop.boardedCount}/{nextStop.assignedStudents.length}
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-[#2C3237] pt-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#9A9FA3]">
                Stop Boarding Checklist ({nextStop.assignedStudents.length} student{nextStop.assignedStudents.length === 1 ? '' : 's'})
              </span>
              <span className="font-mono text-[10px] text-[#9A9FA3]">Active method: {scanMethod}</span>
            </div>

            {nextStop.assignedStudents.length === 0 ? (
              <p className="text-xs text-[#9A9FA3] py-2">No students assigned to this stop.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {nextStop.assignedStudents.map((stu) => {
                  const isBoarded = stu.attendanceStatus === 'boarded';
                  const isAbsent = stu.attendanceStatus === 'on_leave';
                  return (
                    <div
                      key={stu.id}
                      className={`rounded-lg border p-3 flex flex-wrap items-center justify-between gap-2 ${
                        isBoarded
                          ? 'bg-[#10241A]/80 border-[#4ADE80]/40'
                          : isAbsent
                            ? 'bg-[#111416] border-[#2C3237] border-dashed'
                            : 'bg-[#252A2E] border-[#2C3237]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 font-mono text-xs font-bold ${
                            isBoarded
                              ? 'bg-[#4ADE80] text-[#080A0C]'
                              : isAbsent
                                ? 'bg-[#1B1F22] text-[#9A9FA3]'
                                : 'bg-[#111416] text-[#FFD21F] border border-[#FFD21F]/40'
                          }`}
                        >
                          {isBoarded ? <CheckCircle2 className="w-4 h-4" /> : stu.name.slice(0, 1)}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#F5F5F2] truncate">{stu.name}</div>
                          <div className="font-mono text-[10px] text-[#9A9FA3] tabular-nums">
                            {stu.rfidTag} ·{' '}
                            {isBoarded
                              ? `Boarded (${stu.lastScanMethod})`
                              : isAbsent
                                ? 'Marked absent'
                                : stu.attendanceStatus === 'alighted'
                                  ? 'Alighted'
                                  : 'Pending scan'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 font-mono shrink-0">
                        {isAbsent ? (
                          <button
                            type="button"
                            onClick={() => restoreStudentGoing(stu.id, 'Driver Console')}
                            className="px-2.5 py-1.5 text-[11px] font-bold rounded-md bg-[#10241A] border border-[#4ADE80]/40 text-[#4ADE80]"
                          >
                            Restore
                          </button>
                        ) : isBoarded ? (
                          <button
                            type="button"
                            onClick={() => setActiveScan({ student: stu, action: 'alighted' })}
                            className="px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-[#1B1F22] border border-[#2C3237] text-[#F5F5F2] hover:border-[#FFD21F]"
                          >
                            Scan Exit
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setActiveScan({ student: stu, action: 'boarded' })}
                              className="px-2.5 py-1.5 text-[11px] font-bold rounded-md bg-[#FFD21F] hover:bg-[#E6BC10] text-[#080A0C]"
                            >
                              Board
                            </button>
                            <button
                              type="button"
                              onClick={() => markStudentNotGoing(stu.id, 'No-show at stop', 'Driver Console')}
                              className="px-2 py-1.5 text-[11px] font-semibold rounded-md border border-[#FFD21F]/35 text-[#FFD21F] hover:bg-[#1B1F22]"
                            >
                              Absent
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      <div className="bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl p-4 space-y-3">
        <div>
          <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#F5F5F2]">Instant Parent Emergency Alerts</h2>
          <p className="text-xs text-[#9A9FA3]">One tap notifies all parents on {route.code} and the school control room with live GPS coordinates.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
          <button
            type="button"
            onClick={() => {
              setAlertStudentId(routeStudents[0]?.id ?? '');
              setAlertModal('sickness');
            }}
            className="flex items-center justify-center gap-2.5 py-4 px-4 rounded-xl bg-[#FFD21F] hover:bg-[#E6BC10] border border-[#FFD21F] text-[#080A0C] font-bold text-sm uppercase tracking-wide transition-colors"
          >
            <HeartPulse className="w-5 h-5" />
            Report Sickness
          </button>
          <button
            type="button"
            onClick={() => setAlertModal('sos')}
            className="flex items-center justify-center gap-2.5 py-4 px-4 rounded-xl bg-[#F04444] hover:bg-[#DC2626] border border-[#F04444] text-white font-bold text-sm uppercase tracking-wide transition-colors"
          >
            <Siren className="w-5 h-5" />
            Trigger SOS
          </button>
          <button
            type="button"
            onClick={() => setAlertModal('accident')}
            className="flex items-center justify-center gap-2.5 py-4 px-4 rounded-xl bg-[#2A1010] hover:bg-[#3A1515] border border-[#F04444]/70 text-[#F5F5F2] font-bold text-sm uppercase tracking-wide transition-colors"
          >
            <AlertTriangle className="w-5 h-5 text-[#F04444]" />
            Report Accident
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#F5F5F2]">Auto-Optimized Stop Order</h2>
              <p className="text-xs text-[#9A9FA3]">Stops with all students absent are automatically bypassed.</p>
            </div>
            <Fuel className="w-5 h-5 text-[#4ADE80] shrink-0" />
          </div>

          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="p-2.5 rounded-lg bg-[#252A2E] border border-[#2C3237]">
              <div className="font-mono text-[10px] uppercase text-[#9A9FA3]">Distance</div>
              <div className="font-display text-2xl font-bold text-[#F5F5F2] tabular-nums leading-none mt-1">
                -{opt.distanceSavedKm.toFixed(1)} km
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#10241A] border border-[#4ADE80]/35">
              <div className="font-mono text-[10px] uppercase text-[#4ADE80]">Fuel Saved</div>
              <div className="font-display text-2xl font-bold text-[#4ADE80] tabular-nums leading-none mt-1">
                {opt.fuelSavedLitres.toFixed(2)} L
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#252A2E] border border-[#2C3237]">
              <div className="font-mono text-[10px] uppercase text-[#9A9FA3]">Cost Saved</div>
              <div className="font-display text-2xl font-bold text-[#FFD21F] tabular-nums leading-none mt-1">
                {formatINR(opt.fuelCostSavedInr)}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {opt.stopMeta.map((meta) => {
              const skipped = meta.status === 'skipped';
              return (
                <div
                  key={meta.stop.id}
                  className={`p-3 rounded-lg border flex items-center justify-between gap-2 text-xs ${
                    skipped
                      ? 'bg-[#111416] border-[#2C3237] border-dashed text-[#9A9FA3]'
                      : meta.status === 'school'
                        ? 'bg-[#252A2E] border-[#FFD21F]/50 text-[#F5F5F2]'
                        : 'bg-[#252A2E] border-[#2C3237] text-[#F5F5F2]'
                  }`}
                >
                  <div>
                    <div className={`font-semibold ${skipped ? 'line-through' : ''}`}>
                      {meta.orderIndex !== null ? `#${meta.orderIndex + 1} · ` : ''}
                      {meta.stop.name}
                    </div>
                    <div className="text-[11px] text-[#9A9FA3] mt-0.5">
                      {meta.stop.area}
                      {meta.studentNames.length > 0 ? ` · ${meta.studentNames.join(', ')}` : ''}
                    </div>
                  </div>
                  <span
                    className={`font-mono font-bold whitespace-nowrap text-[11px] ${
                      skipped ? 'text-[#F04444]' : 'text-[#FFD21F]'
                    }`}
                  >
                    {skipped ? 'SKIPPED' : meta.stop.scheduledTime}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="font-mono flex items-center justify-between text-[11px] text-[#9A9FA3] pt-2 border-t border-[#2C3237]">
            <span className="inline-flex items-center gap-1 text-[#4ADE80]">
              <Leaf className="w-3.5 h-3.5" />
              {opt.co2SavedKg.toFixed(2)} kg CO₂ avoided
            </span>
            <span className="tabular-nums">~{opt.timeSavedMinutes} min faster</span>
          </div>
        </div>

        <div className="lg:col-span-7 bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl p-4 space-y-4">
          <div className="space-y-3">
            <div>
              <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#F5F5F2]">RFID & Biometric Student Scanner</h2>
              <p className="text-xs text-[#9A9FA3]">Verify boarding/exit or mark a student absent to immediately re-optimize.</p>
            </div>
            <div className="flex flex-wrap gap-1.5 font-mono">
              {SCAN_METHODS.map((m) => {
                const active = scanMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setScanMethod(m.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#FFD21F] text-[#080A0C] border-[#FFD21F]'
                        : 'bg-[#252A2E] text-[#9A9FA3] border-[#2C3237] hover:text-[#F5F5F2]'
                    }`}
                  >
                    {m.icon}
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-[#2C3237]">
            {routeStudents.map((stu) => {
              const stop = route.stops.find((s) => s.id === stu.stopId);
              const isAbsent = stu.attendanceStatus === 'on_leave';
              return (
                <div key={stu.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#F5F5F2]">
                      {stu.name}{' '}
                      <span className="text-xs font-normal text-[#9A9FA3]">
                        · Grade {stu.grade}-{stu.section}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#9A9FA3] font-mono mt-0.5 tabular-nums">
                      {stop?.name} · {stu.rfidTag} · {stu.biometricId}
                    </div>
                    <div className="font-mono text-xs mt-1 font-medium">
                      {stu.attendanceStatus === 'boarded' && (
                        <span className="inline-flex items-center gap-1 text-[#4ADE80]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Boarded via {stu.lastScanMethod} ({stu.lastScanTime})
                        </span>
                      )}
                      {stu.attendanceStatus === 'alighted' && (
                        <span className="text-[#F5F5F2]">Alighted ({stu.lastScanTime})</span>
                      )}
                      {stu.attendanceStatus === 'on_leave' && (
                        <span className="text-[#FFD21F]">Not going today ({stu.leaveReason})</span>
                      )}
                      {stu.attendanceStatus === 'awaiting' && (
                        <span className="text-[#9A9FA3]">Awaiting scan</span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 font-mono">
                    {!isAbsent ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setActiveScan({ student: stu, action: 'boarded' })}
                          className="px-3 py-2 text-xs font-bold text-[#080A0C] bg-[#FFD21F] hover:bg-[#E6BC10] rounded-lg"
                        >
                          Scan Board ({scanMethod.split(' ')[0]})
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveScan({ student: stu, action: 'alighted' })}
                          className="px-3 py-2 text-xs font-semibold text-[#F5F5F2] bg-[#252A2E] hover:bg-[#2F363C] border border-[#2C3237] rounded-lg"
                        >
                          Scan Exit
                        </button>
                        <button
                          type="button"
                          onClick={() => markStudentNotGoing(stu.id, 'Marked absent by driver', 'School Desk')}
                          className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-[#FFD21F] hover:bg-[#252A2E] border border-[#FFD21F]/35 rounded-lg"
                          title="Mark not going and optimize route"
                        >
                          <UserX className="w-3.5 h-3.5" />
                          Absent
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => restoreStudentGoing(stu.id, 'School Desk')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#4ADE80] bg-[#10241A] hover:bg-[#153022] border border-[#4ADE80]/40 rounded-lg"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore Student
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {alertModal && (
        <div className="fixed inset-0 z-50 bg-[#080A0C]/75 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleDispatchAlert} className="bg-[#1B1F22] rounded-2xl border border-[#2C3237] shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold uppercase tracking-wide text-[#F5F5F2]">
                Broadcast {alertModal} Alert to Parents
              </h3>
              <button type="button" onClick={() => setAlertModal(null)} className="text-[#9A9FA3] hover:text-[#F5F5F2]">
                <X className="w-5 h-5" />
              </button>
            </div>

            {alertModal === 'sickness' && (
              <div>
                <label className="font-mono block text-[11px] uppercase tracking-wider font-semibold text-[#9A9FA3] mb-1">Affected Student</label>
                <select
                  value={alertStudentId}
                  onChange={(e) => setAlertStudentId(e.target.value)}
                  className="w-full bg-[#111416] border border-[#2C3237] rounded-lg px-3 py-2 text-xs text-[#F5F5F2]"
                >
                  {routeStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} (Grade {s.grade}-{s.section})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <textarea
              rows={3}
              value={alertNote}
              onChange={(e) => setAlertNote(e.target.value)}
              placeholder={
                alertModal === 'sickness'
                  ? 'e.g., Motion sickness / fever; seated in front row near driver...'
                  : alertModal === 'accident'
                    ? 'e.g., Minor fender bender near Baner signal; all students safe...'
                    : 'e.g., Emergency medical or security help needed immediately...'
              }
              className="w-full bg-[#111416] border border-[#2C3237] rounded-lg p-3 text-xs text-[#F5F5F2] placeholder:text-[#9A9FA3]/70 focus:outline-none focus:ring-2 focus:ring-[#FFD21F]"
            />

            <div className="flex justify-end gap-2 font-mono">
              <button type="button" onClick={() => setAlertModal(null)} className="px-4 py-2 text-xs text-[#9A9FA3] hover:text-[#F5F5F2]">
                Cancel
              </button>
              <button
                type="submit"
                className={`px-4 py-2 text-xs font-bold rounded-lg ${
                  alertModal === 'sickness' ? 'bg-[#FFD21F] hover:bg-[#E6BC10] text-[#080A0C]' : 'bg-[#F04444] hover:bg-[#DC2626] text-white'
                }`}
              >
                Alert All Parents on {route.code}
              </button>
            </div>
          </form>
        </div>
      )}

      {activeScan && (
        <ScanSimulatorModal
          student={activeScan.student}
          route={route}
          action={activeScan.action}
          initialMethod={scanMethod}
          onClose={() => setActiveScan(null)}
        />
      )}
    </div>
  );
};

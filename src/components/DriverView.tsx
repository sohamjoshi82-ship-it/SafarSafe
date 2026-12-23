import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Fingerprint,
  Fuel,
  HeartPulse,
  Leaf,
  RotateCcw,
  ScanFace,
  Siren,
  UserCheck,
  UserX,
  Wifi,
  X,
} from 'lucide-react';
import { useTransport } from '../context/TransportContext';
import type { AlertType, ScanMethod } from '../types/transport';
import { formatINR } from '../utils/transportLogic';
import { SchoolBusProgressBar } from './SchoolBusProgressBar';

const SCAN_METHODS: Array<{ id: ScanMethod; label: string; icon: React.ReactNode }> = [
  { id: 'RFID Card', label: 'RFID Card', icon: <Wifi className="w-3.5 h-3.5" /> },
  { id: 'Fingerprint', label: 'Fingerprint', icon: <Fingerprint className="w-3.5 h-3.5" /> },
  { id: 'Face Match', label: 'Face Match', icon: <ScanFace className="w-3.5 h-3.5" /> },
  { id: 'Bluetooth Beacon', label: 'BLE Beacon', icon: <UserCheck className="w-3.5 h-3.5" /> },
];

export const DriverView: React.FC = () => {
  const {
    routes,
    students,
    drivers,
    optimizations,
    simulationRunning,
    selectedDriverRouteId,
    setSelectedDriverRouteId,
    recordStudentScan,
    markStudentNotGoing,
    restoreStudentGoing,
    sendSafetyAlert,
  } = useTransport();

  const route = routes.find((r) => r.id === selectedDriverRouteId) ?? routes[0];
  const driver = drivers.find((d) => d.id === route.driverId);
  const opt = optimizations[route.id];
  const routeStudents = students.filter((s) => s.routeId === route.id);

  const [scanMethod, setScanMethod] = useState<ScanMethod>('RFID Card');
  const [alertModal, setAlertModal] = useState<AlertType | null>(null);
  const [alertStudentId, setAlertStudentId] = useState<string>(routeStudents[0]?.id ?? '');
  const [alertNote, setAlertNote] = useState('');

  const handleDispatchAlert = (e: React.FormEvent) => {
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
      {/* Header & Route Picker */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#5B7399]">Driver Console · Simplified Operations</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F2957] mt-0.5">
            {driver?.name ?? 'Assigned Driver'}
          </h1>
          <p className="text-xs text-[#334E7B] mt-1">
            Route {route.code} · {route.vehicleNumber} · {route.name}
          </p>
        </div>

        <select
          aria-label="Select driver route"
          value={route.id}
          onChange={(e) => setSelectedDriverRouteId(e.target.value)}
          className="border border-[#C9DCF8] bg-white rounded-lg px-3.5 py-2 text-xs font-semibold text-[#0F2957]"
        >
          {routes.map((r) => (
            <option key={r.id} value={r.id}>
              {r.code} · {r.vehicleNumber} ({r.name})
            </option>
          ))}
        </select>
      </div>

      {/* Live Progress Bar */}
      <div className="bg-white border border-[#DCE7F7] rounded-xl p-4">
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

      {/* 3 Big One-Tap Parent Alert Buttons: Sickness / SOS / Accident */}
      <div className="bg-white border border-[#DCE7F7] rounded-xl p-4 space-y-3">
        <div>
          <h2 className="text-base font-semibold text-[#0F2957]">Instant Parent Emergency Alerts</h2>
          <p className="text-xs text-[#5B7399]">One tap notifies all parents on {route.code} and the school control room with live GPS coordinates.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => {
              setAlertStudentId(routeStudents[0]?.id ?? '');
              setAlertModal('sickness');
            }}
            className="flex items-center justify-center gap-2.5 py-4 px-4 rounded-xl bg-amber-50 hover:bg-amber-100 border-2 border-amber-300 text-amber-950 font-semibold text-sm transition-colors"
          >
            <HeartPulse className="w-5 h-5 text-amber-700" />
            Report Sickness
          </button>
          <button
            type="button"
            onClick={() => setAlertModal('sos')}
            className="flex items-center justify-center gap-2.5 py-4 px-4 rounded-xl bg-red-600 hover:bg-red-700 border-2 border-red-700 text-white font-semibold text-sm shadow-sm transition-colors"
          >
            <Siren className="w-5 h-5" />
            Trigger SOS
          </button>
          <button
            type="button"
            onClick={() => setAlertModal('accident')}
            className="flex items-center justify-center gap-2.5 py-4 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 border-2 border-rose-400 text-rose-950 font-semibold text-sm transition-colors"
          >
            <AlertTriangle className="w-5 h-5 text-rose-700" />
            Report Accident
          </button>
        </div>
      </div>

      {/* Main Split: Fuel-Optimal Stop Sequence + RFID / Biometric Boarding Console */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Route Optimization Panel */}
        <div className="lg:col-span-5 bg-white border border-[#DCE7F7] rounded-xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#0F2957]">Auto-Optimized Stop Order</h2>
              <p className="text-xs text-[#5B7399]">Stops with all students absent are automatically bypassed.</p>
            </div>
            <Fuel className="w-5 h-5 text-emerald-600 shrink-0" />
          </div>

          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="p-2.5 rounded-lg bg-[#F6F9FE] border border-[#E6EFFC]">
              <div className="text-[#5B7399]">Distance</div>
              <div className="font-display text-base font-bold text-[#0F2957] tabular-nums">
                -{opt.distanceSavedKm.toFixed(1)} km
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
              <div className="text-emerald-800">Fuel Saved</div>
              <div className="font-display text-base font-bold text-emerald-900 tabular-nums">
                {opt.fuelSavedLitres.toFixed(2)} L
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#F6F9FE] border border-[#E6EFFC]">
              <div className="text-[#5B7399]">Cost Saved</div>
              <div className="font-display text-base font-bold text-[#1D4ED8] tabular-nums">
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
                      ? 'bg-slate-50 border-slate-300 border-dashed text-slate-500'
                      : meta.status === 'school'
                        ? 'bg-[#EFF6FF] border-[#93C5FD] text-[#0F2957]'
                        : 'bg-white border-[#DCE7F7] text-[#0F2957]'
                  }`}
                >
                  <div>
                    <div className={`font-semibold ${skipped ? 'line-through' : ''}`}>
                      {meta.orderIndex !== null ? `#${meta.orderIndex + 1} · ` : ''}
                      {meta.stop.name}
                    </div>
                    <div className="text-[11px] opacity-80 mt-0.5">
                      {meta.stop.area}
                      {meta.studentNames.length > 0 ? ` · ${meta.studentNames.join(', ')}` : ''}
                    </div>
                  </div>
                  <span
                    className={`font-semibold whitespace-nowrap text-[11px] ${
                      skipped ? 'text-amber-700' : 'text-[#1D4ED8]'
                    }`}
                  >
                    {skipped ? 'SKIPPED' : meta.stop.scheduledTime}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#5B7399] pt-2 border-t border-[#EBF2FC]">
            <span className="inline-flex items-center gap-1">
              <Leaf className="w-3.5 h-3.5 text-emerald-600" />
              {opt.co2SavedKg.toFixed(2)} kg CO₂ avoided
            </span>
            <span className="tabular-nums">~{opt.timeSavedMinutes} min faster</span>
          </div>
        </div>

        {/* RFID / Biometrics Scanner Console */}
        <div className="lg:col-span-7 bg-white border border-[#DCE7F7] rounded-xl p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#0F2957]">RFID & Biometric Student Scanner</h2>
              <p className="text-xs text-[#5B7399]">Verify boarding/exit or mark a student absent to immediately re-optimize.</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SCAN_METHODS.map((m) => {
                const active = scanMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setScanMethod(m.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                        : 'bg-[#F6F9FE] text-[#334E7B] border-[#DCE7F7] hover:bg-[#EFF6FF]'
                    }`}
                  >
                    {m.icon}
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-[#EBF2FC]">
            {routeStudents.map((stu) => {
              const stop = route.stops.find((s) => s.id === stu.stopId);
              const isAbsent = stu.attendanceStatus === 'on_leave';
              return (
                <div key={stu.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#0F2957] flex items-center gap-2">
                      <span>{stu.name}</span>
                      <span className="text-xs font-normal text-[#5B7399]">
                        Grade {stu.grade}-{stu.section}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#5B7399] font-mono mt-0.5 tabular-nums">
                      {stop?.name} · {stu.rfidTag} · {stu.biometricId}
                    </div>
                    <div className="text-xs mt-1 font-medium">
                      {stu.attendanceStatus === 'boarded' && (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Boarded via {stu.lastScanMethod} ({stu.lastScanTime})
                        </span>
                      )}
                      {stu.attendanceStatus === 'alighted' && (
                        <span className="text-[#1D4ED8]">Alighted ({stu.lastScanTime})</span>
                      )}
                      {stu.attendanceStatus === 'on_leave' && (
                        <span className="text-amber-700">Not going today ({stu.leaveReason})</span>
                      )}
                      {stu.attendanceStatus === 'awaiting' && (
                        <span className="text-[#5B7399]">Awaiting scan</span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!isAbsent ? (
                      <>
                        <button
                          type="button"
                          onClick={() => recordStudentScan(stu.id, 'boarded', scanMethod)}
                          className="px-3 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
                        >
                          Board ({scanMethod.split(' ')[0]})
                        </button>
                        <button
                          type="button"
                          onClick={() => recordStudentScan(stu.id, 'alighted', scanMethod)}
                          className="px-3 py-2 text-xs font-semibold text-[#0F2957] bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#C9DCF8] rounded-lg"
                        >
                          Exit
                        </button>
                        <button
                          type="button"
                          onClick={() => markStudentNotGoing(stu.id, 'Marked absent by driver', 'School Desk')}
                          className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-amber-800 hover:bg-amber-50 border border-amber-200 rounded-lg"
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
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#93C5FD] rounded-lg"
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

      {/* Modal: Driver Sickness / SOS / Accident Broadcast */}
      {alertModal && (
        <div className="fixed inset-0 z-50 bg-[#0F2957]/40 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleDispatchAlert} className="bg-white rounded-2xl border border-[#DCE7F7] shadow-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#0F2957] capitalize">
                Broadcast {alertModal} Alert to Parents
              </h3>
              <button type="button" onClick={() => setAlertModal(null)} className="text-[#5B7399] hover:text-[#0F2957]">
                <X className="w-5 h-5" />
              </button>
            </div>

            {alertModal === 'sickness' && (
              <div>
                <label className="block text-xs font-semibold text-[#0F2957] mb-1">Affected Student</label>
                <select
                  value={alertStudentId}
                  onChange={(e) => setAlertStudentId(e.target.value)}
                  className="w-full border border-[#C9DCF8] rounded-lg px-3 py-2 text-xs text-[#0F2957]"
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
              className="w-full border border-[#C9DCF8] rounded-lg p-3 text-xs text-[#0F2957] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAlertModal(null)} className="px-4 py-2 text-xs text-[#334E7B]">
                Cancel
              </button>
              <button
                type="submit"
                className={`px-4 py-2 text-xs font-semibold text-white rounded-lg ${
                  alertModal === 'sickness' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                Alert All Parents on {route.code}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

import React, { useState } from 'react';
import {
  Download,
  Fingerprint,
  Fuel,
  RotateCcw,
  UserX,
} from 'lucide-react';
import { useTransport } from '../context/TransportContext';
import {
  buildAttendanceRosterCsv,
  buildScanHistoryCsv,
  calculateAttendanceSummary,
  formatINR,
  summarizeActiveAlerts,
} from '../utils/transportLogic';
import { announceSafetyAlert } from '../utils/soundEffects';
import { AlertTimeline } from './AlertTimeline';
import { RouteComparisonCard } from './RouteComparisonCard';
import { RouteSavingsChart } from './RouteSavingsChart';
import { ScanSimulatorModal } from './ScanSimulatorModal';
import { SchoolBusProgressBar } from './SchoolBusProgressBar';
import { TransitMap } from './TransitMap';

function triggerCsvDownload(filename, csvText) {
  const blob = new Blob([`\uFEFF${csvText}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const SchoolView = () => {
  const {
    routes,
    students,
    attendanceEvents,
    alerts,
    optimizations,
    simulationRunning,
    markStudentNotGoing,
    restoreStudentGoing,
    sendSafetyAlert,
    escalateAlert,
    acknowledgeAlert,
    resolveAlert,
    showToast,
  } = useTransport();

  const [tab, setTab] = useState('routing');
  const [selectedMapRouteId, setSelectedMapRouteId] = useState(routes[0]?.id ?? 'r-04');
  const [alertFilter, setAlertFilter] = useState('all');
  const [dispatchType, setDispatchType] = useState('sickness');
  const [dispatchRouteId, setDispatchRouteId] = useState(routes[0]?.id ?? 'r-04');
  const [dispatchMessage, setDispatchMessage] = useState('');
  const [quickMethod, setQuickMethod] = useState('Fingerprint');
  const [activeScan, setActiveScan] = useState(null); // { student, route }

  const attSummary = calculateAttendanceSummary(students);
  const alertSummary = summarizeActiveAlerts(alerts);

  const totalDistanceSaved = Object.values(optimizations).reduce((sum, o) => sum + o.distanceSavedKm, 0);
  const totalFuelSaved = Object.values(optimizations).reduce((sum, o) => sum + o.fuelSavedLitres, 0);
  const totalCostSaved = Object.values(optimizations).reduce((sum, o) => sum + o.fuelCostSavedInr, 0);
  const totalSkippedStops = Object.values(optimizations).reduce((sum, o) => sum + o.skippedStops.length, 0);

  const filteredAlerts =
    alertFilter === 'all' ? alerts : alerts.filter((a) => a.type === alertFilter);

  const handleDispatch = (e) => {
    e.preventDefault();
    if (!dispatchMessage.trim()) return;
    sendSafetyAlert({
      type: dispatchType,
      routeId: dispatchRouteId,
      message: dispatchMessage.trim(),
      reportedBy: 'School Control Room',
    });
    setDispatchMessage('');
  };

  const handleExportRosterCsv = () => {
    const csv = buildAttendanceRosterCsv(students, routes);
    triggerCsvDownload('trackit-attendance-roster.csv', csv);
    showToast?.(`Exported ${students.length} student attendance records to CSV.`, 'success');
  };

  const handleExportHistoryCsv = () => {
    const csv = buildScanHistoryCsv(attendanceEvents, students, routes);
    triggerCsvDownload('trackit-scan-history.csv', csv);
    showToast?.(`Exported ${attendanceEvents.length} scan & absence events to CSV.`, 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#5B7399]">DPS Pune · Core Control Room</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F2957] mt-0.5">
            Transport Safety Command
          </h1>
        </div>

        <div className="inline-flex bg-[#EBF2FC] p-1 rounded-lg border border-[#DCE7F7]" role="tablist" aria-label="School tabs">
          {[
            { id: 'routing', label: 'Route Optimization' },
            { id: 'biometrics', label: 'RFID & Biometrics' },
            { id: 'alerts', label: `Alerts (${alertSummary.totalActive})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
                tab === item.id ? 'bg-white text-[#1D4ED8] shadow-xs' : 'text-[#334E7B] hover:text-[#0F2957]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white/90 border border-[#DCE7F7] rounded-xl shadow-xs p-4">
          <div className="text-xs font-medium text-[#5B7399]">RFID / Biometrics Synced</div>
          <div className="font-display text-2xl font-bold text-[#0F2957] tabular-nums mt-1">
            {attSummary.verifiedPercent}%
          </div>
          <div className="text-[11px] text-[#5B7399] mt-0.5 tabular-nums">
            {attSummary.boarded} boarded · {attSummary.notGoing} not going
          </div>
        </div>
        <div className="bg-white/90 border border-[#DCE7F7] rounded-xl shadow-xs p-4">
          <div className="text-xs font-medium text-[#5B7399]">Distance Saved Today</div>
          <div className="font-display text-2xl font-bold text-[#1D4ED8] tabular-nums mt-1">
            {totalDistanceSaved.toFixed(1)} km
          </div>
          <div className="text-[11px] text-[#5B7399] mt-0.5 tabular-nums">
            {totalSkippedStops} absent stop{totalSkippedStops === 1 ? '' : 's'} skipped
          </div>
        </div>
        <div className="bg-white/90 border border-[#DCE7F7] rounded-xl shadow-xs p-4">
          <div className="text-xs font-medium text-[#5B7399]">Fuel & Cost Saved</div>
          <div className="font-display text-2xl font-bold text-emerald-700 tabular-nums mt-1">
            {totalFuelSaved.toFixed(2)} L
          </div>
          <div className="text-[11px] text-[#5B7399] mt-0.5 tabular-nums">
            {formatINR(totalCostSaved)} saved this trip
          </div>
        </div>
        <div className="bg-white/90 border border-[#DCE7F7] rounded-xl shadow-xs p-4">
          <div className="text-xs font-medium text-[#5B7399]">Active Safety Alerts</div>
          <div className={`font-display text-2xl font-bold tabular-nums mt-1 ${alertSummary.totalActive > 0 ? 'text-[#DC2626]' : 'text-[#0F2957]'}`}>
            {alertSummary.totalActive}
          </div>
          <div className="text-[11px] text-[#5B7399] mt-0.5 tabular-nums">
            {alertSummary.sickness} sick · {alertSummary.sos} SOS · {alertSummary.accident} accident
          </div>
        </div>
      </div>

      {tab === 'routing' && (
        <div className="space-y-6">
          <div className="bg-white/90 border border-[#DCE7F7] rounded-xl shadow-xs p-4 space-y-3">
            <div>
              <h2 className="text-base font-semibold text-[#0F2957]">All-Route Optimized Fleet Map</h2>
              <p className="text-xs text-[#5B7399]">
                Absent students automatically remove unnecessary stops; dashed lines show bypassed fuel-wasting detours.
              </p>
            </div>
            <TransitMap
              routes={routes}
              activeRouteId={selectedMapRouteId}
              showAllRoutes
              alerts={alerts}
              onSelectRoute={(id) => setSelectedMapRouteId(id)}
              heightClass="h-[400px]"
            />
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#334E7B]">Select route to inspect before vs. after savings</span>
              <div className="inline-flex bg-[#EBF2FC] p-1 rounded-lg border border-[#DCE7F7]">
                {routes.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedMapRouteId(r.id)}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                      selectedMapRouteId === r.id
                        ? 'bg-white text-[#1D4ED8] shadow-xs'
                        : 'text-[#334E7B] hover:text-[#0F2957]'
                    }`}
                  >
                    {r.code}
                  </button>
                ))}
              </div>
            </div>
            {(() => {
              const selectedRoute = routes.find((r) => r.id === selectedMapRouteId) ?? routes[0];
              const selectedOpt = optimizations[selectedRoute.id];
              return selectedRoute && selectedOpt ? (
                <RouteComparisonCard route={selectedRoute} opt={selectedOpt} />
              ) : null;
            })()}
          </div>

          <RouteSavingsChart
            routes={routes}
            optimizations={optimizations}
            selectedRouteId={selectedMapRouteId}
            onSelectRoute={setSelectedMapRouteId}
          />

          <div className="bg-white/90 border border-[#DCE7F7] rounded-xl shadow-xs overflow-hidden">
            <div className="p-4 border-b border-[#EBF2FC] flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#0F2957]">Fuel Optimization Breakdown by Route</h2>
              <Fuel className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="divide-y divide-[#EBF2FC]">
              {routes.map((route) => {
                const opt = optimizations[route.id];
                return (
                  <div key={route.id} className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                    <div className="lg:col-span-4">
                      <div className="font-semibold text-sm text-[#0F2957]">
                        {route.code} · {route.vehicleNumber}
                      </div>
                      <div className="text-xs text-[#5B7399] mt-0.5">{route.name}</div>
                      {opt.skippedStops.length > 0 && (
                        <div className="text-[11px] font-medium text-amber-800 mt-1">
                          Skipped: {opt.skippedStops.map((s) => s.name).join(', ')}
                        </div>
                      )}
                    </div>
                    <div className="lg:col-span-4">
                      <SchoolBusProgressBar
                        size="sm"
                        percent={Math.round(route.progress * 100)}
                        label={`${opt.activeStops.length} active stops`}
                        rightText={`${opt.optimizedDistanceKm.toFixed(1)} / ${opt.originalDistanceKm.toFixed(1)} km`}
                        moving={simulationRunning && route.activeStatus !== 'alert'}
                        delayed={route.activeStatus === 'alert'}
                      />
                    </div>
                    <div className="lg:col-span-4 grid grid-cols-3 gap-2 text-right text-xs tabular-nums">
                      <div>
                        <div className="text-[#5B7399]">Saved km</div>
                        <div className="font-bold text-[#1D4ED8]">{opt.distanceSavedKm.toFixed(1)} km</div>
                      </div>
                      <div>
                        <div className="text-[#5B7399]">Fuel Saved</div>
                        <div className="font-bold text-emerald-700">{opt.fuelSavedLitres.toFixed(2)} L</div>
                      </div>
                      <div>
                        <div className="text-[#5B7399]">CO₂ Avoided</div>
                        <div className="font-bold text-[#0F2957]">{opt.co2SavedKg.toFixed(2)} kg</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {tab === 'biometrics' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white/90 border border-[#DCE7F7] rounded-xl shadow-xs overflow-hidden">
            <div className="p-4 border-b border-[#EBF2FC] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Fingerprint className="w-4 h-4 text-[#1D4ED8]" />
                <h2 className="text-base font-semibold text-[#0F2957]">Student RFID & Biometrics Roster</h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Default scan method"
                  value={quickMethod}
                  onChange={(e) => setQuickMethod(e.target.value)}
                  className="border border-[#C9DCF8] rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#0F2957]"
                >
                  <option value="RFID Card">RFID Card</option>
                  <option value="Fingerprint">Fingerprint</option>
                  <option value="Face Match">Face Match</option>
                </select>
                <button
                  type="button"
                  onClick={handleExportRosterCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#C9DCF8] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Roster CSV
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F6F9FE] border-b border-[#DCE7F7] text-[#334E7B]">
                  <tr>
                    <th className="py-2.5 px-4">Student</th>
                    <th className="py-2.5 px-4">Route / Stop</th>
                    <th className="py-2.5 px-4">RFID / Biometric ID</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBF2FC]">
                  {students.map((stu) => {
                    const route = routes.find((r) => r.id === stu.routeId);
                    const stop = route?.stops.find((st) => st.id === stu.stopId);
                    const absent = stu.attendanceStatus === 'on_leave';
                    return (
                      <tr key={stu.id} className="hover:bg-[#F8FBFF]">
                        <td className="py-3 px-4 font-semibold text-[#0F2957]">{stu.name}</td>
                        <td className="py-3 px-4 text-[#334E7B]">
                          {route?.code} · {stop?.name}
                        </td>
                        <td className="py-3 px-4 font-mono text-[#5B7399] tabular-nums">
                          {stu.rfidTag} / {stu.biometricId}
                        </td>
                        <td className="py-3 px-4">
                          {stu.attendanceStatus === 'boarded' && <span className="font-semibold text-emerald-700">Boarded ({stu.lastScanMethod})</span>}
                          {stu.attendanceStatus === 'alighted' && <span className="font-semibold text-[#1D4ED8]">Alighted</span>}
                          {stu.attendanceStatus === 'on_leave' && <span className="font-semibold text-amber-700">Not Going</span>}
                          {stu.attendanceStatus === 'awaiting' && <span className="text-[#5B7399]">Awaiting Scan</span>}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {!absent ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setActiveScan({ student: stu, route })}
                                className="px-2.5 py-1 rounded bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-semibold"
                              >
                                Scan In
                              </button>
                              <button
                                type="button"
                                onClick={() => markStudentNotGoing(stu.id, 'School desk marked absent', 'School Desk')}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-amber-300 text-amber-800 hover:bg-amber-50 font-medium"
                              >
                                <UserX className="w-3 h-3" />
                                Absent
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => restoreStudentGoing(stu.id, 'School Desk')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#EFF6FF] border border-[#93C5FD] text-[#1D4ED8] font-semibold"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Restore
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-4 bg-white/90 border border-[#DCE7F7] rounded-xl shadow-xs p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#0F2957]">Live Verification Log</h2>
              <button
                type="button"
                onClick={handleExportHistoryCsv}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-[#C9DCF8] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] whitespace-nowrap"
              >
                <Download className="w-3 h-3" />
                Export Log CSV
              </button>
            </div>
            <div className="divide-y divide-[#EBF2FC]">
              {attendanceEvents.slice(0, 10).map((ev) => {
                const stu = students.find((s) => s.id === ev.studentId);
                return (
                  <div key={ev.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                    <div>
                      <div className="font-semibold text-[#0F2957]">{stu?.name ?? 'Student'}</div>
                      <div className="text-[#5B7399]">
                        {ev.type.replace('_', ' ')} · {ev.method}
                      </div>
                    </div>
                    <span className="font-mono text-[#5B7399] tabular-nums shrink-0">{ev.timestamp}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {tab === 'alerts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 bg-white/90 border border-[#DCE7F7] rounded-xl shadow-xs p-4">
            <h2 className="text-base font-semibold text-[#0F2957] mb-3">Dispatch Alert to Parents</h2>
            <form onSubmit={handleDispatch} className="space-y-3">
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'sickness', label: 'Sickness' },
                  { id: 'sos', label: 'SOS' },
                  { id: 'accident', label: 'Accident' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDispatchType(t.id)}
                    className={`py-2 rounded-lg text-xs font-semibold border ${
                      dispatchType === t.id
                        ? t.id === 'sickness'
                          ? 'bg-amber-600 text-white border-amber-700'
                          : 'bg-red-600 text-white border-red-700'
                        : 'bg-[#F6F9FE] text-[#334E7B] border-[#DCE7F7]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <select
                value={dispatchRouteId}
                onChange={(e) => setDispatchRouteId(e.target.value)}
                className="w-full border border-[#C9DCF8] rounded-lg px-3 py-2 text-xs text-[#0F2957]"
              >
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} · {r.vehicleNumber}
                  </option>
                ))}
              </select>
              <textarea
                rows={4}
                required
                value={dispatchMessage}
                onChange={(e) => setDispatchMessage(e.target.value)}
                placeholder="Write alert details sent immediately to every parent on this route..."
                className="w-full border border-[#C9DCF8] rounded-lg p-3 text-xs text-[#0F2957]"
              />
              <button
                type="submit"
                className={`w-full py-2.5 rounded-lg text-xs font-semibold text-white ${
                  dispatchType === 'sickness' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                Send {dispatchType.toUpperCase()} Alert to Parents
              </button>
            </form>
          </div>

          <div className="lg:col-span-8 bg-white/90 border border-[#DCE7F7] rounded-xl shadow-xs p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#0F2957]">Safety Alert History & Response</h2>
              <div className="flex gap-1.5">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'sickness', label: 'Sickness' },
                  { id: 'sos', label: 'SOS' },
                  { id: 'accident', label: 'Accident' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setAlertFilter(f.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${
                      alertFilter === f.id
                        ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                        : 'bg-[#F6F9FE] text-[#334E7B] border-[#DCE7F7]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredAlerts.length === 0 ? (
              <p className="text-xs text-[#5B7399] py-8 text-center">No alerts in this category.</p>
            ) : (
              <div className="space-y-4">
                {filteredAlerts.map((al) => {
                  const linkedStudent = al.studentId
                    ? students.find((s) => s.id === al.studentId) ?? null
                    : null;
                  return (
                    <AlertTimeline
                      key={al.id}
                      alert={al}
                      student={linkedStudent}
                      showActions
                      onSpeak={(alertItem) =>
                        announceSafetyAlert({
                          type: alertItem.type,
                          routeCode: alertItem.routeCode,
                          studentName: alertItem.type === 'sickness' ? linkedStudent?.name : undefined,
                          locationLabel: alertItem.locationLabel,
                          enabled: true,
                        })
                      }
                      onAcknowledge={(id) => acknowledgeAlert(id, false)}
                      onEscalate={(id) =>
                        escalateAlert(
                          id,
                          al.type === 'sickness'
                            ? 'Escalated to DPS medical room & parent pickup standby.'
                            : 'Escalated to Transport Head & local emergency desk.',
                          'School Control Room'
                        )
                      }
                      onResolve={(id) => resolveAlert(id, 'Verified safe by School Control Room.')}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {activeScan && (
        <ScanSimulatorModal
          student={activeScan.student}
          route={activeScan.route}
          action="boarded"
          initialMethod={quickMethod}
          onClose={() => setActiveScan(null)}
        />
      )}
    </div>
  );
};

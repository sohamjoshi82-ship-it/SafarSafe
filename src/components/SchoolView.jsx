import React, { useState } from 'react';
import {
  Download,
  Fingerprint,
  Fuel,
  RotateCcw,
  Search,
  UserX,
  X,
} from 'lucide-react';
import { useTransport } from '../context/TransportContext';
import {
  buildAttendanceRosterCsv,
  buildScanHistoryCsv,
  calculateAttendanceSummary,
  filterAttendanceRoster,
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
  const [rosterQuery, setRosterQuery] = useState('');
  const [rosterRouteId, setRosterRouteId] = useState('all');
  const [rosterStatus, setRosterStatus] = useState('all');

  const attSummary = calculateAttendanceSummary(students);
  const alertSummary = summarizeActiveAlerts(alerts);
  const hasRosterFilters = Boolean(rosterQuery.trim()) || rosterRouteId !== 'all' || rosterStatus !== 'all';
  const filteredRoster = filterAttendanceRoster(students, routes, {
    query: rosterQuery,
    routeId: rosterRouteId,
    status: rosterStatus,
  });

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
    const csv = buildAttendanceRosterCsv(filteredRoster, routes);
    const filename = hasRosterFilters ? 'trackit-attendance-filtered.csv' : 'trackit-attendance-roster.csv';
    triggerCsvDownload(filename, csv);
    showToast?.(
      `Exported ${filteredRoster.length}${hasRosterFilters ? ' filtered' : ''} student attendance record${filteredRoster.length === 1 ? '' : 's'} to CSV.`,
      'success'
    );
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
          <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#9A9FA3]">DPS Pune · Core Control Room</p>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-wide uppercase text-[#F5F5F2] leading-none mt-1">
            Transport Safety Command
          </h1>
        </div>

        <div className="inline-flex flex-wrap bg-[#111416] p-1 rounded-lg border border-[#2C3237]" role="tablist" aria-label="School tabs">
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
              className={`font-mono px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
                tab === item.id ? 'bg-[#FFD21F] text-[#080A0C]' : 'text-[#9A9FA3] hover:text-[#F5F5F2]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl p-4">
          <div className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#9A9FA3]">RFID / Biometrics Synced</div>
          <div className="font-display text-4xl font-extrabold text-[#F5F5F2] tabular-nums mt-1 leading-none">
            {attSummary.verifiedPercent}%
          </div>
          <div className="font-mono text-[11px] text-[#9A9FA3] mt-1 tabular-nums">
            {attSummary.boarded} boarded · {attSummary.notGoing} not going
          </div>
        </div>
        <div className="bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl p-4">
          <div className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#9A9FA3]">Distance Saved Today</div>
          <div className="font-display text-4xl font-extrabold text-[#FFD21F] tabular-nums mt-1 leading-none">
            {totalDistanceSaved.toFixed(1)} km
          </div>
          <div className="font-mono text-[11px] text-[#9A9FA3] mt-1 tabular-nums">
            {totalSkippedStops} absent stop{totalSkippedStops === 1 ? '' : 's'} skipped
          </div>
        </div>
        <div className="bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl p-4">
          <div className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#9A9FA3]">Fuel & Cost Saved</div>
          <div className="font-display text-4xl font-extrabold text-[#4ADE80] tabular-nums mt-1 leading-none">
            {totalFuelSaved.toFixed(2)} L
          </div>
          <div className="font-mono text-[11px] text-[#9A9FA3] mt-1 tabular-nums">
            {formatINR(totalCostSaved)} saved this trip
          </div>
        </div>
        <div className="bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl p-4">
          <div className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#9A9FA3]">Active Safety Alerts</div>
          <div className={`font-display text-4xl font-extrabold tabular-nums mt-1 leading-none ${alertSummary.totalActive > 0 ? 'text-[#F04444]' : 'text-[#4ADE80]'}`}>
            {alertSummary.totalActive}
          </div>
          <div className="font-mono text-[11px] text-[#9A9FA3] mt-1 tabular-nums">
            {alertSummary.sickness} sick · {alertSummary.sos} SOS · {alertSummary.accident} accident
          </div>
        </div>
      </div>

      {tab === 'routing' && (
        <div className="space-y-6">
          <div className="bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl p-4 space-y-3">
            <div>
              <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#F5F5F2]">All-Route Optimized Fleet Map</h2>
              <p className="text-xs text-[#9A9FA3]">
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
              <span className="font-mono text-xs font-medium text-[#9A9FA3]">Select route to inspect before vs. after savings</span>
              <div className="inline-flex bg-[#111416] p-1 rounded-lg border border-[#2C3237]">
                {routes.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedMapRouteId(r.id)}
                    className={`font-mono px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                      selectedMapRouteId === r.id
                        ? 'bg-[#FFD21F] text-[#080A0C]'
                        : 'text-[#9A9FA3] hover:text-[#F5F5F2]'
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

          <div className="bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl overflow-hidden">
            <div className="p-4 border-b border-[#2C3237] flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#F5F5F2]">Fuel Optimization Breakdown by Route</h2>
              <Fuel className="w-4 h-4 text-[#4ADE80]" />
            </div>
            <div className="divide-y divide-[#2C3237]">
              {routes.map((route) => {
                const opt = optimizations[route.id];
                return (
                  <div key={route.id} className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                    <div className="lg:col-span-4">
                      <div className="font-semibold text-sm text-[#F5F5F2]">
                        <span className="font-mono text-[#FFD21F]">{route.code}</span> · {route.vehicleNumber}
                      </div>
                      <div className="text-xs text-[#9A9FA3] mt-0.5">{route.name}</div>
                      {opt.skippedStops.length > 0 && (
                        <div className="font-mono text-[11px] font-medium text-[#FFD21F] mt-1">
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
                    <div className="lg:col-span-4 grid grid-cols-3 gap-2 text-right font-mono text-xs tabular-nums">
                      <div>
                        <div className="text-[#9A9FA3] text-[10px] uppercase">Saved km</div>
                        <div className="font-bold text-[#FFD21F]">{opt.distanceSavedKm.toFixed(1)} km</div>
                      </div>
                      <div>
                        <div className="text-[#9A9FA3] text-[10px] uppercase">Fuel Saved</div>
                        <div className="font-bold text-[#4ADE80]">{opt.fuelSavedLitres.toFixed(2)} L</div>
                      </div>
                      <div>
                        <div className="text-[#9A9FA3] text-[10px] uppercase">CO₂ Avoided</div>
                        <div className="font-bold text-[#F5F5F2]">{opt.co2SavedKg.toFixed(2)} kg</div>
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
          <div className="lg:col-span-8 bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl overflow-hidden">
            <div className="p-4 border-b border-[#2C3237] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Fingerprint className="w-4 h-4 text-[#FFD21F]" />
                <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#F5F5F2]">Student RFID & Biometrics Roster</h2>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono">
                <select
                  aria-label="Default scan method"
                  value={quickMethod}
                  onChange={(e) => setQuickMethod(e.target.value)}
                  className="bg-[#252A2E] border border-[#2C3237] rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#F5F5F2]"
                >
                  <option value="RFID Card">RFID Card</option>
                  <option value="Fingerprint">Fingerprint</option>
                  <option value="Face Match">Face Match</option>
                </select>
                <button
                  type="button"
                  onClick={handleExportRosterCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#FFD21F]/40 bg-[#252A2E] text-[#FFD21F] hover:border-[#FFD21F] whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  {hasRosterFilters ? `Export Filtered (${filteredRoster.length})` : 'Export Roster CSV'}
                </button>
              </div>
            </div>

            {/* Roster Search, Route & Status Filter Bar */}
            <div className="px-4 py-3 bg-[#111416]/75 border-b border-[#2C3237] space-y-2.5">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-[#9A9FA3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    aria-label="Search students by name, grade, RFID, biometric ID, or stop"
                    value={rosterQuery}
                    onChange={(e) => setRosterQuery(e.target.value)}
                    placeholder="Search student, grade, RFID tag, biometric ID, or stop..."
                    className="w-full bg-[#1B1F22] border border-[#2C3237] rounded-lg pl-8 pr-8 py-1.5 text-xs text-[#F5F5F2] placeholder:text-[#9A9FA3]/70 focus:outline-none focus:ring-1 focus:ring-[#FFD21F]"
                  />
                  {rosterQuery && (
                    <button
                      type="button"
                      onClick={() => setRosterQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9A9FA3] hover:text-[#F5F5F2]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <select
                  aria-label="Filter roster by route"
                  value={rosterRouteId}
                  onChange={(e) => setRosterRouteId(e.target.value)}
                  className="font-mono bg-[#1B1F22] border border-[#2C3237] rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#F5F5F2]"
                >
                  <option value="all">All Routes ({routes.length})</option>
                  {routes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} · {r.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5 font-mono">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'awaiting', label: 'Awaiting' },
                    { id: 'boarded', label: 'Boarded' },
                    { id: 'alighted', label: 'Alighted' },
                    { id: 'on_leave', label: 'Not Going' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setRosterStatus(item.id)}
                      aria-pressed={rosterStatus === item.id}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                        rosterStatus === item.id
                          ? 'bg-[#FFD21F] text-[#080A0C] border-[#FFD21F]'
                          : 'bg-[#1B1F22] text-[#9A9FA3] border-[#2C3237] hover:text-[#F5F5F2]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-3 font-mono text-[11px] text-[#9A9FA3] tabular-nums">
                  <span>
                    Showing <strong className="text-[#F5F5F2]">{filteredRoster.length}</strong> of {students.length}
                  </span>
                  {hasRosterFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setRosterQuery('');
                        setRosterRouteId('all');
                        setRosterStatus('all');
                      }}
                      className="text-[#FFD21F] hover:text-[#FFE05A] font-semibold"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#111416] border-b border-[#2C3237] font-mono text-[10px] uppercase tracking-wider text-[#9A9FA3]">
                  <tr>
                    <th className="py-2.5 px-4">Student</th>
                    <th className="py-2.5 px-4">Route / Stop</th>
                    <th className="py-2.5 px-4">RFID / Biometric ID</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2C3237]">
                  {filteredRoster.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 px-4 text-center text-xs text-[#9A9FA3]">
                        No students match your current search or filter criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredRoster.map((stu) => {
                      const route = routes.find((r) => r.id === stu.routeId);
                      const stop = route?.stops.find((st) => st.id === stu.stopId);
                      const absent = stu.attendanceStatus === 'on_leave';
                      return (
                        <tr key={stu.id} className="hover:bg-[#252A2E]/60">
                          <td className="py-3 px-4 font-semibold text-[#F5F5F2]">{stu.name}</td>
                          <td className="py-3 px-4 text-[#9A9FA3]">
                            <span className="font-mono text-[#FFD21F]">{route?.code}</span> · {stop?.name}
                          </td>
                          <td className="py-3 px-4 font-mono text-[#9A9FA3] tabular-nums">
                            {stu.rfidTag} / {stu.biometricId}
                          </td>
                          <td className="py-3 px-4 font-mono">
                            {stu.attendanceStatus === 'boarded' && <span className="font-semibold text-[#4ADE80]">Boarded ({stu.lastScanMethod})</span>}
                            {stu.attendanceStatus === 'alighted' && <span className="font-semibold text-[#F5F5F2]">Alighted</span>}
                            {stu.attendanceStatus === 'on_leave' && <span className="font-semibold text-[#FFD21F]">Not Going</span>}
                            {stu.attendanceStatus === 'awaiting' && <span className="text-[#9A9FA3]">Awaiting Scan</span>}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap font-mono">
                            {!absent ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setActiveScan({ student: stu, route })}
                                  className="px-2.5 py-1 rounded bg-[#FFD21F] hover:bg-[#E6BC10] text-[#080A0C] font-bold"
                                >
                                  Scan In
                                </button>
                                <button
                                  type="button"
                                  onClick={() => markStudentNotGoing(stu.id, 'School desk marked absent', 'School Desk')}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#FFD21F]/40 text-[#FFD21F] hover:bg-[#252A2E] font-medium"
                                >
                                  <UserX className="w-3 h-3" />
                                  Absent
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => restoreStudentGoing(stu.id, 'School Desk')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#10241A] border border-[#4ADE80]/40 text-[#4ADE80] font-semibold"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Restore
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-4 bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#F5F5F2]">Live Verification Log</h2>
              <button
                type="button"
                onClick={handleExportHistoryCsv}
                className="font-mono inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-[#FFD21F]/40 bg-[#252A2E] text-[#FFD21F] hover:border-[#FFD21F] whitespace-nowrap"
              >
                <Download className="w-3 h-3" />
                Export Log CSV
              </button>
            </div>
            <div className="divide-y divide-[#2C3237]">
              {attendanceEvents.slice(0, 10).map((ev) => {
                const stu = students.find((s) => s.id === ev.studentId);
                return (
                  <div key={ev.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                    <div>
                      <div className="font-semibold text-[#F5F5F2]">{stu?.name ?? 'Student'}</div>
                      <div className="font-mono text-[11px] text-[#9A9FA3]">
                        {ev.type.replace('_', ' ')} · {ev.method}
                      </div>
                    </div>
                    <span className="font-mono text-[#9A9FA3] tabular-nums shrink-0">{ev.timestamp}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {tab === 'alerts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl p-4">
            <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#F5F5F2] mb-3">Dispatch Alert to Parents</h2>
            <form onSubmit={handleDispatch} className="space-y-3">
              <div className="grid grid-cols-3 gap-1.5 font-mono">
                {[
                  { id: 'sickness', label: 'Sickness' },
                  { id: 'sos', label: 'SOS' },
                  { id: 'accident', label: 'Accident' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDispatchType(t.id)}
                    className={`py-2 rounded-lg text-xs font-bold border ${
                      dispatchType === t.id
                        ? t.id === 'sickness'
                          ? 'bg-[#FFD21F] text-[#080A0C] border-[#FFD21F]'
                          : 'bg-[#F04444] text-white border-[#F04444]'
                        : 'bg-[#252A2E] text-[#9A9FA3] border-[#2C3237]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <select
                value={dispatchRouteId}
                onChange={(e) => setDispatchRouteId(e.target.value)}
                className="w-full font-mono bg-[#111416] border border-[#2C3237] rounded-lg px-3 py-2 text-xs text-[#F5F5F2]"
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
                className="w-full bg-[#111416] border border-[#2C3237] rounded-lg p-3 text-xs text-[#F5F5F2] placeholder:text-[#9A9FA3]/70"
              />
              <button
                type="submit"
                className={`font-mono w-full py-2.5 rounded-lg text-xs font-bold uppercase tracking-wide ${
                  dispatchType === 'sickness' ? 'bg-[#FFD21F] hover:bg-[#E6BC10] text-[#080A0C]' : 'bg-[#F04444] hover:bg-[#DC2626] text-white'
                }`}
              >
                Send {dispatchType.toUpperCase()} Alert to Parents
              </button>
            </form>
          </div>

          <div className="lg:col-span-8 bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#F5F5F2]">Safety Alert History & Response</h2>
              <div className="flex gap-1.5 font-mono">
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
                        ? 'bg-[#FFD21F] text-[#080A0C] border-[#FFD21F]'
                        : 'bg-[#252A2E] text-[#9A9FA3] border-[#2C3237]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredAlerts.length === 0 ? (
              <p className="text-xs text-[#9A9FA3] py-8 text-center">No alerts in this category.</p>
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

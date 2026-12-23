import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  INITIAL_ALERTS,
  INITIAL_ATTENDANCE_EVENTS,
  INITIAL_DRIVERS,
  INITIAL_ROUTES,
  INITIAL_STUDENTS,
} from '../data/seedData';
import type {
  AlertType,
  AttendanceEvent,
  BusRoute,
  DriverProfile,
  RouteOptimizationResult,
  SafetyAlert,
  ScanMethod,
  StakeholderRole,
  StudentRecord,
} from '../types/transport';
import { interpolateLatLng, optimizeRouteForAttendance } from '../utils/transportLogic';

const STORAGE_KEY = 'safarsafe_core_v2';

interface PersistedState {
  routes: BusRoute[];
  students: StudentRecord[];
  drivers: DriverProfile[];
  attendanceEvents: AttendanceEvent[];
  alerts: SafetyAlert[];
}

function getCurrentTimeLabel(): string {
  return new Date()
    .toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })
    .toUpperCase();
}

function getDefaults(): PersistedState {
  return {
    routes: INITIAL_ROUTES,
    students: INITIAL_STUDENTS,
    drivers: INITIAL_DRIVERS,
    attendanceEvents: INITIAL_ATTENDANCE_EVENTS,
    alerts: INITIAL_ALERTS,
  };
}

function loadInitialState(): PersistedState {
  const defaults = getDefaults();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      routes: Array.isArray(parsed.routes) && parsed.routes.length > 0 ? parsed.routes : defaults.routes,
      students: Array.isArray(parsed.students) && parsed.students.length > 0 ? parsed.students : defaults.students,
      drivers: Array.isArray(parsed.drivers) && parsed.drivers.length > 0 ? parsed.drivers : defaults.drivers,
      attendanceEvents: Array.isArray(parsed.attendanceEvents) ? parsed.attendanceEvents : defaults.attendanceEvents,
      alerts: Array.isArray(parsed.alerts) ? parsed.alerts : defaults.alerts,
    };
  } catch {
    return defaults;
  }
}

interface TriggerAlertPayload {
  type: AlertType;
  routeId: string;
  studentId?: string;
  message: string;
  reportedBy: string;
  locationLabel?: string;
}

interface TransportContextValue extends PersistedState {
  role: StakeholderRole;
  setRole: (role: StakeholderRole) => void;
  simulationRunning: boolean;
  setSimulationRunning: (running: boolean) => void;
  selectedChildId: string;
  setSelectedChildId: (id: string) => void;
  selectedDriverRouteId: string;
  setSelectedDriverRouteId: (id: string) => void;
  optimizations: Record<string, RouteOptimizationResult>;
  toastMessage: { text: string; tone: 'info' | 'success' | 'warning' | 'critical' } | null;
  clearToast: () => void;
  recordStudentScan: (studentId: string, action: 'boarded' | 'alighted', method: ScanMethod) => void;
  markStudentNotGoing: (studentId: string, reason: string, source?: 'Parent App' | 'School Desk') => void;
  restoreStudentGoing: (studentId: string, source?: 'Parent App' | 'School Desk') => void;
  sendSafetyAlert: (payload: TriggerAlertPayload) => void;
  acknowledgeAlert: (alertId: string, byParent?: boolean) => void;
  resolveAlert: (alertId: string, resolutionNote: string) => void;
  resetDemoData: () => void;
}

const TransportContext = createContext<TransportContextValue | null>(null);

export const TransportProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  const [role, setRole] = useState<StakeholderRole>('parents');
  const [simulationRunning, setSimulationRunning] = useState(true);
  const [selectedChildId, setSelectedChildId] = useState('stu-aarav');
  const [selectedDriverRouteId, setSelectedDriverRouteId] = useState('r-04');
  const [toastMessage, setToastMessage] = useState<{
    text: string;
    tone: 'info' | 'success' | 'warning' | 'critical';
  } | null>(null);

  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (text: string, tone: 'info' | 'success' | 'warning' | 'critical' = 'info') => {
      setToastMessage({ text, tone });
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToastMessage(null);
      }, 4200);
    },
    []
  );

  const clearToast = useCallback(() => setToastMessage(null), []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  // Real-time fuel-optimal route calculation derived strictly from student attendance
  const optimizations = useMemo<Record<string, RouteOptimizationResult>>(() => {
    const map: Record<string, RouteOptimizationResult> = {};
    for (const route of state.routes) {
      map[route.id] = optimizeRouteForAttendance(route, state.students);
    }
    return map;
  }, [state.routes, state.students]);

  // Live bus simulation tick
  useEffect(() => {
    if (!simulationRunning) return;
    const timer = window.setInterval(() => {
      setState((prev) => ({
        ...prev,
        routes: prev.routes.map((route) => {
          const step = route.activeStatus === 'alert' ? 0 : 0.014;
          let nextProgress = route.progress + step;
          if (nextProgress >= 0.99) nextProgress = 0.02;
          return { ...route, progress: nextProgress };
        }),
      }));
    }, 2200);
    return () => window.clearInterval(timer);
  }, [simulationRunning]);

  const recordStudentScan = useCallback(
    (studentId: string, action: 'boarded' | 'alighted', method: ScanMethod) => {
      const ts = getCurrentTimeLabel();
      setState((prev) => {
        const student = prev.students.find((s) => s.id === studentId);
        if (!student) return prev;
        const route = prev.routes.find((r) => r.id === student.routeId);
        const stopName = route?.stops.find((st) => st.id === student.stopId)?.name ?? 'Campus Gate';
        const tagRef = method === 'RFID Card' ? student.rfidTag : student.biometricId;

        return {
          ...prev,
          students: prev.students.map((s) =>
            s.id === studentId
              ? {
                  ...s,
                  attendanceStatus: action,
                  leaveReason: null,
                  lastScanTime: ts,
                  lastScanMethod: method,
                }
              : s
          ),
          attendanceEvents: [
            {
              id: `ae-${Date.now()}`,
              studentId,
              routeId: student.routeId,
              type: action,
              method,
              stopName,
              timestamp: ts,
              verified: true,
              tagRef,
            },
            ...prev.attendanceEvents,
          ].slice(0, 50),
        };
      });
      showToast(`Verified ${action} via ${method}. Synced to parents & schools.`, 'success');
    },
    [showToast]
  );

  const markStudentNotGoing = useCallback(
    (studentId: string, reason: string, source: 'Parent App' | 'School Desk' = 'Parent App') => {
      const ts = getCurrentTimeLabel();
      let toastText = 'Student marked not going. Route updated.';

      setState((prev) => {
        const student = prev.students.find((s) => s.id === studentId);
        if (!student) return prev;
        const route = prev.routes.find((r) => r.id === student.routeId);
        if (!route) return prev;

        const nextStudents = prev.students.map((s) =>
          s.id === studentId
            ? { ...s, attendanceStatus: 'on_leave' as const, leaveReason: reason || 'Not travelling today' }
            : s
        );

        const nextOpt = optimizeRouteForAttendance(route, nextStudents);
        const stop = route.stops.find((st) => st.id === student.stopId);
        const stopSkipped = nextOpt.skippedStops.some((st) => st.id === student.stopId);

        toastText = stopSkipped
          ? `Route ${route.code} auto-optimized! Skipped ${stop?.name ?? 'stop'} — saving ${nextOpt.distanceSavedKm.toFixed(1)} km & ${nextOpt.fuelSavedLitres.toFixed(2)} L fuel.`
          : `${student.name} marked absent. Other students still need ${stop?.name ?? 'this stop'}.`;

        return {
          ...prev,
          students: nextStudents,
          attendanceEvents: [
            {
              id: `ae-${Date.now()}`,
              studentId,
              routeId: route.id,
              type: 'not_going',
              method: source,
              stopName: stop?.name ?? 'Assigned stop',
              timestamp: ts,
              verified: true,
              tagRef: stopSkipped ? 'Stop skipped · Re-routed' : 'Absence logged',
            } as AttendanceEvent,
            ...prev.attendanceEvents,
          ].slice(0, 50),
        };
      });

      showToast(toastText, 'info');
    },
    [showToast]
  );

  const restoreStudentGoing = useCallback(
    (studentId: string, source: 'Parent App' | 'School Desk' = 'Parent App') => {
      const ts = getCurrentTimeLabel();
      let toastText = 'Student restored to pickup route.';

      setState((prev) => {
        const student = prev.students.find((s) => s.id === studentId);
        if (!student) return prev;
        const route = prev.routes.find((r) => r.id === student.routeId);
        if (!route) return prev;
        const stop = route.stops.find((st) => st.id === student.stopId);

        toastText = `${student.name} restored. ${stop?.name ?? 'Stop'} added back to ${route.code}.`;

        return {
          ...prev,
          students: prev.students.map((s) =>
            s.id === studentId ? { ...s, attendanceStatus: 'awaiting', leaveReason: null } : s
          ),
          attendanceEvents: [
            {
              id: `ae-${Date.now()}`,
              studentId,
              routeId: route.id,
              type: 'restored',
              method: source,
              stopName: stop?.name ?? 'Assigned stop',
              timestamp: ts,
              verified: true,
              tagRef: 'Stop active again',
            } as AttendanceEvent,
            ...prev.attendanceEvents,
          ].slice(0, 50),
        };
      });

      showToast(toastText, 'success');
    },
    [showToast]
  );

  const sendSafetyAlert = useCallback(
    (payload: TriggerAlertPayload) => {
      const ts = getCurrentTimeLabel();
      setState((prev) => {
        const route = prev.routes.find((r) => r.id === payload.routeId);
        if (!route) return prev;
        const opt = optimizeRouteForAttendance(route, prev.students);
        const geo = interpolateLatLng(opt.activeStops.length >= 2 ? opt.activeStops : route.stops, route.progress);
        const student = payload.studentId ? prev.students.find((s) => s.id === payload.studentId) : undefined;

        const titleByType: Record<AlertType, string> = {
          sickness: student
            ? `Sickness Alert · ${student.name} (${route.code})`
            : `Student Sickness Alert · ${route.code}`,
          sos: `SOS Emergency · ${route.code}`,
          accident: `Accident Alert · ${route.code}`,
        };

        const alert: SafetyAlert = {
          id: `al-${Date.now()}`,
          type: payload.type,
          routeId: route.id,
          routeCode: route.code,
          vehicleNumber: route.vehicleNumber,
          studentId: student?.id,
          studentName: student?.name,
          title: titleByType[payload.type],
          message: payload.message,
          locationLabel: payload.locationLabel || `${geo.lat.toFixed(4)}°N, ${geo.lng.toFixed(4)}°E`,
          lat: geo.lat,
          lng: geo.lng,
          severity: payload.type === 'sickness' ? 'warning' : 'critical',
          reportedBy: payload.reportedBy,
          timestamp: ts,
          status: 'active',
          acknowledgedByParent: false,
        };

        return {
          ...prev,
          routes:
            payload.type === 'accident'
              ? prev.routes.map((r) => (r.id === route.id ? { ...r, activeStatus: 'alert' } : r))
              : prev.routes,
          alerts: [alert, ...prev.alerts].slice(0, 40),
        };
      });

      const tone = payload.type === 'sickness' ? 'warning' : 'critical';
      const label =
        payload.type === 'sickness'
          ? 'Sickness alert sent to parents & school.'
          : payload.type === 'accident'
            ? 'Accident alert broadcast to all parents on route.'
            : 'SOS emergency dispatched to parents & control room.';
      showToast(label, tone);
    },
    [showToast]
  );

  const acknowledgeAlert = useCallback(
    (alertId: string, byParent = false) => {
      setState((prev) => ({
        ...prev,
        alerts: prev.alerts.map((a) =>
          a.id === alertId
            ? {
                ...a,
                status: a.status === 'active' ? 'acknowledged' : a.status,
                acknowledgedByParent: byParent ? true : a.acknowledgedByParent,
              }
            : a
        ),
      }));
      showToast(byParent ? 'Alert acknowledged by parent.' : 'Alert marked acknowledged.', 'info');
    },
    [showToast]
  );

  const resolveAlert = useCallback(
    (alertId: string, resolutionNote: string) => {
      setState((prev) => {
        const target = prev.alerts.find((a) => a.id === alertId);
        const updatedAlerts = prev.alerts.map((a) =>
          a.id === alertId ? { ...a, status: 'resolved' as const, resolutionNote } : a
        );
        const stillHasAccident = target
          ? updatedAlerts.some((a) => a.routeId === target.routeId && a.type === 'accident' && a.status !== 'resolved')
          : false;

        return {
          ...prev,
          alerts: updatedAlerts,
          routes: target && !stillHasAccident
            ? prev.routes.map((r) => (r.id === target.routeId ? { ...r, activeStatus: 'en_route' } : r))
            : prev.routes,
        };
      });
      showToast('Alert resolved. Bus status restored to en route.', 'success');
    },
    [showToast]
  );

  const resetDemoData = useCallback(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    setState(getDefaults());
    showToast('Demo reset to morning dispatch baseline.', 'info');
  }, [showToast]);

  const value = useMemo<TransportContextValue>(
    () => ({
      ...state,
      role,
      setRole,
      simulationRunning,
      setSimulationRunning,
      selectedChildId,
      setSelectedChildId,
      selectedDriverRouteId,
      setSelectedDriverRouteId,
      optimizations,
      toastMessage,
      clearToast,
      recordStudentScan,
      markStudentNotGoing,
      restoreStudentGoing,
      sendSafetyAlert,
      acknowledgeAlert,
      resolveAlert,
      resetDemoData,
    }),
    [
      state,
      role,
      simulationRunning,
      selectedChildId,
      selectedDriverRouteId,
      optimizations,
      toastMessage,
      clearToast,
      recordStudentScan,
      markStudentNotGoing,
      restoreStudentGoing,
      sendSafetyAlert,
      acknowledgeAlert,
      resolveAlert,
      resetDemoData,
    ]
  );

  return <TransportContext.Provider value={value}>{children}</TransportContext.Provider>;
};

export function useTransport(): TransportContextValue {
  const ctx = useContext(TransportContext);
  if (!ctx) throw new Error('useTransport must be used within TransportProvider');
  return ctx;
}

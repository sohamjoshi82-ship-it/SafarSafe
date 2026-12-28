import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  INITIAL_ALERTS,
  INITIAL_ATTENDANCE_EVENTS,
  INITIAL_DRIVERS,
  INITIAL_ROUTES,
  INITIAL_STUDENTS,
} from '../data/seedData';
import { interpolateLatLng, optimizeRouteForAttendance } from '../utils/transportLogic';

const STORAGE_KEY = 'safarsafe_core_v2';

function getCurrentTimeLabel() {
  return new Date()
    .toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })
    .toUpperCase();
}

function getDefaults() {
  return {
    routes: INITIAL_ROUTES,
    students: INITIAL_STUDENTS,
    drivers: INITIAL_DRIVERS,
    attendanceEvents: INITIAL_ATTENDANCE_EVENTS,
    alerts: INITIAL_ALERTS,
  };
}

function loadInitialState() {
  const defaults = getDefaults();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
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

const TransportContext = createContext(null);

export const TransportProvider = ({ children }) => {
  const [state, setState] = useState(() => loadInitialState());
  const [role, setRole] = useState('parents');
  const [simulationRunning, setSimulationRunning] = useState(true);
  const [selectedChildId, setSelectedChildId] = useState('stu-aarav');
  const [selectedDriverRouteId, setSelectedDriverRouteId] = useState('r-04');
  const [toastMessage, setToastMessage] = useState(null);

  const toastTimerRef = useRef(null);

  const showToast = useCallback((text, tone = 'info') => {
    setToastMessage({ text, tone });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 4200);
  }, []);

  const clearToast = useCallback(() => setToastMessage(null), []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  const optimizations = useMemo(() => {
    const map = {};
    for (const route of state.routes) {
      map[route.id] = optimizeRouteForAttendance(route, state.students);
    }
    return map;
  }, [state.routes, state.students]);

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
    (studentId, action, method) => {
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
    (studentId, reason, source = 'Parent App') => {
      const ts = getCurrentTimeLabel();
      let toastText = 'Student marked not going. Route updated.';

      setState((prev) => {
        const student = prev.students.find((s) => s.id === studentId);
        if (!student) return prev;
        const route = prev.routes.find((r) => r.id === student.routeId);
        if (!route) return prev;

        const nextStudents = prev.students.map((s) =>
          s.id === studentId
            ? { ...s, attendanceStatus: 'on_leave', leaveReason: reason || 'Not travelling today' }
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
            },
            ...prev.attendanceEvents,
          ].slice(0, 50),
        };
      });

      showToast(toastText, 'info');
    },
    [showToast]
  );

  const restoreStudentGoing = useCallback(
    (studentId, source = 'Parent App') => {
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
            },
            ...prev.attendanceEvents,
          ].slice(0, 50),
        };
      });

      showToast(toastText, 'success');
    },
    [showToast]
  );

  const sendSafetyAlert = useCallback(
    (payload) => {
      const ts = getCurrentTimeLabel();
      setState((prev) => {
        const route = prev.routes.find((r) => r.id === payload.routeId);
        if (!route) return prev;
        const opt = optimizeRouteForAttendance(route, prev.students);
        const geo = interpolateLatLng(opt.activeStops.length >= 2 ? opt.activeStops : route.stops, route.progress);
        const student = payload.studentId ? prev.students.find((s) => s.id === payload.studentId) : undefined;

        const titleByType = {
          sickness: student
            ? `Sickness Alert · ${student.name} (${route.code})`
            : `Student Sickness Alert · ${route.code}`,
          sos: `SOS Emergency · ${route.code}`,
          accident: `Accident Alert · ${route.code}`,
        };

        const alert = {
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
    (alertId, byParent = false) => {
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
    (alertId, resolutionNote) => {
      setState((prev) => {
        const target = prev.alerts.find((a) => a.id === alertId);
        const updatedAlerts = prev.alerts.map((a) =>
          a.id === alertId ? { ...a, status: 'resolved', resolutionNote } : a
        );
        const stillHasAccident = target
          ? updatedAlerts.some((a) => a.routeId === target.routeId && a.type === 'accident' && a.status !== 'resolved')
          : false;

        return {
          ...prev,
          alerts: updatedAlerts,
          routes:
            target && !stillHasAccident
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

  const value = useMemo(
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

export function useTransport() {
  const ctx = useContext(TransportContext);
  if (!ctx) throw new Error('useTransport must be used within TransportProvider');
  return ctx;
}

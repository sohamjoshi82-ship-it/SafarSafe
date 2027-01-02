import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  INITIAL_ALERTS,
  INITIAL_ATTENDANCE_EVENTS,
  INITIAL_DRIVERS,
  INITIAL_ROUTES,
  INITIAL_STUDENTS,
} from '../data/seedData';
import {
  appendAlertTimelineStep,
  createInitialAlertTimeline,
  interpolateLatLng,
  optimizeRouteForAttendance,
} from '../utils/transportLogic';
import {
  announceSafetyAlert,
  announceStudentScan,
  buildScanAnnouncementText,
  playAlertSound,
  playResolvedSound,
  playScanSuccessSound,
} from '../utils/soundEffects';

const STORAGE_KEY = 'trackit_core_v1';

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
    soundEnabled: true,
    bg3dEnabled: true,
  };
}

function enrichStudentMedicalDefaults(students) {
  const defaultById = Object.fromEntries(INITIAL_STUDENTS.map((s) => [s.id, s]));
  return students.map((stu) => {
    const seed = defaultById[stu.id];
    return {
      ...stu,
      bloodGroup: stu.bloodGroup || seed?.bloodGroup || 'Not recorded',
      medicalNotes: stu.medicalNotes || seed?.medicalNotes || 'No known allergies or medical flags.',
    };
  });
}

function enrichAlertTimelineDefaults(alerts) {
  const defaultById = Object.fromEntries(INITIAL_ALERTS.map((a) => [a.id, a]));
  return alerts.map((al) => {
    if (Array.isArray(al.escalationTimeline) && al.escalationTimeline.length > 0) {
      return {
        ...al,
        escalationLevel: al.escalationLevel ?? (al.status === 'resolved' ? 3 : al.status === 'acknowledged' ? 2 : 1),
        escalationTimeline: al.escalationTimeline.map((step) => ({
          ...step,
          actor: step.actor === 'SafarSafe Dispatch' ? 'TrackIT Dispatch' : step.actor,
        })),
      };
    }
    const seed = defaultById[al.id];
    if (seed?.escalationTimeline) {
      return {
        ...al,
        escalationLevel: seed.escalationLevel ?? 2,
        escalationTimeline: seed.escalationTimeline,
      };
    }
    return {
      ...al,
      escalationLevel: al.status === 'resolved' ? 3 : al.status === 'acknowledged' ? 2 : 1,
      escalationTimeline: createInitialAlertTimeline({
        type: al.type,
        reportedBy: al.reportedBy,
        locationLabel: al.locationLabel,
        timestamp: al.timestamp,
      }),
    };
  });
}

function loadInitialState() {
  const defaults = getDefaults();
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ||
      window.localStorage.getItem('safarsafe_core_v3') ||
      window.localStorage.getItem('safarsafe_core_v2');
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      routes: Array.isArray(parsed.routes) && parsed.routes.length > 0 ? parsed.routes : defaults.routes,
      students:
        Array.isArray(parsed.students) && parsed.students.length > 0
          ? enrichStudentMedicalDefaults(parsed.students)
          : defaults.students,
      drivers: Array.isArray(parsed.drivers) && parsed.drivers.length > 0 ? parsed.drivers : defaults.drivers,
      attendanceEvents: Array.isArray(parsed.attendanceEvents) ? parsed.attendanceEvents : defaults.attendanceEvents,
      alerts: Array.isArray(parsed.alerts) ? enrichAlertTimelineDefaults(parsed.alerts) : defaults.alerts,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      bg3dEnabled: typeof parsed.bg3dEnabled === 'boolean' ? parsed.bg3dEnabled : true,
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
  const [measuredRoadDistances, setMeasuredRoadDistances] = useState({});
  const [silencedSirenIds, setSilencedSirenIds] = useState([]);
  const [activeScenarioId, setActiveScenarioId] = useState('morning_rush');
  const [toastMessage, setToastMessage] = useState(null);

  const toastTimerRef = useRef(null);
  const soundEnabledRef = useRef(state.soundEnabled);
  soundEnabledRef.current = state.soundEnabled;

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

  const toggleSound = useCallback(() => {
    setState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  }, []);

  const toggleBg3d = useCallback(() => {
    setState((prev) => ({ ...prev, bg3dEnabled: !prev.bg3dEnabled }));
  }, []);

  const silenceAccidentSiren = useCallback((alertId) => {
    if (!alertId) return;
    setSilencedSirenIds((prev) => (prev.includes(alertId) ? prev : [...prev, alertId]));
  }, []);

  const resumeAccidentSiren = useCallback((alertId) => {
    if (!alertId) return;
    setSilencedSirenIds((prev) => prev.filter((id) => id !== alertId));
    setState((prev) => (prev.soundEnabled ? prev : { ...prev, soundEnabled: true }));
  }, []);

  const reportMeasuredRoadDistances = useCallback((updates) => {
    if (!updates || typeof updates !== 'object') return;
    setMeasuredRoadDistances((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const [key, km] of Object.entries(updates)) {
        if (typeof km === 'number' && km > 0 && next[key] !== km) {
          next[key] = km;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, []);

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
      map[route.id] = optimizeRouteForAttendance(route, state.students, measuredRoadDistances);
    }
    return map;
  }, [state.routes, state.students, measuredRoadDistances]);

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
    (studentId, action, method, options = {}) => {
      const ts = getCurrentTimeLabel();
      let matchedStudentName = 'Student';
      setState((prev) => {
        const student = prev.students.find((s) => s.id === studentId);
        if (!student) return prev;
        matchedStudentName = student.name;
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
      if (!options.silentSound) {
        playScanSuccessSound(soundEnabledRef.current);
        announceStudentScan({
          studentName: matchedStudentName,
          action,
          enabled: soundEnabledRef.current,
        });
      }
      const phrase = buildScanAnnouncementText(matchedStudentName, action).replace(/\.$/, '');
      showToast(`${phrase} (${method}) — synced to parents & schools.`, 'success');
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

        const nextOpt = optimizeRouteForAttendance(route, nextStudents, measuredRoadDistances);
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
    [measuredRoadDistances, showToast]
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
      let speechPayload = null;
      setState((prev) => {
        const route = prev.routes.find((r) => r.id === payload.routeId);
        if (!route) return prev;
        const opt = optimizeRouteForAttendance(route, prev.students, measuredRoadDistances);
        const geo = interpolateLatLng(opt.activeStops.length >= 2 ? opt.activeStops : route.stops, route.progress);
        const student = payload.studentId ? prev.students.find((s) => s.id === payload.studentId) : undefined;
        const locationLabel = payload.locationLabel || `${geo.lat.toFixed(4)}°N, ${geo.lng.toFixed(4)}°E`;

        speechPayload = {
          type: payload.type,
          routeCode: route.code,
          studentName: payload.type === 'sickness' ? student?.name : undefined,
          locationLabel,
        };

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
          locationLabel,
          lat: geo.lat,
          lng: geo.lng,
          severity: payload.type === 'sickness' ? 'warning' : 'critical',
          reportedBy: payload.reportedBy,
          timestamp: ts,
          status: 'active',
          escalationLevel: 1,
          acknowledgedByParent: false,
          escalationTimeline: createInitialAlertTimeline({
            type: payload.type,
            reportedBy: payload.reportedBy,
            locationLabel,
            timestamp: ts,
          }),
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

      playAlertSound(payload.type, soundEnabledRef.current);

      if (soundEnabledRef.current) {
        const spokenMeta = speechPayload || {
          type: payload.type,
          routeCode: payload.routeId?.toUpperCase(),
          locationLabel: payload.locationLabel,
        };
        window.setTimeout(() => {
          if (!soundEnabledRef.current) return;
          announceSafetyAlert({
            ...spokenMeta,
            enabled: true,
          });
        }, 450);
      }

      const tone = payload.type === 'sickness' ? 'warning' : 'critical';
      const label =
        payload.type === 'sickness'
          ? 'Sickness alert sent to parents & school nurse.'
          : payload.type === 'accident'
            ? 'Accident alert broadcast to all parents on route.'
            : 'SOS emergency dispatched to parents & control room.';
      showToast(label, tone);
    },
    [measuredRoadDistances, showToast]
  );

  const escalateAlert = useCallback(
    (alertId, note, actor = 'School Control Room') => {
      const ts = getCurrentTimeLabel();
      let alertType = 'sos';
      setState((prev) => ({
        ...prev,
        alerts: prev.alerts.map((a) => {
          if (a.id !== alertId) return a;
          alertType = a.type;
          const nextLevel = Math.min(4, (a.escalationLevel ?? 1) + 1);
          const stageLabel =
            a.type === 'sickness'
              ? nextLevel >= 3
                ? 'Clinic & Parent Pickup Escalated'
                : 'School Nurse & Coordinator Escalated'
              : nextLevel >= 3
                ? 'Emergency Services & Principal Escalated'
                : 'Transport Head Escalated';
          return {
            ...a,
            severity: 'critical',
            escalationLevel: nextLevel,
            status: a.status === 'resolved' ? 'acknowledged' : a.status,
            escalationTimeline: appendAlertTimelineStep(a.escalationTimeline, {
              stage: 'escalated',
              label: stageLabel,
              detail: note || `Escalated to level ${nextLevel} response with live GPS pin shared.`,
              timestamp: ts,
              actor,
            }),
          };
        }),
      }));
      playAlertSound(alertType, soundEnabledRef.current);
      showToast('Alert escalated with updated timeline & notification chime.', 'warning');
    },
    [showToast]
  );

  const acknowledgeAlert = useCallback(
    (alertId, byParent = false) => {
      const ts = getCurrentTimeLabel();
      setState((prev) => ({
        ...prev,
        alerts: prev.alerts.map((a) =>
          a.id === alertId
            ? {
                ...a,
                status: a.status === 'active' ? 'acknowledged' : a.status,
                escalationLevel: Math.max(2, a.escalationLevel ?? 1),
                acknowledgedByParent: byParent ? true : a.acknowledgedByParent,
                escalationTimeline: appendAlertTimelineStep(a.escalationTimeline, {
                  stage: 'acknowledged',
                  label: byParent ? 'Acknowledged by Parent' : 'Acknowledged by School Desk',
                  detail: byParent
                    ? 'Parent confirmed receipt of the alert and live bus coordinates.'
                    : 'Control room operator confirmed monitoring the vehicle.',
                  timestamp: ts,
                  actor: byParent ? 'Parent App' : 'School Control Room',
                }),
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
      const ts = getCurrentTimeLabel();
      setState((prev) => {
        const target = prev.alerts.find((a) => a.id === alertId);
        const updatedAlerts = prev.alerts.map((a) =>
          a.id === alertId
            ? {
                ...a,
                status: 'resolved',
                resolutionNote,
                escalationTimeline: appendAlertTimelineStep(a.escalationTimeline, {
                  stage: 'resolved',
                  label: 'Resolved & All Safe',
                  detail: resolutionNote || 'Verified safe by School Control Room.',
                  timestamp: ts,
                  actor: 'School Control Room',
                }),
              }
            : a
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
      playResolvedSound(soundEnabledRef.current);
      showToast('Alert resolved. Bus status restored to en route.', 'success');
    },
    [showToast]
  );

  const resetDemoData = useCallback(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem('safarsafe_core_v3');
    window.localStorage.removeItem('safarsafe_core_v2');
    setSilencedSirenIds([]);
    setActiveScenarioId('morning_rush');
    setState(getDefaults());
    showToast('Demo reset to morning dispatch baseline.', 'info');
  }, [showToast]);

  const applyPitchScenario = useCallback(
    (scenarioId) => {
      const ts = getCurrentTimeLabel();
      setSilencedSirenIds([]);
      setActiveScenarioId(scenarioId);

      if (scenarioId === 'morning_rush') {
        setState((prev) => ({
          ...getDefaults(),
          soundEnabled: prev.soundEnabled,
          bg3dEnabled: prev.bg3dEnabled,
          routes: INITIAL_ROUTES.map((r) => ({ ...r })),
        }));
        setSimulationRunning(true);
        showToast('Scenario loaded: Morning Pickup rush active across all 3 routes.', 'success');
        return;
      }

      if (scenarioId === 'fuel_saver') {
        setState((prev) => ({
          ...prev,
          soundEnabled: prev.soundEnabled,
          bg3dEnabled: prev.bg3dEnabled,
          routes: INITIAL_ROUTES.map((r) => ({ ...r, activeStatus: 'en_route' })),
          students: INITIAL_STUDENTS.map((s) => {
            if (s.id === 'stu-diya' || s.id === 'stu-vihaan' || s.id === 'stu-saanvi' || s.id === 'stu-arjun') {
              return {
                ...s,
                attendanceStatus: 'on_leave',
                leaveReason: s.leaveReason || 'Parent app absence — route optimized',
              };
            }
            return { ...s };
          }),
          alerts: [
            INITIAL_ALERTS[0],
          ],
        }));
        setRole('schools');
        setSimulationRunning(true);
        showToast('Scenario loaded: 4 absent students skipped — max fuel & CO₂ savings live.', 'success');
        return;
      }

      if (scenarioId === 'approaching_stop') {
        setState((prev) => ({
          ...prev,
          soundEnabled: prev.soundEnabled,
          bg3dEnabled: prev.bg3dEnabled,
          routes: INITIAL_ROUTES.map((r) =>
            r.id === 'r-04'
              ? { ...r, progress: 0.24, speedKmh: 28, activeStatus: 'en_route' }
              : { ...r }
          ),
          students: INITIAL_STUDENTS.map((s) =>
            s.id === 'stu-aarav'
              ? { ...s, attendanceStatus: 'awaiting', leaveReason: null, lastScanTime: null, lastScanMethod: null }
              : { ...s }
          ),
          alerts: [INITIAL_ALERTS[0]],
        }));
        setSelectedChildId('stu-aarav');
        setRole('parents');
        setSimulationRunning(true);
        showToast('Scenario loaded: Bus R-04 approaching Aarav’s stop — auto push ready.', 'info');
        return;
      }

      if (scenarioId === 'accident_response') {
        const route = INITIAL_ROUTES.find((r) => r.id === 'r-04') ?? INITIAL_ROUTES[0];
        const accidentAlert = {
          id: `al-drill-${Date.now()}`,
          type: 'accident',
          routeId: route.id,
          routeCode: route.code,
          vehicleNumber: route.vehicleNumber,
          title: `Accident Alert · ${route.code}`,
          message: 'Minor collision reported near Pashan Link junction. Bus paused; all students reported safe inside cabin.',
          locationLabel: 'Pashan Link Rd, Baner',
          lat: 18.5432,
          lng: 73.7901,
          severity: 'critical',
          reportedBy: 'Mahesh Patil (R-04)',
          timestamp: ts,
          status: 'active',
          escalationLevel: 2,
          acknowledgedByParent: false,
          escalationTimeline: createInitialAlertTimeline({
            type: 'accident',
            reportedBy: 'Mahesh Patil (R-04)',
            locationLabel: 'Pashan Link Rd, Baner',
            timestamp: ts,
          }),
        };

        setState((prev) => ({
          ...prev,
          soundEnabled: prev.soundEnabled,
          bg3dEnabled: prev.bg3dEnabled,
          routes: INITIAL_ROUTES.map((r) =>
            r.id === 'r-04' ? { ...r, progress: 0.42, activeStatus: 'alert' } : { ...r }
          ),
          students: INITIAL_STUDENTS.map((s) => ({ ...s })),
          alerts: [accidentAlert, ...INITIAL_ALERTS],
        }));
        setSelectedChildId('stu-aarav');
        setRole('parents');
        setSimulationRunning(true);
        playAlertSound('accident', soundEnabledRef.current);
        if (soundEnabledRef.current) {
          window.setTimeout(() => {
            if (!soundEnabledRef.current) return;
            announceSafetyAlert({
              type: 'accident',
              routeCode: route.code,
              locationLabel: 'Pashan Link Rd, Baner',
              enabled: true,
            });
          }, 420);
        }
        showToast('Scenario loaded: Accident SOS drill active on Route R-04.', 'critical');
      }
    },
    [showToast]
  );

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
      showToast,
      clearToast,
      toggleSound,
      toggleBg3d,
      silencedSirenIds,
      silenceAccidentSiren,
      resumeAccidentSiren,
      reportMeasuredRoadDistances,
      recordStudentScan,
      markStudentNotGoing,
      restoreStudentGoing,
      sendSafetyAlert,
      escalateAlert,
      acknowledgeAlert,
      resolveAlert,
      resetDemoData,
      activeScenarioId,
      applyPitchScenario,
    }),
    [
      state,
      role,
      simulationRunning,
      selectedChildId,
      selectedDriverRouteId,
      optimizations,
      toastMessage,
      showToast,
      clearToast,
      toggleSound,
      toggleBg3d,
      silencedSirenIds,
      silenceAccidentSiren,
      resumeAccidentSiren,
      reportMeasuredRoadDistances,
      recordStudentScan,
      markStudentNotGoing,
      restoreStudentGoing,
      sendSafetyAlert,
      escalateAlert,
      acknowledgeAlert,
      resolveAlert,
      resetDemoData,
      activeScenarioId,
      applyPitchScenario,
    ]
  );

  return <TransportContext.Provider value={value}>{children}</TransportContext.Provider>;
};

export function useTransport() {
  const ctx = useContext(TransportContext);
  if (!ctx) throw new Error('useTransport must be used within TransportProvider');
  return ctx;
}

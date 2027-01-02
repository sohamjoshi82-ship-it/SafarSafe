export const DIESEL_CO2_KG_PER_LITRE = 2.68;
export const URBAN_ROAD_TORTUOSITY_FACTOR = 1.28;

/**
 * Great-circle Haversine distance between two lat/lng coordinates in kilometres.
 */
export function haversineDistanceKm(a, b) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Computes road-adjusted corridor distance across an ordered list of stops.
 */
export function computePathDistanceKm(stops) {
  if (stops.length < 2) return 0;
  let straightSum = 0;
  for (let i = 0; i < stops.length - 1; i++) {
    straightSum += haversineDistanceKm(stops[i], stops[i + 1]);
  }
  return Number((straightSum * URBAN_ROAD_TORTUOSITY_FACTOR).toFixed(2));
}

/**
 * Orders active pickup stops using nearest-neighbor optimization starting at the
 * school campus gate to minimize total distance and fuel consumption.
 */
function orderActiveStopsForFuel(schoolStop, activeIntermediateStops) {
  if (activeIntermediateStops.length <= 1) {
    return [schoolStop, ...activeIntermediateStops];
  }

  const remaining = [...activeIntermediateStops];
  const ordered = [schoolStop];
  let current = schoolStop;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const dist = haversineDistanceKm(current, remaining[i]);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    const [next] = remaining.splice(bestIdx, 1);
    ordered.push(next);
    current = next;
  }

  return ordered;
}

/**
 * Dynamically optimizes a bus route based on live student attendance:
 * any stop whose assigned students are all marked "Not Going" (on_leave)
 * is skipped, remaining stops are re-ordered for minimal travel distance,
 * and fuel, cost, CO₂, and time savings are calculated deterministically.
 */
export function optimizeRouteForAttendance(route, students, measuredRoadDistances = null) {
  const routeStudents = students.filter((s) => s.routeId === route.id);
  const schoolStop = route.stops.find((s) => s.isSchool) ?? route.stops[0];

  const activePickups = [];
  const skippedStops = [];

  for (const stop of route.stops) {
    if (stop.isSchool) continue;
    const assigned = routeStudents.filter((s) => s.stopId === stop.id);
    const activeCount = assigned.filter((s) => s.attendanceStatus !== 'on_leave').length;
    if (assigned.length > 0 && activeCount === 0) {
      skippedStops.push(stop);
    } else if (assigned.length === 0) {
      skippedStops.push(stop);
    } else {
      activePickups.push(stop);
    }
  }

  const originalStops = route.stops;
  const activeStops =
    skippedStops.length > 0
      ? schoolStop
        ? orderActiveStopsForFuel(schoolStop, activePickups)
        : activePickups
      : originalStops;

  const originalKey = `${route.id}:${originalStops.map((s) => s.id).join(',')}`;
  const activeKey = `${route.id}:${activeStops.map((s) => s.id).join(',')}`;

  const estOriginalDistanceKm = computePathDistanceKm(originalStops);
  const estOptimizedDistanceKm = computePathDistanceKm(activeStops);

  const measuredOriginal = measuredRoadDistances?.[originalKey];
  const measuredOptimized = measuredRoadDistances?.[activeKey];
  const usingRoadData =
    typeof measuredOriginal === 'number' &&
    measuredOriginal > 0 &&
    typeof measuredOptimized === 'number' &&
    measuredOptimized > 0;

  const originalDistanceKm = usingRoadData ? Number(measuredOriginal.toFixed(2)) : estOriginalDistanceKm;
  const rawOptimizedDistanceKm = usingRoadData ? Number(measuredOptimized.toFixed(2)) : estOptimizedDistanceKm;
  const optimizedDistanceKm =
    skippedStops.length === 0 ? originalDistanceKm : Math.min(originalDistanceKm, rawOptimizedDistanceKm);
  const distanceSavedKm = Number(Math.max(0, originalDistanceKm - optimizedDistanceKm).toFixed(2));

  const mileage = Math.max(1, route.mileageKmPerLitre);
  const fuelPrice = Math.max(0, route.fuelPricePerLitre);

  const fuelOriginalLitres = Number((originalDistanceKm / mileage).toFixed(2));
  const fuelOptimizedLitres = Number((optimizedDistanceKm / mileage).toFixed(2));
  const fuelSavedLitres = Number(Math.max(0, fuelOriginalLitres - fuelOptimizedLitres).toFixed(2));
  const fuelCostSavedInr = Math.round(fuelSavedLitres * fuelPrice);
  const co2SavedKg = Number((fuelSavedLitres * DIESEL_CO2_KG_PER_LITRE).toFixed(2));
  const timeSavedMinutes = Math.round(distanceSavedKm * 2.6 + skippedStops.length * 1.5);
  const efficiencyGainPercent =
    originalDistanceKm > 0
      ? Number(((distanceSavedKm / originalDistanceKm) * 100).toFixed(1))
      : 0;

  const legDistances = [0];
  let accum = 0;
  for (let i = 0; i < activeStops.length - 1; i++) {
    accum += haversineDistanceKm(activeStops[i], activeStops[i + 1]);
    legDistances.push(accum);
  }
  const progressById = {};
  activeStops.forEach((st, idx) => {
    progressById[st.id] = accum > 0 ? legDistances[idx] / accum : 0;
  });

  const stopMeta = originalStops.map((stop) => {
    const assigned = routeStudents.filter((s) => s.stopId === stop.id);
    const activeStudentCount = assigned.filter((s) => s.attendanceStatus !== 'on_leave').length;
    const absentStudentCount = assigned.filter((s) => s.attendanceStatus === 'on_leave').length;
    const orderIdx = activeStops.findIndex((s) => s.id === stop.id);

    if (stop.isSchool) {
      return {
        stop,
        status: 'school',
        orderIndex: 0,
        progress: 0,
        activeStudentCount,
        absentStudentCount,
        studentNames: assigned.map((s) => s.name),
      };
    }

    if (orderIdx === -1) {
      return {
        stop,
        status: 'skipped',
        orderIndex: null,
        progress: -1,
        activeStudentCount,
        absentStudentCount,
        studentNames: assigned.map((s) => s.name),
      };
    }

    return {
      stop,
      status: 'active',
      orderIndex: orderIdx,
      progress: progressById[stop.id] ?? 0,
      activeStudentCount,
      absentStudentCount,
      studentNames: assigned.map((s) => s.name),
    };
  });

  const originalLegs = buildSequenceLegs(originalStops);
  const optimizedLegs = buildSequenceLegs(activeStops);

  return {
    routeId: route.id,
    originalStops,
    activeStops,
    skippedStops,
    stopMeta,
    originalLegs,
    optimizedLegs,
    originalDistanceKm,
    optimizedDistanceKm,
    distanceSavedKm,
    distanceSource: usingRoadData ? 'google_roads' : 'estimated',
    fuelOriginalLitres,
    fuelOptimizedLitres,
    fuelSavedLitres,
    fuelCostSavedInr,
    co2SavedKg,
    timeSavedMinutes,
    efficiencyGainPercent,
    isOptimized: skippedStops.length > 0,
  };
}

/**
 * Builds step-by-step road-adjusted leg distances for before/after comparison tables.
 */
export function buildSequenceLegs(stops) {
  const legs = [];
  for (let i = 0; i < stops.length - 1; i++) {
    const km = Number((haversineDistanceKm(stops[i], stops[i + 1]) * URBAN_ROAD_TORTUOSITY_FACTOR).toFixed(2));
    legs.push({
      fromId: stops[i].id,
      fromName: stops[i].isSchool ? 'DPS Campus' : stops[i].name,
      toId: stops[i + 1].id,
      toName: stops[i + 1].isSchool ? 'DPS Campus' : stops[i + 1].name,
      km,
    });
  }
  return legs;
}

/**
 * Measures the polyline road distance (in km) from an array of {lat, lng} points.
 */
export function computePolylineDistanceKm(points) {
  if (!Array.isArray(points) || points.length < 2) return 0;
  let km = 0;
  for (let i = 0; i < points.length - 1; i++) {
    km += haversineDistanceKm(points[i], points[i + 1]);
  }
  return Number(km.toFixed(2));
}

/**
 * Creates the initial escalation timeline for a newly dispatched safety alert.
 */
export function createInitialAlertTimeline({ type, reportedBy, locationLabel, timestamp }) {
  const isCritical = type !== 'sickness';
  return [
    {
      id: `tl-${Date.now()}-1`,
      stage: 'reported',
      label: type === 'sickness' ? 'Sickness Reported' : type === 'accident' ? 'Accident Triggered' : 'SOS Triggered',
      detail: `Logged by ${reportedBy} near ${locationLabel}.`,
      timestamp,
      actor: reportedBy,
    },
    {
      id: `tl-${Date.now()}-2`,
      stage: 'notified',
      label: 'Parents & Control Room Notified',
      detail: isCritical
        ? 'High-priority siren alert pushed to all parents on route and DPS dispatch desk.'
        : 'Medical alert pushed to parent app and DPS school nurse desk.',
      timestamp,
      actor: 'TrackIT Dispatch',
    },
  ];
}

/**
 * Appends a new escalation / acknowledgement / resolution step cleanly.
 */
export function appendAlertTimelineStep(existingTimeline, { stage, label, detail, timestamp, actor }) {
  const base = Array.isArray(existingTimeline) ? existingTimeline : [];
  return [
    ...base,
    {
      id: `tl-${Date.now()}-${base.length + 1}`,
      stage,
      label,
      detail,
      timestamp,
      actor,
    },
  ];
}

/**
 * Computes interpolated geographic coordinates and compass bearing along a
 * lat/lng polyline for a normalized progress value in [0, 1].
 */
export function interpolateLatLng(waypoints, progress) {
  if (waypoints.length === 0) {
    return { lat: 0, lng: 0, headingDeg: 0, segmentIndex: 0 };
  }
  if (waypoints.length === 1) {
    return { lat: waypoints[0].lat, lng: waypoints[0].lng, headingDeg: 0, segmentIndex: 0 };
  }

  const clamped = Math.max(0, Math.min(1, progress));
  const avgLatRad =
    (waypoints.reduce((acc, p) => acc + p.lat, 0) / waypoints.length) * (Math.PI / 180);
  const lngScale = Math.cos(avgLatRad);

  const lengths = [];
  let totalLength = 0;

  for (let i = 0; i < waypoints.length - 1; i++) {
    const dLat = waypoints[i + 1].lat - waypoints[i].lat;
    const dLng = (waypoints[i + 1].lng - waypoints[i].lng) * lngScale;
    const len = Math.hypot(dLat, dLng);
    lengths.push(len);
    totalLength += len;
  }

  if (totalLength === 0) {
    return { lat: waypoints[0].lat, lng: waypoints[0].lng, headingDeg: 0, segmentIndex: 0 };
  }

  const targetDist = clamped * totalLength;
  let traversed = 0;

  for (let i = 0; i < lengths.length; i++) {
    const segLen = lengths[i];
    if (traversed + segLen >= targetDist || i === lengths.length - 1) {
      const localDist = Math.max(0, Math.min(segLen, targetDist - traversed));
      const ratio = segLen === 0 ? 0 : localDist / segLen;
      const from = waypoints[i];
      const to = waypoints[i + 1];
      const lat = from.lat + (to.lat - from.lat) * ratio;
      const lng = from.lng + (to.lng - from.lng) * ratio;
      const dLat = to.lat - from.lat;
      const dLng = (to.lng - from.lng) * lngScale;
      const headingDeg = ((Math.atan2(dLng, dLat) * 180) / Math.PI + 360) % 360;
      return { lat, lng, headingDeg, segmentIndex: i };
    }
    traversed += segLen;
  }

  const last = waypoints[waypoints.length - 1];
  return { lat: last.lat, lng: last.lng, headingDeg: 0, segmentIndex: lengths.length - 1 };
}

export function getTrafficMultiplier(level) {
  switch (level) {
    case 'heavy':
      return 1.5;
    case 'moderate':
      return 1.2;
    case 'clear':
    default:
      return 1.0;
  }
}

export function computeEtaMinutes(
  optimizedDistanceKm,
  currentProgress,
  targetProgress,
  speedKmh,
  segmentTraffic
) {
  if (targetProgress < 0) return 0;
  const remainingFraction = targetProgress - currentProgress;
  if (remainingFraction <= 0.005) return 0;

  const remainingKm = remainingFraction * optimizedDistanceKm;
  const effectiveSpeed = Math.max(14, speedKmh || 26);
  const baseMinutes = (remainingKm / effectiveSpeed) * 60;
  const avgTraffic =
    segmentTraffic.length > 0
      ? segmentTraffic.reduce((sum, lvl) => sum + getTrafficMultiplier(lvl), 0) / segmentTraffic.length
      : 1;
  return Math.max(1, Math.round(baseMinutes * avgTraffic));
}

export function calculateAttendanceSummary(students) {
  let boarded = 0;
  let alighted = 0;
  let awaiting = 0;
  let notGoing = 0;

  for (const s of students) {
    if (s.attendanceStatus === 'boarded') boarded++;
    else if (s.attendanceStatus === 'alighted') alighted++;
    else if (s.attendanceStatus === 'on_leave') notGoing++;
    else awaiting++;
  }

  const total = students.length;
  const accounted = boarded + alighted + notGoing;
  const verifiedPercent = total === 0 ? 100 : Math.round((accounted / total) * 100);
  return { total, boarded, alighted, awaiting, notGoing, verifiedPercent };
}

export function summarizeActiveAlerts(alerts) {
  let sickness = 0;
  let sos = 0;
  let accident = 0;

  for (const a of alerts) {
    if (a.status === 'resolved') continue;
    if (a.type === 'sickness') sickness++;
    else if (a.type === 'sos') sos++;
    else if (a.type === 'accident') accident++;
  }

  return {
    totalActive: sickness + sos + accident,
    sickness,
    sos,
    accident,
  };
}

export function formatINR(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Builds privacy-safe spoken announcement copy for Sickness, SOS, and Accident alerts.
 */
export function buildAlertAnnouncementText({ type, routeCode, studentName, locationLabel } = {}) {
  const safeRoute = (routeCode || 'assigned route').trim();
  const safeLocation = (locationLabel || '').trim();
  const locationClause = safeLocation ? ` Near ${safeLocation}.` : '';

  if (type === 'accident') {
    return `Emergency alert! Accident reported on Route ${safeRoute}. Bus movement paused.${locationClause} Please check TrackIT immediately.`;
  }
  if (type === 'sos') {
    return `Urgent SOS alert on Route ${safeRoute}. Immediate assistance requested.${locationClause}`;
  }
  if (studentName && studentName.trim()) {
    return `Medical notice on Route ${safeRoute}. ${studentName.trim()} is feeling unwell.${locationClause}`;
  }
  return `Student sickness reported on Route ${safeRoute}.${locationClause}`;
}

/**
 * Aggregates one-way and round-trip (morning + afternoon = 2×) route optimization
 * savings across the entire fleet for live chart visualization.
 */
export function buildFleetRoundTripSavings(routes = [], optimizations = {}) {
  const items = [];
  let totalOriginalRoundTripKm = 0;
  let totalOptimizedRoundTripKm = 0;
  let totalSavedRoundTripKm = 0;
  let totalFuelSavedRoundTripL = 0;
  let totalCostSavedRoundTripInr = 0;
  let totalCo2SavedRoundTripKg = 0;
  let totalSkippedStops = 0;

  for (const route of routes) {
    const opt = optimizations?.[route.id];
    if (!opt) continue;

    const originalOneWayKm = Number((opt.originalDistanceKm ?? 0).toFixed(2));
    const optimizedOneWayKm = Number((opt.optimizedDistanceKm ?? 0).toFixed(2));
    const savedOneWayKm = Number((opt.distanceSavedKm ?? 0).toFixed(2));

    const originalRoundTripKm = Number((originalOneWayKm * 2).toFixed(2));
    const optimizedRoundTripKm = Number((optimizedOneWayKm * 2).toFixed(2));
    const savedRoundTripKm = Number((savedOneWayKm * 2).toFixed(2));
    const fuelSavedRoundTripL = Number(((opt.fuelSavedLitres ?? 0) * 2).toFixed(2));
    const costSavedRoundTripInr = Math.round((opt.fuelCostSavedInr ?? 0) * 2);
    const co2SavedRoundTripKg = Number(((opt.co2SavedKg ?? 0) * 2).toFixed(2));
    const skippedStopCount = Array.isArray(opt.skippedStops) ? opt.skippedStops.length : 0;

    totalOriginalRoundTripKm += originalRoundTripKm;
    totalOptimizedRoundTripKm += optimizedRoundTripKm;
    totalSavedRoundTripKm += savedRoundTripKm;
    totalFuelSavedRoundTripL += fuelSavedRoundTripL;
    totalCostSavedRoundTripInr += costSavedRoundTripInr;
    totalCo2SavedRoundTripKg += co2SavedRoundTripKg;
    totalSkippedStops += skippedStopCount;

    items.push({
      routeId: route.id,
      routeCode: route.code,
      routeName: route.name,
      originalOneWayKm,
      optimizedOneWayKm,
      savedOneWayKm,
      originalRoundTripKm,
      optimizedRoundTripKm,
      savedRoundTripKm,
      fuelSavedRoundTripL,
      costSavedRoundTripInr,
      co2SavedRoundTripKg,
      efficiencyGainPercent: opt.efficiencyGainPercent ?? 0,
      skippedStopCount,
      distanceSource: opt.distanceSource ?? 'estimated',
    });
  }

  const overallEfficiencyPercent =
    totalOriginalRoundTripKm > 0
      ? Number(((totalSavedRoundTripKm / totalOriginalRoundTripKm) * 100).toFixed(1))
      : 0;

  return {
    items,
    totals: {
      originalRoundTripKm: Number(totalOriginalRoundTripKm.toFixed(2)),
      optimizedRoundTripKm: Number(totalOptimizedRoundTripKm.toFixed(2)),
      savedRoundTripKm: Number(totalSavedRoundTripKm.toFixed(2)),
      fuelSavedRoundTripL: Number(totalFuelSavedRoundTripL.toFixed(2)),
      costSavedRoundTripInr: totalCostSavedRoundTripInr,
      co2SavedRoundTripKg: Number(totalCo2SavedRoundTripKg.toFixed(2)),
      skippedStopCount: totalSkippedStops,
      efficiencyGainPercent: overallEfficiencyPercent,
    },
  };
}

/**
 * Escapes a single CSV value according to RFC-4180 rules.
 */
export function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Serializes the live student RFID & biometric attendance roster as CSV text.
 */
export function buildAttendanceRosterCsv(students = [], routes = []) {
  const routeById = Object.fromEntries(routes.map((r) => [r.id, r]));
  const header = [
    'Student ID',
    'Student Name',
    'Grade',
    'Section',
    'Route Code',
    'Stop Name',
    'RFID Tag',
    'Biometric ID',
    'Attendance Status',
    'Last Scan Method',
    'Last Scan Time',
    'Absence Reason',
  ];

  const rows = students.map((stu) => {
    const route = routeById[stu.routeId];
    const stop = route?.stops?.find((st) => st.id === stu.stopId);
    return [
      stu.id,
      stu.name,
      stu.grade,
      stu.section,
      route?.code ?? '',
      stop?.name ?? '',
      stu.rfidTag ?? '',
      stu.biometricId ?? '',
      stu.attendanceStatus ?? '',
      stu.lastScanMethod ?? '',
      stu.lastScanTime ?? '',
      stu.leaveReason ?? '',
    ];
  });

  return [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

/**
 * Serializes the live RFID & biometric scan/absence event history as CSV text.
 */
export function buildScanHistoryCsv(attendanceEvents = [], students = [], routes = []) {
  const studentById = Object.fromEntries(students.map((s) => [s.id, s]));
  const routeById = Object.fromEntries(routes.map((r) => [r.id, r]));
  const header = [
    'Event ID',
    'Timestamp',
    'Student Name',
    'Route Code',
    'Event Type',
    'Verification Method',
    'Stop Name',
    'Reference Tag',
    'Verified',
  ];

  const rows = attendanceEvents.map((ev) => {
    const stu = studentById[ev.studentId];
    const route = routeById[ev.routeId];
    return [
      ev.id,
      ev.timestamp ?? '',
      stu?.name ?? 'Unknown Student',
      route?.code ?? '',
      ev.type ?? '',
      ev.method ?? '',
      ev.stopName ?? '',
      ev.tagRef ?? '',
      ev.verified ? 'Yes' : 'No',
    ];
  });

  return [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

/**
 * Builds deterministic copy and visual metadata for the simulated mobile push
 * notification preview used by parents to test bus arrival alerts.
 */
export function buildArrivalPushPayload({
  studentName = 'Student',
  routeCode = 'R-04',
  vehicleNumber = '',
  stopName = 'Assigned Stop',
  etaMinutes = 5,
  stage = 'approaching',
  isNotGoing = false,
  driverName = '',
  timestampLabel = 'now',
} = {}) {
  const safeStudent = (studentName || 'Student').trim();
  const firstName = safeStudent.split(/\s+/)[0] || safeStudent;
  const safeRoute = (routeCode || 'R-04').trim();
  const safeStop = (stopName || 'Assigned Stop').trim();
  const safeEta = Math.max(1, Math.round(Number(etaMinutes) || 5));
  const busRef = vehicleNumber ? ` (${vehicleNumber})` : '';
  const driverRef = driverName ? ` Driver: ${driverName}.` : '';

  switch (stage) {
    case 'arrived':
      return {
        stage: 'arrived',
        badge: 'AT STOP',
        accent: 'ok',
        title: `Bus ${safeRoute} is at ${safeStop}`,
        body: isNotGoing
          ? `${safeStudent} is marked not going today, so this stop was bypassed on the active route.`
          : `Bus ${safeRoute}${busRef} has reached your stop. Please bring ${firstName} for RFID / biometric boarding.${driverRef}`,
        actionLabel: 'Acknowledge',
        timestampLabel,
        vibrationMs: 280,
      };
    case 'boarded':
      return {
        stage: 'boarded',
        badge: 'BOARDED',
        accent: 'ok',
        title: `${firstName} boarded safely`,
        body: `Verified on Route ${safeRoute}${busRef} at ${safeStop} via RFID / biometric scanner. Live tracking active.`,
        actionLabel: 'View Live Map',
        timestampLabel,
        vibrationMs: 160,
      };
    case 'delayed': {
      const delayEta = Math.max(safeEta + 6, 10);
      return {
        stage: 'delayed',
        badge: 'DELAYED',
        accent: 'sos',
        title: `Route ${safeRoute} delayed ~${delayEta - safeEta} min`,
        body: `Moderate traffic reported ahead. Updated arrival at ${safeStop} is ~${delayEta} min.${driverRef}`,
        actionLabel: 'View Live Map',
        timestampLabel,
        vibrationMs: 360,
      };
    }
    case 'approaching':
    default:
      return {
        stage: 'approaching',
        badge: isNotGoing ? 'SKIPPED' : `ETA ${safeEta} MIN`,
        accent: 'brand',
        title: isNotGoing
          ? `Stop skipped for ${firstName} (${safeRoute})`
          : `Bus ${safeRoute} arriving in ${safeEta} min`,
        body: isNotGoing
          ? `${safeStop} is bypassed today because ${firstName} is marked not going. Route optimized to save fuel.`
          : `Approaching ${safeStop}${busRef}. Please have ${firstName} ready with their RFID card.`,
        actionLabel: 'View Live Map',
        timestampLabel,
        vibrationMs: 220,
      };
  }
}

/**
 * Evaluates live bus progress and student attendance to determine whether a
 * mobile arrival push notification should auto-fire for the current trip loop.
 */
export function evaluateArrivalTrigger({
  routeProgress = 0,
  stopProgress = -1,
  etaMinutes = 0,
  attendanceStatus = 'awaiting',
  isNotGoing = false,
  firedStages = [],
} = {}) {
  if (routeProgress < 0.06) {
    return { stage: null, shouldReset: true };
  }
  if (isNotGoing || stopProgress < 0) {
    return { stage: null, shouldReset: false };
  }

  const fired = Array.isArray(firedStages) ? firedStages : [];

  if (attendanceStatus === 'boarded' && !fired.includes('boarded')) {
    return { stage: 'boarded', shouldReset: false };
  }

  if (
    attendanceStatus === 'awaiting' &&
    routeProgress >= stopProgress - 0.025 &&
    routeProgress <= stopProgress + 0.08 &&
    !fired.includes('arrived')
  ) {
    return { stage: 'arrived', shouldReset: false };
  }

  if (
    attendanceStatus === 'awaiting' &&
    routeProgress < stopProgress - 0.025 &&
    etaMinutes > 0 &&
    etaMinutes <= 5 &&
    !fired.includes('approaching')
  ) {
    return { stage: 'approaching', shouldReset: false };
  }

  return { stage: null, shouldReset: false };
}

/**
 * Returns the next active (non-skipped) stop along a route's optimized order
 * along with its assigned students for the Driver Console boarding checklist.
 */
export function getNextActiveStop(route, opt, students = []) {
  if (!route || !opt || !Array.isArray(opt.activeStops) || opt.activeStops.length === 0) {
    return null;
  }

  const routeStudents = students.filter((s) => s.routeId === route.id);
  const progress = Number(route.progress ?? 0);
  const pickupMeta = (opt.stopMeta ?? [])
    .filter((m) => m.status === 'active')
    .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0));

  if (pickupMeta.length === 0) {
    return null;
  }

  // Pick the first active pickup stop that the bus has not passed yet (or the final stop if past all)
  const targetMeta =
    pickupMeta.find((m) => m.progress >= progress - 0.03) ?? pickupMeta[pickupMeta.length - 1];

  const skippedAhead = (opt.stopMeta ?? [])
    .filter((m) => m.status === 'skipped')
    .map((m) => m.stop.name);

  const etaMinutes = computeEtaMinutes(
    opt.optimizedDistanceKm,
    progress,
    targetMeta.progress,
    route.speedKmh,
    route.segmentTraffic ?? []
  );

  const isArrivingNow = Math.abs(targetMeta.progress - progress) <= 0.04 || etaMinutes === 0;
  const assignedStudents = routeStudents.filter((s) => s.stopId === targetMeta.stop.id);
  const boardedCount = assignedStudents.filter((s) => s.attendanceStatus === 'boarded' || s.attendanceStatus === 'alighted').length;

  return {
    stop: targetMeta.stop,
    stopNumber: (targetMeta.orderIndex ?? 0) + 1,
    totalActiveStops: opt.activeStops.length,
    stopProgress: targetMeta.progress,
    etaMinutes,
    isArrivingNow,
    assignedStudents,
    boardedCount,
    skippedAhead,
    stopsRemaining: Math.max(
      0,
      pickupMeta.filter((m) => (m.orderIndex ?? 0) > (targetMeta.orderIndex ?? 0)).length
    ),
  };
}

/**
 * Filters the school attendance roster by search query, route ID, and status.
 */
export function filterAttendanceRoster(students = [], routes = [], { query = '', routeId = 'all', status = 'all' } = {}) {
  const routeById = Object.fromEntries(routes.map((r) => [r.id, r]));
  const needle = String(query || '').trim().toLowerCase();

  return students.filter((stu) => {
    if (routeId !== 'all' && stu.routeId !== routeId) return false;
    if (status !== 'all' && stu.attendanceStatus !== status) return false;

    if (!needle) return true;
    const route = routeById[stu.routeId];
    const stop = route?.stops?.find((st) => st.id === stu.stopId);
    const haystack = [
      stu.name,
      `${stu.grade}-${stu.section}`,
      stu.rfidTag,
      stu.biometricId,
      route?.code,
      stop?.name,
      stop?.area,
      stu.leaveReason,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return haystack.includes(needle);
  });
}


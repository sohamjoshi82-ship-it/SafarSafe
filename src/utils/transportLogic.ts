import type {
  BusRoute,
  OptimizedStopMeta,
  RouteOptimizationResult,
  RouteStop,
  SafetyAlert,
  StudentRecord,
  TrafficLevel,
} from '../types/transport';

export const DIESEL_CO2_KG_PER_LITRE = 2.68;
export const URBAN_ROAD_TORTUOSITY_FACTOR = 1.28;

export interface InterpolatedGeoPosition {
  lat: number;
  lng: number;
  headingDeg: number; // compass bearing clockwise from north (0..360)
  segmentIndex: number;
}

/**
 * Great-circle Haversine distance between two lat/lng coordinates in kilometres.
 */
export function haversineDistanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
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
export function computePathDistanceKm(stops: Array<{ lat: number; lng: number }>): number {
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
function orderActiveStopsForFuel(schoolStop: RouteStop, activeIntermediateStops: RouteStop[]): RouteStop[] {
  if (activeIntermediateStops.length <= 1) {
    return [schoolStop, ...activeIntermediateStops];
  }

  const remaining = [...activeIntermediateStops];
  const ordered: RouteStop[] = [schoolStop];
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
export function optimizeRouteForAttendance(
  route: Pick<BusRoute, 'id' | 'stops' | 'mileageKmPerLitre' | 'fuelPricePerLitre'>,
  students: StudentRecord[]
): RouteOptimizationResult {
  const routeStudents = students.filter((s) => s.routeId === route.id);
  const schoolStop = route.stops.find((s) => s.isSchool) ?? route.stops[0];

  const activePickups: RouteStop[] = [];
  const skippedStops: RouteStop[] = [];

  for (const stop of route.stops) {
    if (stop.isSchool) continue;
    const assigned = routeStudents.filter((s) => s.stopId === stop.id);
    const activeCount = assigned.filter((s) => s.attendanceStatus !== 'on_leave').length;
    // Skip any stop where zero students are travelling today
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

  // Baseline original distance (all stops in scheduled sequence)
  const originalDistanceKm = computePathDistanceKm(originalStops);
  const rawOptimizedDistanceKm = computePathDistanceKm(activeStops);
  // Ensure optimized distance never exceeds original distance
  const optimizedDistanceKm = Math.min(originalDistanceKm, rawOptimizedDistanceKm);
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

  // Compute progress fraction (0..1) along activeStops
  const legDistances: number[] = [0];
  let accum = 0;
  for (let i = 0; i < activeStops.length - 1; i++) {
    accum += haversineDistanceKm(activeStops[i], activeStops[i + 1]);
    legDistances.push(accum);
  }
  const progressById: Record<string, number> = {};
  activeStops.forEach((st, idx) => {
    progressById[st.id] = accum > 0 ? legDistances[idx] / accum : 0;
  });

  const stopMeta: OptimizedStopMeta[] = originalStops.map((stop) => {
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

  return {
    routeId: route.id,
    originalStops,
    activeStops,
    skippedStops,
    stopMeta,
    originalDistanceKm,
    optimizedDistanceKm,
    distanceSavedKm,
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
 * Computes interpolated geographic coordinates and compass bearing along a
 * lat/lng polyline for a normalized progress value in [0, 1].
 */
export function interpolateLatLng(
  waypoints: Array<{ lat: number; lng: number }>,
  progress: number
): InterpolatedGeoPosition {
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

  const lengths: number[] = [];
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

export function getTrafficMultiplier(level: TrafficLevel): number {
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
  optimizedDistanceKm: number,
  currentProgress: number,
  targetProgress: number,
  speedKmh: number,
  segmentTraffic: TrafficLevel[]
): number {
  if (targetProgress < 0) return 0; // skipped stop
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

export interface AttendanceSummary {
  total: number;
  boarded: number;
  alighted: number;
  awaiting: number;
  notGoing: number;
  verifiedPercent: number;
}

export function calculateAttendanceSummary(students: StudentRecord[]): AttendanceSummary {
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

export interface AlertSummary {
  totalActive: number;
  sickness: number;
  sos: number;
  accident: number;
}

export function summarizeActiveAlerts(alerts: SafetyAlert[]): AlertSummary {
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

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

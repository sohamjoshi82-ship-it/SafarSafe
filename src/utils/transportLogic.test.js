import test from 'node:test';
import assert from 'node:assert/strict';
import {
  haversineDistanceKm,
  optimizeRouteForAttendance,
  interpolateLatLng,
  calculateAttendanceSummary,
  summarizeActiveAlerts,
  computeEtaMinutes,
  computePolylineDistanceKm,
  createInitialAlertTimeline,
  appendAlertTimelineStep,
} from './transportLogic.js';

const sampleRoute = {
  id: 'r-test',
  mileageKmPerLitre: 4.5,
  fuelPricePerLitre: 95,
  stops: [
    { id: 'school', name: 'School', area: 'Aundh', x: 0, y: 0, lat: 18.5596, lng: 73.8076, scheduledTime: '06:55 AM', isSchool: true, geofenceRadius: 28 },
    { id: 's1', name: 'Stop 1', area: 'Baner', x: 0, y: 0, lat: 18.5626, lng: 73.8003, scheduledTime: '07:05 AM', geofenceRadius: 18 },
    { id: 's2', name: 'Detour Stop', area: 'Pashan', x: 0, y: 0, lat: 18.5390, lng: 73.7920, scheduledTime: '07:15 AM', geofenceRadius: 18 },
    { id: 's3', name: 'Stop 3', area: 'Balewadi', x: 0, y: 0, lat: 18.5679, lng: 73.7764, scheduledTime: '07:25 AM', geofenceRadius: 18 },
  ],
};

function makeStudent(id, stopId, status) {
  return {
    id,
    name: `Student ${id}`,
    grade: '6',
    section: 'A',
    parentName: 'Parent',
    parentPhone: '+91 98000 00000',
    routeId: 'r-test',
    stopId,
    rfidTag: `RF-${id}`,
    biometricId: `BIO-${id}`,
    biometricEnrolled: true,
    attendanceStatus: status,
    leaveReason: status === 'on_leave' ? 'Fever' : null,
    lastScanTime: null,
    lastScanMethod: null,
    isParentChild: false,
  };
}

test('haversineDistanceKm returns zero for identical points and positive distance otherwise', () => {
  const same = haversineDistanceKm({ lat: 18.5596, lng: 73.8076 }, { lat: 18.5596, lng: 73.8076 });
  assert.equal(same, 0);

  const dist = haversineDistanceKm({ lat: 18.5596, lng: 73.8076 }, { lat: 18.5679, lng: 73.7764 });
  assert.ok(dist > 3 && dist < 4);
});

test('optimizeRouteForAttendance skips absent-student stop and reports fuel, cost, and CO2 savings', () => {
  const allPresent = [
    makeStudent('a', 's1', 'boarded'),
    makeStudent('b', 's2', 'awaiting'),
    makeStudent('c', 's3', 'awaiting'),
  ];
  const baseResult = optimizeRouteForAttendance(sampleRoute, allPresent);
  assert.equal(baseResult.skippedStops.length, 0);
  assert.equal(baseResult.distanceSavedKm, 0);
  assert.equal(baseResult.isOptimized, false);

  const detourAbsent = [
    makeStudent('a', 's1', 'boarded'),
    makeStudent('b', 's2', 'on_leave'),
    makeStudent('c', 's3', 'awaiting'),
  ];
  const optResult = optimizeRouteForAttendance(sampleRoute, detourAbsent);
  assert.equal(optResult.isOptimized, true);
  assert.equal(optResult.skippedStops.length, 1);
  assert.equal(optResult.skippedStops[0].id, 's2');
  assert.ok(optResult.optimizedDistanceKm < optResult.originalDistanceKm);
  assert.ok(optResult.distanceSavedKm > 2);
  assert.ok(optResult.fuelSavedLitres > 0.4);
  assert.ok(optResult.fuelCostSavedInr > 30);
  assert.ok(optResult.co2SavedKg > 1);
  assert.ok(optResult.timeSavedMinutes >= 1);
});

test('optimizeRouteForAttendance keeps stop active if at least one assigned student is still going', () => {
  const mixedStop = [
    makeStudent('a', 's1', 'boarded'),
    makeStudent('b1', 's2', 'on_leave'),
    makeStudent('b2', 's2', 'awaiting'),
    makeStudent('c', 's3', 'awaiting'),
  ];
  const res = optimizeRouteForAttendance(sampleRoute, mixedStop);
  assert.equal(res.skippedStops.length, 0);
  assert.equal(res.activeStops.length, 4);
});

test('interpolateLatLng returns accurate coordinates and compass bearing along geo path', () => {
  const path = [
    { lat: 18.55, lng: 73.8 },
    { lat: 18.56, lng: 73.8 },
    { lat: 18.56, lng: 73.81 },
  ];

  const start = interpolateLatLng(path, 0);
  assert.equal(start.lat, 18.55);
  assert.equal(start.lng, 73.8);
  assert.equal(Math.round(start.headingDeg), 0);

  const end = interpolateLatLng(path, 1);
  assert.equal(end.lat, 18.56);
  assert.equal(end.lng, 73.81);
  assert.equal(Math.round(end.headingDeg), 90);
});

test('computeEtaMinutes returns 0 for skipped or passed stops and positive for upcoming stops', () => {
  assert.equal(computeEtaMinutes(10, 0.2, -1, 25, ['clear']), 0);
  assert.equal(computeEtaMinutes(10, 0.6, 0.4, 25, ['clear']), 0);
  assert.ok(computeEtaMinutes(10, 0.1, 0.8, 24, ['moderate']) > 10);
});

test('calculateAttendanceSummary totals biometric/RFID scans and absent students accurately', () => {
  const summary = calculateAttendanceSummary([
    makeStudent('1', 's1', 'boarded'),
    makeStudent('2', 's1', 'alighted'),
    makeStudent('3', 's2', 'on_leave'),
    makeStudent('4', 's3', 'awaiting'),
  ]);
  assert.equal(summary.total, 4);
  assert.equal(summary.boarded, 1);
  assert.equal(summary.alighted, 1);
  assert.equal(summary.notGoing, 1);
  assert.equal(summary.awaiting, 1);
  assert.equal(summary.verifiedPercent, 75);
});

test('summarizeActiveAlerts counts only unresolved Sickness, SOS, and Accident alerts', () => {
  const makeAlert = (id, type, status) => ({
    id,
    type,
    routeId: 'r-04',
    routeCode: 'R-04',
    vehicleNumber: 'MH-12-TR-4082',
    title: type,
    message: 'test',
    locationLabel: 'Baner',
    lat: 18.56,
    lng: 73.78,
    severity: type === 'sickness' ? 'warning' : 'critical',
    reportedBy: 'Driver',
    timestamp: '07:20 AM',
    status,
  });

  const stats = summarizeActiveAlerts([
    makeAlert('1', 'sickness', 'active'),
    makeAlert('2', 'sos', 'acknowledged'),
    makeAlert('3', 'accident', 'resolved'),
    makeAlert('4', 'accident', 'active'),
  ]);
  assert.equal(stats.sickness, 1);
  assert.equal(stats.sos, 1);
  assert.equal(stats.accident, 1);
  assert.equal(stats.totalActive, 3);
});

test('optimizeRouteForAttendance uses measured Google road distances when provided', () => {
  const detourAbsent = [
    makeStudent('a', 's1', 'boarded'),
    makeStudent('b', 's2', 'on_leave'),
    makeStudent('c', 's3', 'awaiting'),
  ];
  const measured = {
    'r-test:school,s1,s2,s3': 12.4,
    'r-test:school,s1,s3': 7.9,
  };
  const opt = optimizeRouteForAttendance(sampleRoute, detourAbsent, measured);
  assert.equal(opt.distanceSource, 'google_roads');
  assert.equal(opt.originalDistanceKm, 12.4);
  assert.equal(opt.optimizedDistanceKm, 7.9);
  assert.equal(opt.distanceSavedKm, 4.5);
  assert.equal(opt.originalLegs.length, 3);
  assert.equal(opt.optimizedLegs.length, 2);
});

test('computePolylineDistanceKm sums sequential coordinate lengths', () => {
  assert.equal(computePolylineDistanceKm([]), 0);
  const km = computePolylineDistanceKm([
    { lat: 18.5596, lng: 73.8076 },
    { lat: 18.5626, lng: 73.8003 },
    { lat: 18.5679, lng: 73.7764 },
  ]);
  assert.ok(km > 3 && km < 4);
});

test('createInitialAlertTimeline and appendAlertTimelineStep build ordered escalation steps', () => {
  const initial = createInitialAlertTimeline({
    type: 'sos',
    reportedBy: 'Driver Mahesh',
    locationLabel: 'Baner Road',
    timestamp: '07:25 AM',
  });
  assert.equal(initial.length, 2);
  assert.equal(initial[0].stage, 'reported');
  assert.equal(initial[1].stage, 'notified');

  const updated = appendAlertTimelineStep(initial, {
    stage: 'escalated',
    label: 'Escalated to Emergency Response',
    detail: 'School transport head called driver & nearby clinic.',
    timestamp: '07:27 AM',
    actor: 'School Control Room',
  });
  assert.equal(updated.length, 3);
  assert.equal(updated[2].stage, 'escalated');
});


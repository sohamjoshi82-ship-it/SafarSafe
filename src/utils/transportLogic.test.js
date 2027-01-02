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
  buildAlertAnnouncementText,
  buildFleetRoundTripSavings,
  escapeCsvCell,
  buildAttendanceRosterCsv,
  buildScanHistoryCsv,
  buildArrivalPushPayload,
  evaluateArrivalTrigger,
  getNextActiveStop,
  filterAttendanceRoster,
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

test('buildAlertAnnouncementText produces clear, privacy-safe speech copy for all alert types', () => {
  const accidentMsg = buildAlertAnnouncementText({
    type: 'accident',
    routeCode: 'R-04',
    locationLabel: 'Baner Road',
  });
  assert.match(accidentMsg, /Accident reported on Route R-04/i);
  assert.match(accidentMsg, /TrackIT/i);
  assert.match(accidentMsg, /Baner Road/i);

  const sosMsg = buildAlertAnnouncementText({
    type: 'sos',
    routeCode: 'R-07',
  });
  assert.match(sosMsg, /SOS alert on Route R-07/i);

  const ownChildSick = buildAlertAnnouncementText({
    type: 'sickness',
    routeCode: 'R-04',
    studentName: 'Aarav Sharma',
  });
  assert.match(ownChildSick, /Aarav Sharma is feeling unwell/i);

  const anonSick = buildAlertAnnouncementText({
    type: 'sickness',
    routeCode: 'R-11',
  });
  assert.match(anonSick, /Student sickness reported on Route R-11/i);
  assert.doesNotMatch(anonSick, /Aarav/i);
});

test('buildFleetRoundTripSavings doubles one-way savings and aggregates fleet totals accurately', () => {
  const routes = [
    { id: 'r-04', code: 'R-04', name: 'Baner Corridor' },
    { id: 'r-07', code: 'R-07', name: 'Kothrud Corridor' },
  ];
  const opts = {
    'r-04': {
      originalDistanceKm: 10,
      optimizedDistanceKm: 7.5,
      distanceSavedKm: 2.5,
      fuelSavedLitres: 0.55,
      fuelCostSavedInr: 52,
      co2SavedKg: 1.47,
      efficiencyGainPercent: 25,
      skippedStops: [{ id: 's2' }],
      distanceSource: 'google_roads',
    },
    'r-07': {
      originalDistanceKm: 8,
      optimizedDistanceKm: 8,
      distanceSavedKm: 0,
      fuelSavedLitres: 0,
      fuelCostSavedInr: 0,
      co2SavedKg: 0,
      efficiencyGainPercent: 0,
      skippedStops: [],
      distanceSource: 'estimated',
    },
  };

  const result = buildFleetRoundTripSavings(routes, opts);
  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].originalRoundTripKm, 20);
  assert.equal(result.items[0].optimizedRoundTripKm, 15);
  assert.equal(result.items[0].savedRoundTripKm, 5);
  assert.equal(result.items[0].fuelSavedRoundTripL, 1.1);
  assert.equal(result.items[0].costSavedRoundTripInr, 104);
  assert.equal(result.items[0].co2SavedRoundTripKg, 2.94);

  assert.equal(result.totals.originalRoundTripKm, 36);
  assert.equal(result.totals.optimizedRoundTripKm, 31);
  assert.equal(result.totals.savedRoundTripKm, 5);
  assert.equal(result.totals.skippedStopCount, 1);
  assert.equal(result.totals.efficiencyGainPercent, 13.9);
});

test('escapeCsvCell and CSV builders quote special characters according to RFC-4180', () => {
  assert.equal(escapeCsvCell('plain'), 'plain');
  assert.equal(escapeCsvCell('Baner, Pune'), '"Baner, Pune"');
  assert.equal(escapeCsvCell('Said "Hi"\nNow'), '"Said ""Hi""\nNow"');
  assert.equal(escapeCsvCell(null), '');

  const routes = [{ ...sampleRoute, id: 'r-test', code: 'R-04', stops: [{ id: 's1', name: 'Baner, West' }] }];
  const students = [{ ...makeStudent('stu-1', 's1', 'boarded'), name: 'Aarav "Ace" Sharma', lastScanMethod: 'Fingerprint', lastScanTime: '07:12 AM' }];
  const rosterCsv = buildAttendanceRosterCsv(students, routes);
  const rosterLines = rosterCsv.split('\r\n');
  assert.equal(rosterLines.length, 2);
  assert.match(rosterLines[0], /^Student ID,Student Name,/);
  assert.match(rosterLines[1], /"Aarav ""Ace"" Sharma"/);
  assert.match(rosterLines[1], /"Baner, West"/);

  const historyCsv = buildScanHistoryCsv(
    [
      {
        id: 'ae-1',
        timestamp: '07:12 AM',
        studentId: 'stu-1',
        routeId: 'r-test',
        type: 'boarded',
        method: 'RFID Card',
        stopName: 'Baner, West',
        tagRef: 'RF-stu-1',
        verified: true,
      },
    ],
    students,
    routes
  );
  const historyLines = historyCsv.split('\r\n');
  assert.equal(historyLines.length, 2);
  assert.match(historyLines[1], /RFID Card/);
  assert.match(historyLines[1], /Yes$/);
});

test('buildArrivalPushPayload generates expected copy and metadata for all bus arrival stages', () => {
  const approaching = buildArrivalPushPayload({
    studentName: 'Aarav Sharma',
    routeCode: 'R-04',
    vehicleNumber: 'MH-12-TR-4082',
    stopName: 'Pashan Link Detour',
    etaMinutes: 4,
    stage: 'approaching',
  });
  assert.equal(approaching.accent, 'brand');
  assert.equal(approaching.badge, 'ETA 4 MIN');
  assert.match(approaching.title, /R-04 arriving in 4 min/i);
  assert.match(approaching.body, /Pashan Link Detour/);
  assert.match(approaching.body, /Aarav/);

  const skipped = buildArrivalPushPayload({
    studentName: 'Aarav Sharma',
    routeCode: 'R-04',
    stopName: 'Pashan Link Detour',
    stage: 'approaching',
    isNotGoing: true,
  });
  assert.equal(skipped.badge, 'SKIPPED');
  assert.match(skipped.body, /bypassed today/i);

  const arrived = buildArrivalPushPayload({
    studentName: 'Aarav Sharma',
    routeCode: 'R-04',
    stopName: 'Pashan Link Detour',
    driverName: 'Mahesh Patil',
    stage: 'arrived',
  });
  assert.equal(arrived.accent, 'ok');
  assert.equal(arrived.badge, 'AT STOP');
  assert.match(arrived.body, /Mahesh Patil/);

  const boarded = buildArrivalPushPayload({
    studentName: 'Aarav Sharma',
    routeCode: 'R-04',
    stopName: 'Pashan Link Detour',
    stage: 'boarded',
  });
  assert.equal(boarded.badge, 'BOARDED');
  assert.match(boarded.title, /Aarav boarded safely/i);

  const delayed = buildArrivalPushPayload({
    studentName: 'Aarav Sharma',
    routeCode: 'R-04',
    stopName: 'Pashan Link Detour',
    etaMinutes: 6,
    stage: 'delayed',
  });
  assert.equal(delayed.accent, 'sos');
  assert.equal(delayed.badge, 'DELAYED');
  assert.match(delayed.title, /delayed/i);
});

test('evaluateArrivalTrigger fires approaching, arrived, boarded once and resets on new loop', () => {
  assert.deepEqual(
    evaluateArrivalTrigger({ routeProgress: 0.03, stopProgress: 0.4, etaMinutes: 8, firedStages: ['arrived'] }),
    { stage: null, shouldReset: true }
  );

  assert.deepEqual(
    evaluateArrivalTrigger({ routeProgress: 0.25, stopProgress: 0.4, etaMinutes: 4, attendanceStatus: 'awaiting', firedStages: [] }),
    { stage: 'approaching', shouldReset: false }
  );

  assert.deepEqual(
    evaluateArrivalTrigger({ routeProgress: 0.25, stopProgress: 0.4, etaMinutes: 4, attendanceStatus: 'awaiting', firedStages: ['approaching'] }),
    { stage: null, shouldReset: false }
  );

  assert.deepEqual(
    evaluateArrivalTrigger({ routeProgress: 0.39, stopProgress: 0.4, etaMinutes: 1, attendanceStatus: 'awaiting', firedStages: ['approaching'] }),
    { stage: 'arrived', shouldReset: false }
  );

  assert.deepEqual(
    evaluateArrivalTrigger({ routeProgress: 0.42, stopProgress: 0.4, etaMinutes: 0, attendanceStatus: 'boarded', firedStages: ['approaching', 'arrived'] }),
    { stage: 'boarded', shouldReset: false }
  );

  assert.deepEqual(
    evaluateArrivalTrigger({ routeProgress: 0.39, stopProgress: 0.4, etaMinutes: 1, isNotGoing: true, firedStages: [] }),
    { stage: null, shouldReset: false }
  );
});

test('getNextActiveStop skips absent stops and attaches assigned student checklist counts', () => {
  const students = [
    makeStudent('a', 's1', 'boarded'),
    makeStudent('b', 's2', 'on_leave'),
    makeStudent('c', 's3', 'awaiting'),
  ];
  const opt = optimizeRouteForAttendance(sampleRoute, students);
  const next = getNextActiveStop({ ...sampleRoute, progress: 0.1, speedKmh: 25, segmentTraffic: ['clear'] }, opt, students);

  assert.ok(next);
  assert.ok(next.skippedAhead.includes('Detour Stop'));
  assert.equal(next.totalActiveStops, 3);
  assert.equal(next.assignedStudents.length, 1);
  assert.ok(next.stop.id === 's1' || next.stop.id === 's3');
});

test('filterAttendanceRoster filters accurately by search query, route, and attendance status', () => {
  const routes = [
    { ...sampleRoute, id: 'r-04', code: 'R-04' },
    { ...sampleRoute, id: 'r-07', code: 'R-07' },
  ];
  const students = [
    { ...makeStudent('1', 's1', 'boarded'), name: 'Aarav Sharma', routeId: 'r-04', rfidTag: 'RF-4082-014' },
    { ...makeStudent('2', 's2', 'on_leave'), name: 'Vihaan Mehta', routeId: 'r-04', rfidTag: 'RF-4082-028' },
    { ...makeStudent('3', 's3', 'awaiting'), name: 'Ananya Sharma', routeId: 'r-07', rfidTag: 'RF-2190-009' },
  ];

  assert.equal(filterAttendanceRoster(students, routes, { query: 'sharma' }).length, 2);
  assert.equal(filterAttendanceRoster(students, routes, { query: '4082-028' }).length, 1);
  assert.equal(filterAttendanceRoster(students, routes, { routeId: 'r-07' }).length, 1);
  assert.equal(filterAttendanceRoster(students, routes, { status: 'on_leave' }).length, 1);
  assert.equal(filterAttendanceRoster(students, routes, { query: 'sharma', routeId: 'r-04', status: 'boarded' }).length, 1);
});


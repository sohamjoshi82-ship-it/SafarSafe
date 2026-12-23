export type StakeholderRole = 'parents' | 'schools' | 'drivers';

export type ScanMethod = 'RFID Card' | 'Fingerprint' | 'Face Match' | 'Bluetooth Beacon';

export type TrafficLevel = 'clear' | 'moderate' | 'heavy';

export type AlertType = 'sickness' | 'sos' | 'accident';

export interface RouteStop {
  id: string;
  name: string;
  area: string;
  x: number;
  y: number;
  lat: number;
  lng: number;
  scheduledTime: string;
  isSchool?: boolean;
  geofenceRadius: number;
}

export interface BusRoute {
  id: string;
  code: string;
  name: string;
  schoolName: string;
  vehicleNumber: string;
  vehicleModel: string;
  capacity: number;
  driverId: string;
  stops: RouteStop[];
  segmentTraffic: TrafficLevel[];
  mileageKmPerLitre: number; // fuel efficiency baseline (e.g. 4.5 km/L)
  fuelPricePerLitre: number; // diesel price in INR/L (e.g. ₹95/L)
  progress: number; // 0 to 1 along active optimized path
  speedKmh: number;
  activeStatus: 'en_route' | 'alert' | 'completed';
}

export interface DriverProfile {
  id: string;
  name: string;
  phone: string;
  avatarUrl: string | null;
  licenseNumber: string;
  experienceYears: number;
  rating: number;
}

export interface AttendanceEvent {
  id: string;
  studentId: string;
  routeId: string;
  type: 'boarded' | 'alighted' | 'not_going' | 'restored';
  method: ScanMethod | 'Parent App' | 'School Desk';
  stopName: string;
  timestamp: string;
  verified: boolean;
  tagRef?: string;
}

export interface StudentRecord {
  id: string;
  name: string;
  grade: string;
  section: string;
  parentName: string;
  parentPhone: string;
  routeId: string;
  stopId: string;
  rfidTag: string;
  biometricId: string;
  biometricEnrolled: boolean;
  attendanceStatus: 'awaiting' | 'boarded' | 'alighted' | 'on_leave';
  leaveReason: string | null;
  lastScanTime: string | null;
  lastScanMethod: ScanMethod | null;
  isParentChild: boolean;
}

export interface SafetyAlert {
  id: string;
  type: AlertType;
  routeId: string;
  routeCode: string;
  vehicleNumber: string;
  studentId?: string;
  studentName?: string;
  title: string;
  message: string;
  locationLabel: string;
  lat: number;
  lng: number;
  severity: 'warning' | 'critical';
  reportedBy: string;
  timestamp: string;
  status: 'active' | 'acknowledged' | 'resolved';
  acknowledgedByParent?: boolean;
  resolutionNote?: string;
}

export interface OptimizedStopMeta {
  stop: RouteStop;
  status: 'school' | 'active' | 'skipped';
  orderIndex: number | null; // order in optimized route (null if skipped)
  progress: number; // 0 to 1 along optimized polyline
  activeStudentCount: number;
  absentStudentCount: number;
  studentNames: string[];
}

export interface RouteOptimizationResult {
  routeId: string;
  originalStops: RouteStop[];
  activeStops: RouteStop[];
  skippedStops: RouteStop[];
  stopMeta: OptimizedStopMeta[];
  originalDistanceKm: number;
  optimizedDistanceKm: number;
  distanceSavedKm: number;
  fuelOriginalLitres: number;
  fuelOptimizedLitres: number;
  fuelSavedLitres: number;
  fuelCostSavedInr: number;
  co2SavedKg: number;
  timeSavedMinutes: number;
  efficiencyGainPercent: number;
  isOptimized: boolean;
}

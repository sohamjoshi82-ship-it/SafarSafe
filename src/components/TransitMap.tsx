import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { AlertTriangle, Crosshair, HeartPulse, Navigation, Siren } from 'lucide-react';
import { useTransport } from '../context/TransportContext';
import type { BusRoute, RouteOptimizationResult, RouteStop, SafetyAlert, TrafficLevel } from '../types/transport';
import { interpolateLatLng } from '../utils/transportLogic';
import { SchoolBusIcon } from './SchoolBusProgressBar';

interface TransitMapProps {
  routes: BusRoute[];
  activeRouteId?: string;
  highlightStopId?: string;
  showAllRoutes?: boolean;
  onSelectRoute?: (routeId: string) => void;
  heightClass?: string;
  alerts?: SafetyAlert[];
}

const DEFAULT_CENTER: google.maps.LatLngLiteral = { lat: 18.554, lng: 73.792 };
const ROUTE_CACHE_PREFIX = 'safarsafe_opt_road_v2_';

const TRAFFIC_COLOR: Record<TrafficLevel, string> = {
  clear: '#1D4ED8',
  moderate: '#D97706',
  heavy: '#DC2626',
};

// Session-scoped cache keyed by routeId + active stop IDs so attendance changes re-route cleanly
const roadPathCache: Record<string, google.maps.LatLngLiteral[]> = {};
const failedKeys: Record<string, boolean> = {};
const inFlightRequests: Record<string, Promise<google.maps.LatLngLiteral[] | null> | undefined> = {};

function readCachedPath(cacheKey: string): google.maps.LatLngLiteral[] | null {
  if (roadPathCache[cacheKey]?.length) return roadPathCache[cacheKey];
  try {
    const raw = window.sessionStorage.getItem(`${ROUTE_CACHE_PREFIX}${cacheKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as google.maps.LatLngLiteral[];
    if (Array.isArray(parsed) && parsed.length >= 2) {
      roadPathCache[cacheKey] = parsed;
      return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function writeCachedPath(cacheKey: string, path: google.maps.LatLngLiteral[]): void {
  roadPathCache[cacheKey] = path;
  try {
    window.sessionStorage.setItem(`${ROUTE_CACHE_PREFIX}${cacheKey}`, JSON.stringify(path));
  } catch {
    // Ignore storage quota errors
  }
}

function isQuotaError(err: unknown): boolean {
  const msg = String(err ?? '');
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('429')
  );
}

function splitPathBySegments(
  path: google.maps.LatLngLiteral[],
  segmentCount: number
): google.maps.LatLngLiteral[][] {
  if (path.length < 2 || segmentCount <= 1) return [path];
  const chunks: google.maps.LatLngLiteral[][] = [];
  const totalEdges = path.length - 1;
  for (let i = 0; i < segmentCount; i++) {
    const startIdx = Math.floor((i * totalEdges) / segmentCount);
    const endIdx = i === segmentCount - 1 ? totalEdges : Math.floor(((i + 1) * totalEdges) / segmentCount);
    const slice = path.slice(startIdx, Math.max(startIdx + 1, endIdx) + 1);
    if (slice.length >= 2) chunks.push(slice);
  }
  return chunks.length > 0 ? chunks : [path];
}

function formatCompassLabel(headingDeg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round((((headingDeg % 360) + 360) % 360) / 45) % 8];
}

function stopsToPath(stops: RouteStop[]): google.maps.LatLngLiteral[] {
  return stops.map((s) => ({ lat: s.lat, lng: s.lng }));
}

interface RouteOverlayLayerProps {
  visibleRoutes: BusRoute[];
  activeRouteId?: string;
  highlightStopId?: string;
  showAllRoutes: boolean;
  optimizations: Record<string, RouteOptimizationResult>;
  resolvedPaths: Record<string, google.maps.LatLngLiteral[]>;
  onSelectRouteRef: React.MutableRefObject<((routeId: string) => void) | undefined>;
}

const RouteOverlayLayer: React.FC<RouteOverlayLayerProps> = ({
  visibleRoutes,
  activeRouteId,
  highlightStopId,
  showAllRoutes,
  optimizations,
  resolvedPaths,
  onSelectRouteRef,
}) => {
  const map = useMap();
  const coreLib = useMapsLibrary('core');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const circlesRef = useRef<google.maps.Circle[]>([]);
  const lastFitKeyRef = useRef<string>('');

  useEffect(() => {
    if (!map) return;

    for (const pl of polylinesRef.current) pl.setMap(null);
    for (const ci of circlesRef.current) ci.setMap(null);
    polylinesRef.current = [];
    circlesRef.current = [];

    const nextPolylines: google.maps.Polyline[] = [];
    const nextCircles: google.maps.Circle[] = [];

    for (const route of visibleRoutes) {
      const opt = optimizations[route.id];
      const isPrimary = !showAllRoutes || route.id === activeRouteId;
      const activeStops = opt?.activeStops ?? route.stops;
      const activeKey = `${route.id}:${activeStops.map((s) => s.id).join(',')}`;
      const originalKey = `${route.id}:${route.stops.map((s) => s.id).join(',')}`;

      const optimizedPath =
        resolvedPaths[activeKey] ?? (activeStops.length >= 2 ? stopsToPath(activeStops) : stopsToPath(route.stops));

      // When a student is absent and a stop is skipped, draw the bypassed original route as a faint dashed line
      if (opt?.isOptimized) {
        const origPath = resolvedPaths[originalKey] ?? stopsToPath(route.stops);
        const ghostLine = new google.maps.Polyline({
          path: origPath,
          geodesic: true,
          strokeOpacity: 0,
          icons: [
            {
              icon: {
                path: 'M 0,-1 0,1',
                strokeOpacity: isPrimary ? 0.65 : 0.4,
                strokeColor: '#64748B',
                scale: 2.5,
              },
              offset: '0',
              repeat: '12px',
            },
          ],
          clickable: false,
          zIndex: 1,
          map,
        });
        nextPolylines.push(ghostLine);
      }

      // White casing under active fuel-optimized corridor
      const casing = new google.maps.Polyline({
        path: optimizedPath,
        geodesic: true,
        strokeColor: '#FFFFFF',
        strokeOpacity: isPrimary ? 0.96 : 0.78,
        strokeWeight: isPrimary ? 9 : 6.5,
        zIndex: isPrimary ? 4 : 2,
        clickable: Boolean(onSelectRouteRef.current),
        map,
      });
      if (onSelectRouteRef.current) {
        casing.addListener('click', () => onSelectRouteRef.current?.(route.id));
      }
      nextPolylines.push(casing);

      // Traffic-colored active road segments
      const segCount = Math.max(1, route.segmentTraffic.length);
      const chunks = splitPathBySegments(optimizedPath, segCount);
      chunks.forEach((segPath, idx) => {
        const traffic = route.segmentTraffic[idx] ?? 'clear';
        const color =
          route.activeStatus === 'alert'
            ? '#DC2626'
            : isPrimary
              ? TRAFFIC_COLOR[traffic]
              : '#3B82F6';
        const segLine = new google.maps.Polyline({
          path: segPath,
          geodesic: true,
          strokeColor: color,
          strokeOpacity: isPrimary ? 0.94 : 0.75,
          strokeWeight: isPrimary ? 5 : 3.5,
          zIndex: isPrimary ? 5 : 3,
          clickable: Boolean(onSelectRouteRef.current),
          map,
        });
        if (onSelectRouteRef.current) {
          segLine.addListener('click', () => onSelectRouteRef.current?.(route.id));
        }
        nextPolylines.push(segLine);
      });

      // Geofence circles around DPS Campus gate and target student stop
      for (const stop of route.stops) {
        const isTarget = stop.id === highlightStopId;
        if (!stop.isSchool && !isTarget) continue;
        const isSkipped = opt?.skippedStops.some((s) => s.id === stop.id);

        const circle = new google.maps.Circle({
          center: { lat: stop.lat, lng: stop.lng },
          radius: stop.isSchool ? 270 : 185,
          fillColor: stop.isSchool ? '#1D4ED8' : isSkipped ? '#94A3B8' : '#F59E0B',
          fillOpacity: isSkipped ? 0.08 : 0.14,
          strokeColor: stop.isSchool ? '#1D4ED8' : isSkipped ? '#94A3B8' : '#D97706',
          strokeOpacity: 0.7,
          strokeWeight: 1.5,
          clickable: false,
          zIndex: 2,
          map,
        });
        nextCircles.push(circle);
      }
    }

    polylinesRef.current = nextPolylines;
    circlesRef.current = nextCircles;

    return () => {
      for (const pl of polylinesRef.current) pl.setMap(null);
      for (const ci of circlesRef.current) ci.setMap(null);
      polylinesRef.current = [];
      circlesRef.current = [];
    };
  }, [map, visibleRoutes, activeRouteId, highlightStopId, showAllRoutes, optimizations, resolvedPaths, onSelectRouteRef]);

  const fitKey = `${showAllRoutes ? 'all' : 'single'}|${activeRouteId ?? ''}|${visibleRoutes.map((r) => r.id).join(',')}`;
  useEffect(() => {
    if (!map || !coreLib || visibleRoutes.length === 0) return;
    if (lastFitKeyRef.current === fitKey) return;

    const bounds = new coreLib.LatLngBounds();
    let count = 0;
    for (const route of visibleRoutes) {
      for (const stop of route.stops) {
        bounds.extend({ lat: stop.lat, lng: stop.lng });
        count++;
      }
    }
    if (count > 0) {
      map.fitBounds(bounds, showAllRoutes ? { top: 44, right: 28, bottom: 28, left: 28 } : { top: 46, right: 38, bottom: 44, left: 38 });
      lastFitKeyRef.current = fitKey;
    }
  }, [map, coreLib, fitKey, visibleRoutes, showAllRoutes]);

  return null;
};

interface MapViewportControlsProps {
  focusPosition: google.maps.LatLngLiteral | null;
  visibleRoutes: BusRoute[];
  activeRouteCode?: string;
}

const MapViewportControls: React.FC<MapViewportControlsProps> = ({
  focusPosition,
  visibleRoutes,
  activeRouteCode,
}) => {
  const map = useMap();
  const coreLib = useMapsLibrary('core');

  const handleRecenter = useCallback(() => {
    if (!map) return;
    if (focusPosition) {
      map.panTo(focusPosition);
      if ((map.getZoom() ?? 12) < 13) map.setZoom(14);
      return;
    }
    if (!coreLib) return;
    const bounds = new coreLib.LatLngBounds();
    visibleRoutes.forEach((route) => route.stops.forEach((st) => bounds.extend({ lat: st.lat, lng: st.lng })));
    map.fitBounds(bounds, { top: 44, right: 28, bottom: 28, left: 28 });
  }, [map, coreLib, focusPosition, visibleRoutes]);

  return (
    <button
      type="button"
      onClick={handleRecenter}
      className="inline-flex items-center gap-1.5 bg-white/95 hover:bg-[#EFF6FF] backdrop-blur-sm border border-[#DCE7F7] rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-[#0F2957] shadow-sm transition-colors"
    >
      <Crosshair className="w-3.5 h-3.5 text-[#1D4ED8]" />
      {activeRouteCode ? `Follow ${activeRouteCode}` : 'Fit Fleet'}
    </button>
  );
};

interface RoadPathLoaderProps {
  descriptors: Array<{ cacheKey: string; stops: RouteStop[] }>;
  onPathsLoaded: (updates: Record<string, google.maps.LatLngLiteral[]>) => void;
}

const RoadPathLoader: React.FC<RoadPathLoaderProps> = ({ descriptors, onPathsLoaded }) => {
  const routesLib = useMapsLibrary('routes');
  const onPathsLoadedRef = useRef(onPathsLoaded);
  onPathsLoadedRef.current = onPathsLoaded;

  const descriptorKey = descriptors.map((d) => d.cacheKey).join('|');

  useEffect(() => {
    if (!routesLib || descriptors.length === 0) return;

    let cancelled = false;
    const cachedUpdates: Record<string, google.maps.LatLngLiteral[]> = {};
    const toFetch = descriptors.filter((desc) => {
      if (desc.stops.length < 2) return false;
      const cached = readCachedPath(desc.cacheKey);
      if (cached) {
        cachedUpdates[desc.cacheKey] = cached;
        return false;
      }
      return !failedKeys[desc.cacheKey];
    });

    if (Object.keys(cachedUpdates).length > 0) {
      onPathsLoadedRef.current(cachedUpdates);
    }

    for (const desc of toFetch) {
      let reqPromise = inFlightRequests[desc.cacheKey];
      if (!reqPromise) {
        const origin = { lat: desc.stops[0].lat, lng: desc.stops[0].lng };
        const destination = { lat: desc.stops[desc.stops.length - 1].lat, lng: desc.stops[desc.stops.length - 1].lng };
        const intermediates = desc.stops.slice(1, -1).map((st) => ({
          location: { lat: st.lat, lng: st.lng },
        }));

        const request: google.maps.routes.ComputeRoutesRequest = {
          origin,
          destination,
          intermediates,
          travelMode: 'DRIVING',
          fields: ['path'],
          language: 'en',
          region: 'IN',
          internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
        };

        reqPromise = routesLib.Route.computeRoutes(request)
          .then(({ routes: computed }) => {
            const rawPath = computed?.[0]?.path;
            if (!rawPath || rawPath.length < 2) {
              failedKeys[desc.cacheKey] = true;
              return null;
            }
            const normalized: google.maps.LatLngLiteral[] = rawPath.map((p) => {
              const maybe = p as unknown as {
                lat: number | (() => number);
                lng: number | (() => number);
              };
              return {
                lat: typeof maybe.lat === 'function' ? maybe.lat() : Number(maybe.lat),
                lng: typeof maybe.lng === 'function' ? maybe.lng() : Number(maybe.lng),
              };
            });
            writeCachedPath(desc.cacheKey, normalized);
            return normalized;
          })
          .catch((err) => {
            failedKeys[desc.cacheKey] = true;
            if (isQuotaError(err)) {
              window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
            }
            return null;
          })
          .finally(() => {
            delete inFlightRequests[desc.cacheKey];
          });

        inFlightRequests[desc.cacheKey] = reqPromise;
      }

      void reqPromise.then((path) => {
        if (!cancelled && path && path.length >= 2) {
          onPathsLoadedRef.current({ [desc.cacheKey]: path });
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [routesLib, descriptorKey]);

  return null;
};

export const TransitMap: React.FC<TransitMapProps> = ({
  routes,
  activeRouteId,
  highlightStopId,
  showAllRoutes = false,
  onSelectRoute,
  heightClass = 'h-[380px] sm:h-[430px]',
  alerts = [],
}) => {
  const { simulationRunning, optimizations } = useTransport();
  const [selectedStop, setSelectedStop] = useState<{
    stop: RouteStop;
    routeCode: string;
    skipped: boolean;
    studentNames: string[];
  } | null>(null);
  const [resolvedPaths, setResolvedPaths] = useState<Record<string, google.maps.LatLngLiteral[]>>({});

  const onSelectRouteRef = useRef(onSelectRoute);
  onSelectRouteRef.current = onSelectRoute;

  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  const handlePathsLoaded = useCallback((updates: Record<string, google.maps.LatLngLiteral[]>) => {
    setResolvedPaths((prev) => ({ ...prev, ...updates }));
  }, []);

  const visibleRoutes = useMemo(
    () => (showAllRoutes ? routes : routes.filter((r) => r.id === activeRouteId)),
    [routes, showAllRoutes, activeRouteId]
  );

  // Build route road-fetch descriptors for BOTH active (optimized) stop sequences and original baseline if optimized
  const descriptors = useMemo(() => {
    const list: Array<{ cacheKey: string; stops: RouteStop[] }> = [];
    for (const route of visibleRoutes) {
      const opt = optimizations[route.id];
      const activeStops = opt?.activeStops ?? route.stops;
      if (activeStops.length >= 2) {
        list.push({
          cacheKey: `${route.id}:${activeStops.map((s) => s.id).join(',')}`,
          stops: activeStops,
        });
      }
      if (opt?.isOptimized && route.stops.length >= 2) {
        list.push({
          cacheKey: `${route.id}:${route.stops.map((s) => s.id).join(',')}`,
          stops: route.stops,
        });
      }
    }
    return list;
  }, [visibleRoutes, optimizations]);

  const busPositions = useMemo(() => {
    const byId: Record<string, { lat: number; lng: number; headingDeg: number }> = {};
    for (const route of visibleRoutes) {
      const opt = optimizations[route.id];
      const activeStops = opt?.activeStops ?? route.stops;
      const activeKey = `${route.id}:${activeStops.map((s) => s.id).join(',')}`;
      const path = resolvedPaths[activeKey] ?? (activeStops.length >= 2 ? stopsToPath(activeStops) : stopsToPath(route.stops));
      const geo = interpolateLatLng(path, route.progress);
      byId[route.id] = { lat: geo.lat, lng: geo.lng, headingDeg: geo.headingDeg };
    }
    return byId;
  }, [visibleRoutes, optimizations, resolvedPaths]);

  const activeAlerts = useMemo(
    () => alerts.filter((a) => a.status !== 'resolved' && visibleRoutes.some((r) => r.id === a.routeId)),
    [alerts, visibleRoutes]
  );

  if (!mapsApiKey) {
    return (
      <div className={`w-full ${heightClass} flex items-center justify-center bg-[#F0F6FE] border border-[#DCE7F7] rounded-xl text-sm text-[#334E7B] px-6 text-center`}>
        Add <span className="font-mono mx-1">VITE_GOOGLE_MAPS_API_KEY</span> to enable live Google Maps route optimization.
      </div>
    );
  }

  const primaryRoute = visibleRoutes.find((r) => r.id === activeRouteId) ?? visibleRoutes[0] ?? null;
  const primaryBusPos = primaryRoute ? busPositions[primaryRoute.id] : null;
  const primaryOpt = primaryRoute ? optimizations[primaryRoute.id] : null;
  const anyOptimized = visibleRoutes.some((r) => optimizations[r.id]?.isOptimized);

  return (
    <div
      className={`flex flex-col w-full ${heightClass} min-h-[320px] bg-white rounded-xl overflow-hidden border border-[#DCE7F7] select-none`}
      data-testid="transit-map"
    >
      <div className="relative flex-1 min-h-[260px] bg-[#E8F1FC]">
        <div className="absolute inset-0">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            defaultCenter={DEFAULT_CENTER}
            defaultZoom={12}
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={false}
            fullscreenControl={true}
            clickableIcons={false}
            style={{ width: '100%', height: '100%' }}
          >
            <RoadPathLoader descriptors={descriptors} onPathsLoaded={handlePathsLoaded} />

            <RouteOverlayLayer
              visibleRoutes={visibleRoutes}
              activeRouteId={activeRouteId}
              highlightStopId={highlightStopId}
              showAllRoutes={showAllRoutes}
              optimizations={optimizations}
              resolvedPaths={resolvedPaths}
              onSelectRouteRef={onSelectRouteRef}
            />

            <div className="absolute top-3 right-14 z-10">
              <MapViewportControls
                focusPosition={!showAllRoutes && primaryBusPos ? { lat: primaryBusPos.lat, lng: primaryBusPos.lng } : null}
                visibleRoutes={visibleRoutes}
                activeRouteCode={!showAllRoutes ? primaryRoute?.code : undefined}
              />
            </div>

            {/* Stop Markers: School, Active, Target, and Skipped (Absent Student) */}
            {visibleRoutes.map((route, routeIdx) => {
              const opt = optimizations[route.id];
              return route.stops.map((stop) => {
                if (stop.isSchool && showAllRoutes && routeIdx > 0) return null;
                const meta = opt?.stopMeta.find((m) => m.stop.id === stop.id);
                const isSkipped = meta?.status === 'skipped';
                const isTarget = stop.id === highlightStopId;
                const showBadge = stop.isSchool || isTarget || isSkipped;

                return (
                  <AdvancedMarker
                    key={stop.id}
                    position={{ lat: stop.lat, lng: stop.lng }}
                    title={`${stop.name}${isSkipped ? ' (Skipped — student not going)' : ''}`}
                    zIndex={stop.isSchool ? 25 : isTarget ? 22 : isSkipped ? 16 : 12}
                    onClick={() =>
                      setSelectedStop({
                        stop,
                        routeCode: route.code,
                        skipped: Boolean(isSkipped),
                        studentNames: meta?.studentNames ?? [],
                      })
                    }
                  >
                    <div className="flex flex-col items-center cursor-pointer group">
                      {showBadge && (
                        <div
                          className={`mb-1 px-2 py-0.5 rounded-md text-[10px] font-bold shadow-sm border whitespace-nowrap ${
                            stop.isSchool
                              ? 'bg-[#1D4ED8] text-white border-[#1E40AF]'
                              : isSkipped
                                ? 'bg-slate-100 text-slate-600 border-slate-400 border-dashed line-through'
                                : 'bg-[#FFFBEB] text-[#92400E] border-[#F59E0B]'
                          }`}
                        >
                          {stop.isSchool ? 'DPS Campus' : isSkipped ? `Skipped · ${stop.name.split(' ')[0]}` : stop.name}
                        </div>
                      )}
                      <div
                        className={`rounded-full border-2 shadow-md transition-transform group-hover:scale-125 ${
                          stop.isSchool
                            ? 'w-4 h-4 bg-[#1D4ED8] border-white'
                            : isSkipped
                              ? 'w-3.5 h-3.5 bg-slate-200 border-slate-500 border-dashed'
                              : isTarget
                                ? 'w-4 h-4 bg-[#F59E0B] border-white ring-4 ring-[#F59E0B]/30'
                                : 'w-2.5 h-2.5 bg-white border-[#1E40AF]'
                        }`}
                      />
                    </div>
                  </AdvancedMarker>
                );
              });
            })}

            {/* Active Safety Alert Pins (Sickness / SOS / Accident) */}
            {activeAlerts.map((alert) => (
              <AdvancedMarker
                key={alert.id}
                position={{ lat: alert.lat, lng: alert.lng }}
                title={alert.title}
                zIndex={60}
              >
                <div
                  className={`flex items-center gap-1 px-2 py-1 rounded-full text-white text-[10px] font-bold shadow-lg border-2 border-white ${
                    alert.type === 'sickness' ? 'bg-amber-600' : 'bg-red-600'
                  }`}
                >
                  {alert.type === 'sickness' ? (
                    <HeartPulse className="w-3 h-3" />
                  ) : alert.type === 'accident' ? (
                    <AlertTriangle className="w-3 h-3" />
                  ) : (
                    <Siren className="w-3 h-3" />
                  )}
                  <span className="uppercase">{alert.type}</span>
                </div>
              </AdvancedMarker>
            ))}

            {/* Animated Travelling School Bus Markers */}
            {visibleRoutes.map((route) => {
              const busPos = busPositions[route.id];
              if (!busPos) return null;
              const isSelected = !showAllRoutes || route.id === activeRouteId;
              const isAlert = route.activeStatus === 'alert';
              return (
                <AdvancedMarker
                  key={`bus-${route.id}`}
                  position={{ lat: busPos.lat, lng: busPos.lng }}
                  title={`${route.code} · ${route.vehicleNumber}`}
                  zIndex={isSelected ? 50 : 35}
                  onClick={() => onSelectRoute?.(route.id)}
                >
                  <div
                    className={`flex flex-col items-center cursor-pointer transition-transform duration-300 ${
                      isSelected ? 'scale-105' : 'scale-95 opacity-90 hover:opacity-100'
                    }`}
                  >
                    <div
                      className={`mb-0.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[10px] font-bold text-white shadow-md ${
                        isAlert ? 'bg-[#DC2626]' : 'bg-[#0F2957]'
                      }`}
                    >
                      <span>{route.code}</span>
                      <span className="opacity-75 font-normal">{formatCompassLabel(busPos.headingDeg)}</span>
                    </div>
                    <div
                      className={`rounded-full px-1.5 py-0.5 bg-white/95 border-2 shadow-lg flex items-center justify-center ${
                        isAlert
                          ? 'border-[#DC2626] ring-4 ring-[#DC2626]/20'
                          : isSelected
                            ? 'border-[#1D4ED8] ring-4 ring-[#1D4ED8]/20'
                            : 'border-[#3B82F6]'
                      }`}
                    >
                      <SchoolBusIcon size="sm" moving={simulationRunning && !isAlert} delayed={isAlert} />
                    </div>
                  </div>
                </AdvancedMarker>
              );
            })}

            {selectedStop && (
              <InfoWindow
                position={{ lat: selectedStop.stop.lat, lng: selectedStop.stop.lng }}
                onCloseClick={() => setSelectedStop(null)}
                pixelOffset={[0, -18]}
              >
                <div className="text-xs text-[#0F2957] min-w-[175px] p-0.5">
                  <div className="font-semibold text-[#0F2957]">{selectedStop.stop.name}</div>
                  <div className="text-[#5B7399] mt-0.5">
                    {selectedStop.stop.area} · Route {selectedStop.routeCode}
                  </div>
                  {selectedStop.skipped ? (
                    <div className="mt-1 font-semibold text-slate-600">
                      Skipped today — student marked not going
                    </div>
                  ) : (
                    <div className="mt-1 font-mono text-[11px] font-medium text-[#1D4ED8] tabular-nums">
                      Scheduled {selectedStop.stop.scheduledTime}
                    </div>
                  )}
                  {selectedStop.studentNames.length > 0 && (
                    <div className="mt-1 text-[11px] text-[#334E7B]">
                      Students: {selectedStop.studentNames.join(', ')}
                    </div>
                  )}
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        </div>

        {/* Live GPS + Optimization Status Chip */}
        {primaryRoute && primaryBusPos && (
          <div className="pointer-events-none absolute top-3 left-3 z-10 inline-flex items-center gap-2 bg-white/95 backdrop-blur-sm border border-[#DCE7F7] rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-[#0F2957] shadow-sm">
            <Navigation
              className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0"
              style={{ transform: `rotate(${Math.round(primaryBusPos.headingDeg)}deg)` }}
            />
            <span className="font-mono font-semibold tabular-nums">
              {primaryBusPos.lat.toFixed(4)}°N, {primaryBusPos.lng.toFixed(4)}°E
            </span>
            {primaryOpt?.isOptimized && (
              <span className="hidden sm:inline text-emerald-700 font-semibold">
                · -{primaryOpt.distanceSavedKm.toFixed(1)} km fuel path
              </span>
            )}
          </div>
        )}
      </div>

      {/* Bottom Legend Strip (keeps Google Maps logo 100% unobstructed) */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F8FBFF] border-t border-[#DCE7F7] px-3 py-1.5 text-[11px] font-medium text-[#0F2957] shrink-0">
        <div className="flex flex-wrap items-center gap-3.5">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-1 rounded-full bg-[#1D4ED8]" />
            Optimized Path
          </span>
          {anyOptimized && (
            <span className="flex items-center gap-1.5 text-slate-600">
              <span className="w-4 border-t-2 border-dashed border-slate-500" />
              Skipped Detour
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full border border-dashed border-[#1D4ED8] bg-[#1D4ED8]/15" />
            Geofence
          </span>
        </div>
        {primaryRoute && primaryOpt && (
          <span className="hidden sm:inline text-[#5B7399] tabular-nums">
            {showAllRoutes
              ? `${visibleRoutes.length} routes live`
              : `${primaryRoute.code} · ${primaryOpt.activeStops.length} active stops`}
          </span>
        )}
      </div>
    </div>
  );
};

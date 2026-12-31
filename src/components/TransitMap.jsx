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
import { computePolylineDistanceKm, interpolateLatLng } from '../utils/transportLogic';
import { SchoolBusIcon } from './SchoolBusProgressBar';

const DEFAULT_CENTER = { lat: 18.554, lng: 73.792 };
const ROUTE_CACHE_PREFIX = 'trackit_opt_road_v1_';

const TRAFFIC_COLOR = {
  clear: '#FFD21F',
  moderate: '#FB923C',
  heavy: '#F04444',
};

const roadPathCache = {};
const failedKeys = {};
const inFlightRequests = {};

function readCachedPath(cacheKey) {
  if (roadPathCache[cacheKey]?.length) return roadPathCache[cacheKey];
  try {
    const raw = window.sessionStorage.getItem(`${ROUTE_CACHE_PREFIX}${cacheKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length >= 2) {
      roadPathCache[cacheKey] = parsed;
      return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function writeCachedPath(cacheKey, path) {
  roadPathCache[cacheKey] = path;
  try {
    window.sessionStorage.setItem(`${ROUTE_CACHE_PREFIX}${cacheKey}`, JSON.stringify(path));
  } catch {
    // Ignore storage quota errors
  }
}

function isQuotaError(err) {
  const msg = String(err ?? '');
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('429')
  );
}

function splitPathBySegments(path, segmentCount) {
  if (path.length < 2 || segmentCount <= 1) return [path];
  const chunks = [];
  const totalEdges = path.length - 1;
  for (let i = 0; i < segmentCount; i++) {
    const startIdx = Math.floor((i * totalEdges) / segmentCount);
    const endIdx = i === segmentCount - 1 ? totalEdges : Math.floor(((i + 1) * totalEdges) / segmentCount);
    const slice = path.slice(startIdx, Math.max(startIdx + 1, endIdx) + 1);
    if (slice.length >= 2) chunks.push(slice);
  }
  return chunks.length > 0 ? chunks : [path];
}

function formatCompassLabel(headingDeg) {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round((((headingDeg % 360) + 360) % 360) / 45) % 8];
}

function stopsToPath(stops) {
  return stops.map((s) => ({ lat: s.lat, lng: s.lng }));
}

const RouteOverlayLayer = ({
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
  const polylinesRef = useRef([]);
  const circlesRef = useRef([]);
  const lastFitKeyRef = useRef('');

  useEffect(() => {
    if (!map) return;

    for (const pl of polylinesRef.current) pl.setMap(null);
    for (const ci of circlesRef.current) ci.setMap(null);
    polylinesRef.current = [];
    circlesRef.current = [];

    const nextPolylines = [];
    const nextCircles = [];

    for (const route of visibleRoutes) {
      const opt = optimizations[route.id];
      const isPrimary = !showAllRoutes || route.id === activeRouteId;
      const activeStops = opt?.activeStops ?? route.stops;
      const activeKey = `${route.id}:${activeStops.map((s) => s.id).join(',')}`;
      const originalKey = `${route.id}:${route.stops.map((s) => s.id).join(',')}`;

      const optimizedPath =
        resolvedPaths[activeKey] ?? (activeStops.length >= 2 ? stopsToPath(activeStops) : stopsToPath(route.stops));

      if (opt?.isOptimized) {
        const origPath = resolvedPaths[originalKey] ?? stopsToPath(route.stops);
        const ghostLine = new window.google.maps.Polyline({
          path: origPath,
          geodesic: true,
          strokeOpacity: 0,
          icons: [
            {
              icon: {
                path: 'M 0,-1 0,1',
                strokeOpacity: isPrimary ? 0.65 : 0.4,
                strokeColor: '#9A9FA3',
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

      const casing = new window.google.maps.Polyline({
        path: optimizedPath,
        geodesic: true,
        strokeColor: '#080A0C',
        strokeOpacity: isPrimary ? 0.92 : 0.72,
        strokeWeight: isPrimary ? 9 : 6.5,
        zIndex: isPrimary ? 4 : 2,
        clickable: Boolean(onSelectRouteRef.current),
        map,
      });
      if (onSelectRouteRef.current) {
        casing.addListener('click', () => onSelectRouteRef.current?.(route.id));
      }
      nextPolylines.push(casing);

      const segCount = Math.max(1, route.segmentTraffic.length);
      const chunks = splitPathBySegments(optimizedPath, segCount);
      chunks.forEach((segPath, idx) => {
        const traffic = route.segmentTraffic[idx] ?? 'clear';
        const color =
          route.activeStatus === 'alert'
            ? '#F04444'
            : isPrimary
              ? TRAFFIC_COLOR[traffic]
              : '#9A9FA3';
        const segLine = new window.google.maps.Polyline({
          path: segPath,
          geodesic: true,
          strokeColor: color,
          strokeOpacity: isPrimary ? 0.96 : 0.75,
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

      for (const stop of route.stops) {
        const isTarget = stop.id === highlightStopId;
        if (!stop.isSchool && !isTarget) continue;
        const isSkipped = opt?.skippedStops.some((s) => s.id === stop.id);

        const circle = new window.google.maps.Circle({
          center: { lat: stop.lat, lng: stop.lng },
          radius: stop.isSchool ? 270 : 185,
          fillColor: stop.isSchool ? '#FFD21F' : isSkipped ? '#9A9FA3' : '#FFD21F',
          fillOpacity: isSkipped ? 0.08 : 0.16,
          strokeColor: stop.isSchool ? '#FFD21F' : isSkipped ? '#9A9FA3' : '#FFD21F',
          strokeOpacity: 0.75,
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

const MapViewportControls = ({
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
      className="inline-flex items-center gap-1.5 bg-[#111416]/94 hover:bg-[#252A2E] border border-[#2C3237] rounded-lg px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wide text-[#F5F5F2] shadow-md transition-colors"
    >
      <Crosshair className="w-3.5 h-3.5 text-[#FFD21F]" />
      {activeRouteCode ? `Follow ${activeRouteCode}` : 'Fit Fleet'}
    </button>
  );
};

const RoadPathLoader = ({ descriptors, onPathsLoaded }) => {
  const routesLib = useMapsLibrary('routes');
  const onPathsLoadedRef = useRef(onPathsLoaded);
  onPathsLoadedRef.current = onPathsLoaded;

  const descriptorKey = descriptors.map((d) => d.cacheKey).join('|');

  useEffect(() => {
    if (!routesLib || descriptors.length === 0) return;

    let cancelled = false;
    const cachedUpdates = {};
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

        const request = {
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
            const normalized = rawPath.map((p) => ({
              lat: typeof p.lat === 'function' ? p.lat() : Number(p.lat),
              lng: typeof p.lng === 'function' ? p.lng() : Number(p.lng),
            }));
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

export const TransitMap = ({
  routes,
  activeRouteId,
  highlightStopId,
  showAllRoutes = false,
  onSelectRoute,
  heightClass = 'h-[380px] sm:h-[430px]',
  alerts = [],
}) => {
  const { simulationRunning, optimizations, reportMeasuredRoadDistances } = useTransport();
  const [selectedStop, setSelectedStop] = useState(null);
  const [resolvedPaths, setResolvedPaths] = useState({});

  const onSelectRouteRef = useRef(onSelectRoute);
  onSelectRouteRef.current = onSelectRoute;

  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

  const handlePathsLoaded = useCallback(
    (updates) => {
      setResolvedPaths((prev) => ({ ...prev, ...updates }));
      const distanceUpdates = {};
      for (const [key, path] of Object.entries(updates)) {
        const km = computePolylineDistanceKm(path);
        if (km > 0) distanceUpdates[key] = km;
      }
      if (Object.keys(distanceUpdates).length > 0) {
        reportMeasuredRoadDistances(distanceUpdates);
      }
    },
    [reportMeasuredRoadDistances]
  );

  const visibleRoutes = useMemo(
    () => (showAllRoutes ? routes : routes.filter((r) => r.id === activeRouteId)),
    [routes, showAllRoutes, activeRouteId]
  );

  const descriptors = useMemo(() => {
    const list = [];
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
    const byId = {};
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
      <div className={`w-full ${heightClass} flex items-center justify-center bg-[#111416] border border-[#2C3237] rounded-xl text-sm text-[#9A9FA3] px-6 text-center`}>
        Add <span className="font-mono text-[#FFD21F] mx-1">VITE_GOOGLE_MAPS_API_KEY</span> to enable live Google Maps route optimization.
      </div>
    );
  }

  const primaryRoute = visibleRoutes.find((r) => r.id === activeRouteId) ?? visibleRoutes[0] ?? null;
  const primaryBusPos = primaryRoute ? busPositions[primaryRoute.id] : null;
  const primaryOpt = primaryRoute ? optimizations[primaryRoute.id] : null;
  const anyOptimized = visibleRoutes.some((r) => optimizations[r.id]?.isOptimized);

  return (
    <div
      className={`flex flex-col w-full ${heightClass} min-h-[320px] bg-[#1B1F22] rounded-xl overflow-hidden border border-[#2C3237] select-none`}
      data-testid="transit-map"
    >
      <div className="relative flex-1 min-h-[260px] bg-[#111416]">
        <div className="absolute inset-0">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            colorScheme="DARK"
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
                          className={`mb-1 px-2 py-0.5 rounded-md font-mono text-[10px] font-bold shadow-md border whitespace-nowrap ${
                            stop.isSchool
                              ? 'bg-[#FFD21F] text-[#080A0C] border-[#080A0C]'
                              : isSkipped
                                ? 'bg-[#1B1F22] text-[#9A9FA3] border-[#9A9FA3] border-dashed line-through'
                                : 'bg-[#111416] text-[#FFD21F] border-[#FFD21F]'
                          }`}
                        >
                          {stop.isSchool ? 'DPS Campus' : isSkipped ? `Skipped · ${stop.name.split(' ')[0]}` : stop.name}
                        </div>
                      )}
                      <div
                        className={`rounded-full border-2 shadow-md transition-transform group-hover:scale-125 ${
                          stop.isSchool
                            ? 'w-4 h-4 bg-[#FFD21F] border-[#080A0C]'
                            : isSkipped
                              ? 'w-3.5 h-3.5 bg-[#1B1F22] border-[#9A9FA3] border-dashed'
                              : isTarget
                                ? 'w-4 h-4 bg-[#FFD21F] border-[#080A0C] ring-4 ring-[#FFD21F]/35'
                                : 'w-2.5 h-2.5 bg-[#111416] border-[#FFD21F]'
                        }`}
                      />
                    </div>
                  </AdvancedMarker>
                );
              });
            })}

            {activeAlerts.map((alert) => (
              <AdvancedMarker
                key={alert.id}
                position={{ lat: alert.lat, lng: alert.lng }}
                title={alert.title}
                zIndex={60}
              >
                <div
                  className={`flex items-center gap-1 px-2 py-1 rounded-full font-mono text-[10px] font-bold shadow-lg border-2 ${
                    alert.type === 'sickness'
                      ? 'bg-[#FFD21F] text-[#080A0C] border-[#080A0C]'
                      : 'bg-[#F04444] text-[#F5F5F2] border-[#080A0C]'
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
                      className={`mb-0.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[10px] font-bold shadow-md ${
                        isAlert ? 'bg-[#F04444] text-white' : 'bg-[#080A0C] text-[#FFD21F] border border-[#2C3237]'
                      }`}
                    >
                      <span>{route.code}</span>
                      <span className="opacity-75 font-normal">{formatCompassLabel(busPos.headingDeg)}</span>
                    </div>
                    <div
                      className={`rounded-full px-1.5 py-0.5 bg-[#111416]/95 border-2 shadow-lg flex items-center justify-center ${
                        isAlert
                          ? 'border-[#F04444] ring-4 ring-[#F04444]/25'
                          : isSelected
                            ? 'border-[#FFD21F] ring-4 ring-[#FFD21F]/25'
                            : 'border-[#9A9FA3]'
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
                <div className="text-xs text-[#080A0C] min-w-[175px] p-0.5">
                  <div className="font-bold text-[#080A0C]">{selectedStop.stop.name}</div>
                  <div className="text-[#4B535A] mt-0.5">
                    {selectedStop.stop.area} · Route {selectedStop.routeCode}
                  </div>
                  {selectedStop.skipped ? (
                    <div className="mt-1 font-semibold text-[#B91C1C]">
                      Skipped today — student marked not going
                    </div>
                  ) : (
                    <div className="mt-1 font-mono text-[11px] font-semibold text-[#080A0C] tabular-nums">
                      Scheduled {selectedStop.stop.scheduledTime}
                    </div>
                  )}
                  {selectedStop.studentNames.length > 0 && (
                    <div className="mt-1 text-[11px] text-[#252A2E]">
                      Students: {selectedStop.studentNames.join(', ')}
                    </div>
                  )}
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        </div>

        {primaryRoute && primaryBusPos && (
          <div className="pointer-events-none absolute top-3 left-3 z-10 inline-flex items-center gap-2 bg-[#111416]/94 border border-[#2C3237] rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-[#F5F5F2] shadow-md">
            <Navigation
              className="w-3.5 h-3.5 text-[#FFD21F] shrink-0"
              style={{ transform: `rotate(${Math.round(primaryBusPos.headingDeg)}deg)` }}
            />
            <span className="font-mono font-semibold tabular-nums">
              {primaryBusPos.lat.toFixed(4)}°N, {primaryBusPos.lng.toFixed(4)}°E
            </span>
            {primaryOpt?.isOptimized && (
              <span className="hidden sm:inline font-mono text-[#4ADE80] font-semibold">
                · -{primaryOpt.distanceSavedKm.toFixed(1)} km fuel path
              </span>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#111416] border-t border-[#2C3237] px-3 py-1.5 font-mono text-[10px] uppercase tracking-wide text-[#9A9FA3] shrink-0">
        <div className="flex flex-wrap items-center gap-3.5">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-1 rounded-full bg-[#FFD21F]" />
            Optimized Path
          </span>
          {anyOptimized && (
            <span className="flex items-center gap-1.5 text-[#9A9FA3]">
              <span className="w-4 border-t-2 border-dashed border-[#9A9FA3]" />
              Skipped Detour
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full border border-dashed border-[#FFD21F] bg-[#FFD21F]/20" />
            Geofence
          </span>
        </div>
        {primaryRoute && primaryOpt && (
          <span className="hidden sm:inline text-[#9A9FA3] tabular-nums">
            {showAllRoutes
              ? `${visibleRoutes.length} routes live`
              : `${primaryRoute.code} · ${primaryOpt.activeStops.length} active stops`}
          </span>
        )}
      </div>
    </div>
  );
};

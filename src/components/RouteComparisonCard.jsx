import React from 'react';
import { ArrowRight, Fuel, Leaf, Route } from 'lucide-react';
import { formatINR } from '../utils/transportLogic';

export const RouteComparisonCard = ({ route, opt, compact = false }) => {
  const maxKm = Math.max(opt.originalDistanceKm, 0.1);
  const optimizedBarPct = Math.max(8, Math.round((opt.optimizedDistanceKm / maxKm) * 100));
  const isGoogleRoads = opt.distanceSource === 'google_roads';

  return (
    <div className="bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Route className="w-4 h-4 text-[#FFD21F]" />
            <h3 className="font-display text-lg font-bold uppercase tracking-wide text-[#F5F5F2]">
              Before vs. After Route Comparison · {route.code}
            </h3>
          </div>
          <p className="text-[11px] text-[#9A9FA3] mt-0.5">
            {opt.isOptimized
              ? `${opt.skippedStops.length} empty stop${opt.skippedStops.length === 1 ? '' : 's'} removed from ${route.name}`
              : 'All stops currently have at least one active student travelling.'}
          </p>
        </div>
        <span
          className={`font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded-md border ${
            isGoogleRoads
              ? 'bg-[#252A2E] border-[#FFD21F]/50 text-[#FFD21F]'
              : 'bg-[#111416] border-[#2C3237] text-[#9A9FA3]'
          }`}
        >
          {isGoogleRoads ? 'Live Google Roads km' : 'Corridor Road Estimate'}
        </span>
      </div>

      {/* Horizontal Before vs After Distance Bars */}
      <div className="space-y-3">
        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="font-mono text-[11px] uppercase tracking-wide text-[#9A9FA3]">Original Route (Before)</span>
            <span className="font-mono font-semibold text-[#F5F5F2] tabular-nums">
              {opt.originalDistanceKm.toFixed(2)} km · {opt.fuelOriginalLitres.toFixed(2)} L
            </span>
          </div>
          <div className="h-3 bg-[#111416] rounded-full overflow-hidden border border-[#2C3237]">
            <div className="h-full w-full bg-[#4B535A] rounded-full" />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wide text-[#FFD21F]">
              Optimized Route (After)
            </span>
            <span className="font-mono font-bold text-[#FFD21F] tabular-nums">
              {opt.optimizedDistanceKm.toFixed(2)} km · {opt.fuelOptimizedLitres.toFixed(2)} L
            </span>
          </div>
          <div className="h-3 bg-[#111416] rounded-full overflow-hidden border border-[#2C3237]">
            <div
              className="h-full bg-gradient-to-r from-[#C9A20A] to-[#FFD21F] rounded-full transition-all duration-500"
              style={{ width: `${optimizedBarPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Savings Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
        <div className="p-2.5 rounded-lg bg-[#252A2E] border border-[#FFD21F]/35">
          <div className="font-mono text-[10px] uppercase tracking-wide text-[#9A9FA3]">Road Saved</div>
          <div className="font-display font-bold text-[#FFD21F] text-lg mt-0.5 leading-tight">
            -{opt.distanceSavedKm.toFixed(2)} km
          </div>
        </div>
        <div className="p-2.5 rounded-lg bg-[#10241A] border border-[#4ADE80]/35">
          <div className="font-mono text-[10px] uppercase tracking-wide text-[#4ADE80] inline-flex items-center gap-1">
            <Fuel className="w-3 h-3" /> Fuel Saved
          </div>
          <div className="font-display font-bold text-[#4ADE80] text-lg mt-0.5 leading-tight">
            {opt.fuelSavedLitres.toFixed(2)} L
          </div>
        </div>
        <div className="p-2.5 rounded-lg bg-[#111416] border border-[#2C3237]">
          <div className="font-mono text-[10px] uppercase tracking-wide text-[#9A9FA3]">Cost Saved</div>
          <div className="font-display font-bold text-[#F5F5F2] text-lg mt-0.5 leading-tight">
            {formatINR(opt.fuelCostSavedInr)}
          </div>
        </div>
        <div className="p-2.5 rounded-lg bg-[#111416] border border-[#2C3237]">
          <div className="font-mono text-[10px] uppercase tracking-wide text-[#9A9FA3] inline-flex items-center gap-1">
            <Leaf className="w-3 h-3 text-[#4ADE80]" /> CO₂ Cut
          </div>
          <div className="font-display font-bold text-[#F5F5F2] text-lg mt-0.5 leading-tight">
            {opt.co2SavedKg.toFixed(2)} kg
          </div>
        </div>
      </div>

      {/* Stop Sequence Side-by-Side Diff */}
      {!compact && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#2C3237] text-xs">
          <div className="space-y-1.5">
            <div className="font-mono font-bold text-[#9A9FA3] text-[10px] uppercase tracking-wider">
              Before ({opt.originalStops.length} Stops)
            </div>
            {opt.originalStops.map((stop, idx) => {
              const skipped = opt.skippedStops.some((s) => s.id === stop.id);
              return (
                <div
                  key={`orig-${stop.id}`}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border ${
                    skipped
                      ? 'bg-[#111416] border-[#F04444]/40 border-dashed text-[#9A9FA3] line-through'
                      : 'bg-[#111416]/70 border-[#2C3237] text-[#F5F5F2]'
                  }`}
                >
                  <span className="truncate">
                    {idx + 1}. {stop.isSchool ? 'DPS Campus' : stop.name}
                  </span>
                  {skipped && (
                    <span className="no-underline font-mono text-[10px] font-bold text-[#FFD21F] ml-2 shrink-0">
                      BYPASSED
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <div className="font-mono font-bold text-[#FFD21F] text-[10px] uppercase tracking-wider">
              After ({opt.activeStops.length} Stops · {opt.efficiencyGainPercent}% shorter)
            </div>
            {opt.activeStops.map((stop, idx) => {
              const leg = opt.optimizedLegs[idx - 1];
              return (
                <div
                  key={`opt-${stop.id}`}
                  className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border bg-[#252A2E] border-[#2C3237] text-[#F5F5F2]"
                >
                  <span className="truncate font-medium">
                    {idx + 1}. {stop.isSchool ? 'DPS Campus' : stop.name}
                  </span>
                  {leg ? (
                    <span className="font-mono text-[10px] text-[#FFD21F] tabular-nums ml-2 shrink-0 inline-flex items-center gap-0.5">
                      <ArrowRight className="w-2.5 h-2.5" />
                      +{leg.km.toFixed(1)} km
                    </span>
                  ) : (
                    <span className="font-mono text-[10px] text-[#9A9FA3] ml-2 shrink-0 uppercase">Start</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

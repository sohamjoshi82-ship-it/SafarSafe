import React from 'react';
import { ArrowRight, Fuel, Leaf, Route } from 'lucide-react';
import { formatINR } from '../utils/transportLogic';

export const RouteComparisonCard = ({ route, opt, compact = false }) => {
  const maxKm = Math.max(opt.originalDistanceKm, 0.1);
  const optimizedBarPct = Math.max(8, Math.round((opt.optimizedDistanceKm / maxKm) * 100));
  const isGoogleRoads = opt.distanceSource === 'google_roads';

  return (
    <div className="bg-white/90 border border-[#DCE7F7] rounded-xl p-4 space-y-4 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Route className="w-4 h-4 text-[#1D4ED8]" />
            <h3 className="text-sm font-bold text-[#0F2957]">
              Before vs. After Route Comparison · {route.code}
            </h3>
          </div>
          <p className="text-[11px] text-[#5B7399] mt-0.5">
            {opt.isOptimized
              ? `${opt.skippedStops.length} empty stop${opt.skippedStops.length === 1 ? '' : 's'} removed from ${route.name}`
              : 'All stops currently have at least one active student travelling.'}
          </p>
        </div>
        <span
          className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
            isGoogleRoads
              ? 'bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8]'
              : 'bg-[#F6F9FE] border-[#DCE7F7] text-[#334E7B]'
          }`}
        >
          {isGoogleRoads ? 'Live Google Roads km' : 'Corridor Road Estimate'}
        </span>
      </div>

      {/* Horizontal Before vs After Distance Bars */}
      <div className="space-y-3">
        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="font-medium text-[#5B7399]">Original Route (Before)</span>
            <span className="font-mono font-semibold text-[#0F2957] tabular-nums">
              {opt.originalDistanceKm.toFixed(2)} km · {opt.fuelOriginalLitres.toFixed(2)} L
            </span>
          </div>
          <div className="h-3 bg-[#EBF2FC] rounded-full overflow-hidden">
            <div className="h-full w-full bg-slate-400 rounded-full" />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="font-semibold text-[#1D4ED8]">Optimized Route (After)</span>
            <span className="font-mono font-bold text-[#1D4ED8] tabular-nums">
              {opt.optimizedDistanceKm.toFixed(2)} km · {opt.fuelOptimizedLitres.toFixed(2)} L
            </span>
          </div>
          <div className="h-3 bg-[#EBF2FC] rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#1E40AF] to-[#3B82F6] rounded-full transition-all duration-500"
              style={{ width: `${optimizedBarPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Savings Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
        <div className="p-2.5 rounded-lg bg-[#EFF6FF] border border-[#C9DCF8]">
          <div className="text-[#334E7B] text-[11px]">Road Saved</div>
          <div className="font-display font-bold text-[#1D4ED8] text-sm mt-0.5">
            -{opt.distanceSavedKm.toFixed(2)} km
          </div>
        </div>
        <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
          <div className="text-emerald-800 text-[11px] inline-flex items-center gap-1">
            <Fuel className="w-3 h-3" /> Fuel Saved
          </div>
          <div className="font-display font-bold text-emerald-900 text-sm mt-0.5">
            {opt.fuelSavedLitres.toFixed(2)} L
          </div>
        </div>
        <div className="p-2.5 rounded-lg bg-[#F6F9FE] border border-[#E6EFFC]">
          <div className="text-[#5B7399] text-[11px]">Cost Saved</div>
          <div className="font-display font-bold text-[#0F2957] text-sm mt-0.5">
            {formatINR(opt.fuelCostSavedInr)}
          </div>
        </div>
        <div className="p-2.5 rounded-lg bg-[#F6F9FE] border border-[#E6EFFC]">
          <div className="text-[#5B7399] text-[11px] inline-flex items-center gap-1">
            <Leaf className="w-3 h-3 text-emerald-600" /> CO₂ Cut
          </div>
          <div className="font-display font-bold text-[#0F2957] text-sm mt-0.5">
            {opt.co2SavedKg.toFixed(2)} kg
          </div>
        </div>
      </div>

      {/* Stop Sequence Side-by-Side Diff */}
      {!compact && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#EBF2FC] text-xs">
          <div className="space-y-1.5">
            <div className="font-semibold text-[#5B7399] text-[11px] uppercase tracking-wide">
              Before ({opt.originalStops.length} Stops)
            </div>
            {opt.originalStops.map((stop, idx) => {
              const skipped = opt.skippedStops.some((s) => s.id === stop.id);
              return (
                <div
                  key={`orig-${stop.id}`}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border ${
                    skipped
                      ? 'bg-amber-50/70 border-amber-200 border-dashed text-amber-900 line-through'
                      : 'bg-[#F8FBFF] border-[#E6EFFC] text-[#0F2957]'
                  }`}
                >
                  <span className="truncate">
                    {idx + 1}. {stop.isSchool ? 'DPS Campus' : stop.name}
                  </span>
                  {skipped && <span className="no-underline text-[10px] font-bold ml-2 shrink-0">BYPASSED</span>}
                </div>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <div className="font-semibold text-[#1D4ED8] text-[11px] uppercase tracking-wide">
              After ({opt.activeStops.length} Stops · {opt.efficiencyGainPercent}% shorter)
            </div>
            {opt.activeStops.map((stop, idx) => {
              const leg = opt.optimizedLegs[idx - 1];
              return (
                <div
                  key={`opt-${stop.id}`}
                  className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border bg-[#EFF6FF]/60 border-[#C9DCF8] text-[#0F2957]"
                >
                  <span className="truncate font-medium">
                    {idx + 1}. {stop.isSchool ? 'DPS Campus' : stop.name}
                  </span>
                  {leg ? (
                    <span className="font-mono text-[10px] text-[#1D4ED8] tabular-nums ml-2 shrink-0 inline-flex items-center gap-0.5">
                      <ArrowRight className="w-2.5 h-2.5" />
                      +{leg.km.toFixed(1)} km
                    </span>
                  ) : (
                    <span className="font-mono text-[10px] text-[#5B7399] ml-2 shrink-0">Start</span>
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

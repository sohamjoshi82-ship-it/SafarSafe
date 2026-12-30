import React from 'react';
import { BarChart3, Fuel, Leaf, Route } from 'lucide-react';
import { buildFleetRoundTripSavings, formatINR } from '../utils/transportLogic';

export const RouteSavingsChart = ({ routes, optimizations, selectedRouteId = null, onSelectRoute = null }) => {
  const { items, totals } = buildFleetRoundTripSavings(routes, optimizations);
  const maxKm = Math.max(1, ...items.map((item) => Math.max(item.originalRoundTripKm, item.optimizedRoundTripKm)));

  return (
    <div className="bg-white/90 border border-[#DCE7F7] rounded-xl shadow-xs p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="text-base font-semibold text-[#0F2957]">Live Round-Trip Route Savings</h2>
          </div>
          <p className="text-xs text-[#5B7399] mt-0.5">
            Daily morning + afternoon distance comparison (2× one-way trip) across active routes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-[#334E7B]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#CBDDF8] border border-[#93B8F2]" />
            Original (2×)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#1D4ED8]" />
            Optimized (2×)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
            Saved km
          </span>
        </div>
      </div>

      {/* Horizontal Grouped Bar Chart */}
      <div className="space-y-4" role="region" aria-label="Round-trip route distance savings chart">
        {items.map((item) => {
          const origPct = Math.max(4, Math.round((item.originalRoundTripKm / maxKm) * 100));
          const optPct = Math.max(4, Math.round((item.optimizedRoundTripKm / maxKm) * 100));
          const isSelected = selectedRouteId === item.routeId;
          const hasSavings = item.savedRoundTripKm > 0;

          return (
            <div
              key={item.routeId}
              onClick={() => onSelectRoute?.(item.routeId)}
              role={onSelectRoute ? 'button' : undefined}
              tabIndex={onSelectRoute ? 0 : undefined}
              onKeyDown={(e) => {
                if (onSelectRoute && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  onSelectRoute(item.routeId);
                }
              }}
              className={`rounded-lg border p-3 transition-colors ${
                onSelectRoute ? 'cursor-pointer' : ''
              } ${
                isSelected
                  ? 'bg-[#EFF6FF]/90 border-[#93C5FD]'
                  : 'bg-[#F8FBFF]/80 border-[#E6EFFC] hover:border-[#C9DCF8]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-bold text-[#0F2957]">{item.routeCode}</span>
                  <span className="text-xs text-[#5B7399] truncate">{item.routeName}</span>
                  {item.distanceSource === 'google_roads' && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] border border-[#C9DCF8]">
                      Road API
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 text-[11px] tabular-nums">
                  {hasSavings ? (
                    <>
                      <span className="font-bold text-emerald-700">-{item.savedRoundTripKm.toFixed(1)} km</span>
                      <span className="text-[#334E7B]">{item.fuelSavedRoundTripL.toFixed(2)} L</span>
                      <span className="text-[#1D4ED8] font-semibold">{formatINR(item.costSavedRoundTripInr)}</span>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                        -{item.efficiencyGainPercent}%
                      </span>
                    </>
                  ) : (
                    <span className="text-[#5B7399]">All stops active (0.0 km saved)</span>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-2.5 text-[11px] tabular-nums">
                  <span className="w-16 shrink-0 text-[#5B7399]">Original</span>
                  <div className="flex-1 h-4 bg-[#EEF4FC] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#CBDDF8] border-r border-[#93B8F2] rounded-full transition-all duration-500"
                      style={{ width: `${origPct}%` }}
                    />
                  </div>
                  <span className="w-16 shrink-0 text-right font-mono font-medium text-[#334E7B]">
                    {item.originalRoundTripKm.toFixed(1)} km
                  </span>
                </div>

                <div className="flex items-center gap-2.5 text-[11px] tabular-nums">
                  <span className="w-16 shrink-0 font-semibold text-[#0F2957]">Optimized</span>
                  <div className="flex-1 h-4 bg-[#EEF4FC] rounded-full overflow-hidden flex">
                    <div
                      className="h-full bg-[#1D4ED8] rounded-l-full transition-all duration-500"
                      style={{
                        width: `${optPct}%`,
                        borderTopRightRadius: hasSavings ? 0 : '9999px',
                        borderBottomRightRadius: hasSavings ? 0 : '9999px',
                      }}
                    />
                    {hasSavings && (
                      <div
                        className="h-full bg-emerald-500 rounded-r-full transition-all duration-500"
                        style={{ width: `${Math.max(2, origPct - optPct)}%` }}
                        title={`Saved ${item.savedRoundTripKm.toFixed(1)} km round-trip`}
                      />
                    )}
                  </div>
                  <span className="w-16 shrink-0 text-right font-mono font-bold text-[#1D4ED8]">
                    {item.optimizedRoundTripKm.toFixed(1)} km
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Fleet Round-Trip Total Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[#E6EFFC]">
        <div className="p-2.5 rounded-lg bg-[#F6F9FE] border border-[#DCE7F7]">
          <div className="text-[11px] text-[#5B7399] flex items-center gap-1">
            <Route className="w-3.5 h-3.5 text-[#1D4ED8]" />
            Fleet Round-Trip Saved
          </div>
          <div className="font-display text-lg font-bold text-[#0F2957] tabular-nums mt-0.5">
            {totals.savedRoundTripKm.toFixed(1)} km
          </div>
          <div className="text-[10px] text-[#5B7399] tabular-nums">
            {totals.efficiencyGainPercent}% shorter · {totals.skippedStopCount} stop{totals.skippedStopCount === 1 ? '' : 's'} skipped
          </div>
        </div>

        <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
          <div className="text-[11px] text-emerald-800 flex items-center gap-1">
            <Fuel className="w-3.5 h-3.5 text-emerald-700" />
            Daily Fuel Saved (2×)
          </div>
          <div className="font-display text-lg font-bold text-emerald-900 tabular-nums mt-0.5">
            {totals.fuelSavedRoundTripL.toFixed(2)} L
          </div>
          <div className="text-[10px] text-emerald-800/80">Morning + afternoon combined</div>
        </div>

        <div className="p-2.5 rounded-lg bg-[#F6F9FE] border border-[#DCE7F7]">
          <div className="text-[11px] text-[#5B7399]">Daily Cost Saved (2×)</div>
          <div className="font-display text-lg font-bold text-[#1D4ED8] tabular-nums mt-0.5">
            {formatINR(totals.costSavedRoundTripInr)}
          </div>
          <div className="text-[10px] text-[#5B7399] tabular-nums">
            ~{formatINR(totals.costSavedRoundTripInr * 22)} / school month
          </div>
        </div>

        <div className="p-2.5 rounded-lg bg-[#F6F9FE] border border-[#DCE7F7]">
          <div className="text-[11px] text-[#5B7399] flex items-center gap-1">
            <Leaf className="w-3.5 h-3.5 text-emerald-600" />
            Daily CO₂ Avoided (2×)
          </div>
          <div className="font-display text-lg font-bold text-[#0F2957] tabular-nums mt-0.5">
            {totals.co2SavedRoundTripKg.toFixed(2)} kg
          </div>
          <div className="text-[10px] text-[#5B7399]">Diesel factor 2.68 kg/L</div>
        </div>
      </div>
    </div>
  );
};

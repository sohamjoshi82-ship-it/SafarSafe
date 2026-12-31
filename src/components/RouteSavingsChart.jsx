import React from 'react';
import { BarChart3, Fuel, Leaf, Route } from 'lucide-react';
import { buildFleetRoundTripSavings, formatINR } from '../utils/transportLogic';

export const RouteSavingsChart = ({ routes, optimizations, selectedRouteId = null, onSelectRoute = null }) => {
  const { items, totals } = buildFleetRoundTripSavings(routes, optimizations);
  const maxKm = Math.max(1, ...items.map((item) => Math.max(item.originalRoundTripKm, item.optimizedRoundTripKm)));

  return (
    <div className="bg-[#1B1F22]/92 border border-[#2C3237] rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#FFD21F]" />
            <h2 className="font-display text-xl font-bold uppercase tracking-wide text-[#F5F5F2]">
              Live Round-Trip Route Savings
            </h2>
          </div>
          <p className="text-xs text-[#9A9FA3] mt-0.5">
            Daily morning + afternoon distance comparison (2× one-way trip) across active routes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] uppercase tracking-wide text-[#9A9FA3]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#4B535A] border border-[#68727A]" />
            Original (2×)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#FFD21F]" />
            Optimized (2×)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#4ADE80]" />
            Saved km
          </span>
        </div>
      </div>

      {/* Horizontal Grouped Bar Chart */}
      <div className="space-y-3" role="region" aria-label="Round-trip route distance savings chart">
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
                  ? 'bg-[#252A2E] border-[#FFD21F]/60'
                  : 'bg-[#111416]/80 border-[#2C3237] hover:border-[#4B535A]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-xs font-bold text-[#FFD21F]">{item.routeCode}</span>
                  <span className="text-xs text-[#F5F5F2] truncate">{item.routeName}</span>
                  {item.distanceSource === 'google_roads' && (
                    <span className="font-mono text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#252A2E] text-[#FFD21F] border border-[#FFD21F]/40">
                      Road API
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px] tabular-nums">
                  {hasSavings ? (
                    <>
                      <span className="font-bold text-[#4ADE80]">-{item.savedRoundTripKm.toFixed(1)} km</span>
                      <span className="text-[#9A9FA3]">{item.fuelSavedRoundTripL.toFixed(2)} L</span>
                      <span className="text-[#FFD21F] font-semibold">{formatINR(item.costSavedRoundTripInr)}</span>
                      <span className="px-1.5 py-0.5 rounded bg-[#10241A] border border-[#4ADE80]/35 text-[#4ADE80] font-bold">
                        -{item.efficiencyGainPercent}%
                      </span>
                    </>
                  ) : (
                    <span className="text-[#9A9FA3]">All stops active (0.0 km saved)</span>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-2.5 text-[11px] tabular-nums">
                  <span className="w-16 shrink-0 font-mono text-[10px] uppercase text-[#9A9FA3]">Original</span>
                  <div className="flex-1 h-4 bg-[#080A0C] rounded-full overflow-hidden border border-[#2C3237]">
                    <div
                      className="h-full bg-[#4B535A] border-r border-[#68727A] rounded-full transition-all duration-500"
                      style={{ width: `${origPct}%` }}
                    />
                  </div>
                  <span className="w-16 shrink-0 text-right font-mono font-medium text-[#9A9FA3]">
                    {item.originalRoundTripKm.toFixed(1)} km
                  </span>
                </div>

                <div className="flex items-center gap-2.5 text-[11px] tabular-nums">
                  <span className="w-16 shrink-0 font-mono text-[10px] font-bold uppercase text-[#F5F5F2]">
                    Optimized
                  </span>
                  <div className="flex-1 h-4 bg-[#080A0C] rounded-full overflow-hidden flex border border-[#2C3237]">
                    <div
                      className="h-full bg-[#FFD21F] rounded-l-full transition-all duration-500"
                      style={{
                        width: `${optPct}%`,
                        borderTopRightRadius: hasSavings ? 0 : '9999px',
                        borderBottomRightRadius: hasSavings ? 0 : '9999px',
                      }}
                    />
                    {hasSavings && (
                      <div
                        className="h-full bg-[#4ADE80] rounded-r-full transition-all duration-500"
                        style={{ width: `${Math.max(2, origPct - optPct)}%` }}
                        title={`Saved ${item.savedRoundTripKm.toFixed(1)} km round-trip`}
                      />
                    )}
                  </div>
                  <span className="w-16 shrink-0 text-right font-mono font-bold text-[#FFD21F]">
                    {item.optimizedRoundTripKm.toFixed(1)} km
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Fleet Round-Trip Total Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[#2C3237]">
        <div className="p-2.5 rounded-lg bg-[#252A2E] border border-[#2C3237]">
          <div className="font-mono text-[10px] uppercase tracking-wide text-[#9A9FA3] flex items-center gap-1">
            <Route className="w-3.5 h-3.5 text-[#FFD21F]" />
            Fleet Round-Trip Saved
          </div>
          <div className="font-display text-2xl font-bold text-[#FFD21F] tabular-nums mt-0.5 leading-tight">
            {totals.savedRoundTripKm.toFixed(1)} km
          </div>
          <div className="font-mono text-[10px] text-[#9A9FA3] tabular-nums mt-0.5">
            {totals.efficiencyGainPercent}% shorter · {totals.skippedStopCount} stop{totals.skippedStopCount === 1 ? '' : 's'} skipped
          </div>
        </div>

        <div className="p-2.5 rounded-lg bg-[#10241A] border border-[#4ADE80]/35">
          <div className="font-mono text-[10px] uppercase tracking-wide text-[#4ADE80] flex items-center gap-1">
            <Fuel className="w-3.5 h-3.5 text-[#4ADE80]" />
            Daily Fuel Saved (2×)
          </div>
          <div className="font-display text-2xl font-bold text-[#4ADE80] tabular-nums mt-0.5 leading-tight">
            {totals.fuelSavedRoundTripL.toFixed(2)} L
          </div>
          <div className="font-mono text-[10px] text-[#4ADE80]/80 mt-0.5">Morning + afternoon</div>
        </div>

        <div className="p-2.5 rounded-lg bg-[#111416] border border-[#2C3237]">
          <div className="font-mono text-[10px] uppercase tracking-wide text-[#9A9FA3]">Daily Cost Saved (2×)</div>
          <div className="font-display text-2xl font-bold text-[#FFD21F] tabular-nums mt-0.5 leading-tight">
            {formatINR(totals.costSavedRoundTripInr)}
          </div>
          <div className="font-mono text-[10px] text-[#9A9FA3] tabular-nums mt-0.5">
            ~{formatINR(totals.costSavedRoundTripInr * 22)} / school month
          </div>
        </div>

        <div className="p-2.5 rounded-lg bg-[#111416] border border-[#2C3237]">
          <div className="font-mono text-[10px] uppercase tracking-wide text-[#9A9FA3] flex items-center gap-1">
            <Leaf className="w-3.5 h-3.5 text-[#4ADE80]" />
            Daily CO₂ Avoided (2×)
          </div>
          <div className="font-display text-2xl font-bold text-[#F5F5F2] tabular-nums mt-0.5 leading-tight">
            {totals.co2SavedRoundTripKg.toFixed(2)} kg
          </div>
          <div className="font-mono text-[10px] text-[#9A9FA3] mt-0.5">Diesel factor 2.68 kg/L</div>
        </div>
      </div>
    </div>
  );
};

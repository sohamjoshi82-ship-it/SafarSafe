import React from 'react';

interface SchoolBusIconProps {
  className?: string;
  moving?: boolean;
  size?: 'sm' | 'md' | 'lg';
  delayed?: boolean;
}

export const SchoolBusIcon: React.FC<SchoolBusIconProps> = ({
  className = '',
  moving = true,
  size = 'md',
  delayed = false,
}) => {
  const dimensions =
    size === 'sm' ? 'w-9 h-6' : size === 'lg' ? 'w-24 h-14' : 'w-12 h-8';

  const bodyColor = delayed ? '#EF4444' : '#F59E0B';
  const bodyShade = delayed ? '#DC2626' : '#D97706';
  const stripeColor = delayed ? '#FFFFFF' : '#1D4ED8';

  return (
    <svg
      viewBox="0 0 88 52"
      className={`${dimensions} overflow-visible ${moving ? 'animate-bus-bounce' : ''} ${className}`}
      aria-hidden="true"
    >
      {/* Subtle exhaust puffs when moving */}
      {moving && (
        <g fill="#BFDBFE">
          <circle cx="4" cy="36" r="3" className="animate-exhaust-puff" />
          <circle cx="1" cy="38" r="2.2" className="animate-exhaust-puff" style={{ animationDelay: '0.4s' }} />
        </g>
      )}

      {/* Main bus body */}
      <rect x="8" y="10" width="66" height="28" rx="6" fill={bodyColor} />
      {/* Roof highlight */}
      <path d="M14 10 H68 A6 6 0 0 1 74 16 V17 H8 V16 A6 6 0 0 1 14 10 Z" fill={delayed ? '#FCA5A5' : '#FBBF24'} />
      {/* Front hood curve */}
      <path d="M72 22 H79 A4 4 0 0 1 83 26 V35 A3 3 0 0 1 80 38 H72 Z" fill={bodyColor} />
      {/* Lower trim shadow */}
      <rect x="8" y="34" width="75" height="4" rx="2" fill={bodyShade} />
      {/* Blue SafarSafe stripe */}
      <rect x="8" y="29" width="66" height="4" fill={stripeColor} />

      {/* Windows */}
      <g fill="#EFF6FF" stroke="#1E40AF" strokeWidth="1.2">
        <rect x="13" y="15" width="11" height="11" rx="2" />
        <rect x="27" y="15" width="11" height="11" rx="2" />
        <rect x="41" y="15" width="11" height="11" rx="2" />
        <rect x="55" y="15" width="14" height="11" rx="2" />
      </g>
      {/* Headlight */}
      <rect x="80" y="29" width="4" height="5" rx="1.5" fill="#FEF08A" />
      {/* Stop-arm signal dot */}
      <circle cx="52" cy="31" r="2.2" fill="#FFFFFF" />

      {/* Rear Wheel */}
      <g className={moving ? 'animate-wheel-spin' : ''}>
        <circle cx="24" cy="39" r="7.5" fill="#0F2957" />
        <circle cx="24" cy="39" r="4" fill="#E0ECFF" />
        <line x1="24" y1="35" x2="24" y2="43" stroke="#1D4ED8" strokeWidth="1.4" />
        <line x1="20" y1="39" x2="28" y2="39" stroke="#1D4ED8" strokeWidth="1.4" />
      </g>

      {/* Front Wheel */}
      <g className={moving ? 'animate-wheel-spin' : ''}>
        <circle cx="64" cy="39" r="7.5" fill="#0F2957" />
        <circle cx="64" cy="39" r="4" fill="#E0ECFF" />
        <line x1="64" y1="35" x2="64" y2="43" stroke="#1D4ED8" strokeWidth="1.4" />
        <line x1="60" y1="39" x2="68" y2="39" stroke="#1D4ED8" strokeWidth="1.4" />
      </g>
    </svg>
  );
};

interface SchoolBusProgressBarProps {
  /** Progress value between 0 and 100 */
  percent: number;
  label?: string;
  rightText?: string;
  stops?: Array<{ label: string; position: number; active?: boolean }>;
  size?: 'sm' | 'md';
  moving?: boolean;
  delayed?: boolean;
  className?: string;
}

export const SchoolBusProgressBar: React.FC<SchoolBusProgressBarProps> = ({
  percent,
  label,
  rightText,
  stops,
  size = 'md',
  moving = true,
  delayed = false,
  className = '',
}) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const trackHeight = size === 'sm' ? 'h-2.5' : 'h-3.5';

  return (
    <div className={`w-full ${className}`} role="progressbar" aria-valuenow={Math.round(clamped)} aria-valuemin={0} aria-valuemax={100} aria-label={label || 'Route progress'}>
      {(label || rightText) && (
        <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
          <span className="font-medium text-[#0F2957] truncate">{label}</span>
          {rightText && (
            <span className="font-mono font-semibold text-[#1D4ED8] tabular-nums whitespace-nowrap shrink-0">
              {rightText}
            </span>
          )}
        </div>
      )}

      {/* Bus Lane Track */}
      <div className={`relative ${size === 'sm' ? 'pt-5 pb-1' : 'pt-7 pb-1.5'}`}>
        {/* Track Background (Road) */}
        <div className={`relative w-full ${trackHeight} bg-[#E6EFFC] rounded-full overflow-hidden border border-[#C9DCF8]`}>
          {/* Animated road dashes */}
          {moving && (
            <div
              className="absolute inset-y-0 left-0 w-[calc(100%+64px)] flex items-center animate-road-dash opacity-45"
              aria-hidden="true"
            >
              {Array.from({ length: 28 }).map((_, idx) => (
                <span key={idx} className="w-4 h-[2px] bg-[#93B8F2] mr-4 rounded-full shrink-0" />
              ))}
            </div>
          )}

          {/* Progress Fill */}
          <div
            className={`absolute inset-y-0 left-0 rounded-full transition-transform duration-700 ease-out ${
              delayed ? 'bg-gradient-to-r from-[#DC2626] to-[#EF4444]' : 'bg-gradient-to-r from-[#1E40AF] via-[#1D4ED8] to-[#3B82F6]'
            }`}
            style={{
              width: '100%',
              transformOrigin: 'left center',
              transform: `scaleX(${clamped / 100})`,
            }}
          />
        </div>

        {/* Stop Markers along Track */}
        {stops?.map((st, idx) => (
          <div
            key={`${st.label}-${idx}`}
            className="absolute -translate-x-1/2"
            style={{
              left: `${Math.max(2, Math.min(98, st.position))}%`,
              bottom: size === 'sm' ? '4px' : '6px',
            }}
          >
            <span
              className={`block w-2.5 h-2.5 rounded-full border-2 ${
                st.active
                  ? 'bg-[#F59E0B] border-[#FFFFFF] shadow-xs'
                  : clamped >= st.position
                    ? 'bg-[#FFFFFF] border-[#1D4ED8]'
                    : 'bg-[#FFFFFF] border-[#93B8F2]'
              }`}
              title={st.label}
            />
          </div>
        ))}

        {/* Moving School Bus perched directly above the progress tip */}
        <div
          className="absolute pointer-events-none transition-[left] duration-700 ease-out"
          style={{
            left: `clamp(${size === 'sm' ? '18px' : '24px'}, ${clamped}%, calc(100% - ${size === 'sm' ? '18px' : '24px'}))`,
            top: size === 'sm' ? '-2px' : '0px',
            transform: 'translateX(-50%)',
          }}
        >
          <SchoolBusIcon size={size === 'sm' ? 'sm' : 'md'} moving={moving} delayed={delayed} />
        </div>
      </div>

      {/* Optional endpoint / stop captions */}
      {stops && stops.length >= 2 && (
        <div className="flex items-center justify-between text-[11px] text-[#5B7399] mt-0.5 tabular-nums">
          <span className="truncate max-w-[45%]">{stops[0].label}</span>
          <span className="truncate max-w-[45%] text-right">{stops[stops.length - 1].label}</span>
        </div>
      )}
    </div>
  );
};

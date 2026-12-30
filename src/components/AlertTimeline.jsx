import React, { useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileHeart,
  HeartPulse,
  Phone,
  ShieldAlert,
  Siren,
  Volume2,
} from 'lucide-react';

const STAGE_STYLE = {
  reported: 'bg-[#1D4ED8] text-white',
  notified: 'bg-[#3B82F6] text-white',
  escalated: 'bg-red-600 text-white',
  acknowledged: 'bg-amber-600 text-white',
  resolved: 'bg-emerald-600 text-white',
};

export const AlertTimeline = ({
  alert,
  student = null,
  showActions = false,
  showMedicalDetails = true,
  defaultExpanded = true,
  onAcknowledge,
  onEscalate,
  onResolve,
  onSpeak,
  compact = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const timeline = Array.isArray(alert.escalationTimeline) ? alert.escalationTimeline : [];
  const isCritical = alert.type !== 'sickness';

  return (
    <div
      className={`rounded-xl border p-4 space-y-4 ${
        alert.status === 'resolved'
          ? 'bg-slate-50 border-slate-200'
          : isCritical
            ? 'bg-red-50/60 border-red-200'
            : 'bg-amber-50/60 border-amber-200'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-white ${
              alert.status === 'resolved'
                ? 'bg-emerald-600'
                : isCritical
                  ? 'bg-red-600 animate-alert-pulse'
                  : 'bg-amber-600'
            }`}
          >
            {alert.type === 'sickness' ? (
              <HeartPulse className="w-4 h-4" />
            ) : alert.type === 'accident' ? (
              <AlertTriangle className="w-4 h-4" />
            ) : (
              <Siren className="w-4 h-4" />
            )}
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-[#0F2957]">{alert.title}</span>
              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-white/80 border border-[#DCE7F7] text-[#0F2957]">
                L{alert.escalationLevel ?? 1} · {alert.status}
              </span>
            </div>
            <p className="text-xs text-[#334E7B] mt-0.5">{alert.message}</p>
            <div className="text-[11px] text-[#5B7399] font-mono mt-1 tabular-nums">
              {alert.timestamp} · {alert.locationLabel} · By {alert.reportedBy}
            </div>
          </div>
        </div>

        {(showActions || (onSpeak && alert.status !== 'resolved')) && (
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {alert.status !== 'resolved' && onSpeak && (
              <button
                type="button"
                onClick={() => onSpeak(alert)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#C9DCF8] bg-white text-[#1D4ED8] hover:bg-[#EFF6FF]"
                aria-label={`Speak ${alert.type} alert for ${alert.routeCode}`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                Speak Alert
              </button>
            )}
            {showActions && alert.status === 'active' && onAcknowledge && (
              <button
                type="button"
                onClick={() => onAcknowledge(alert.id)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#C9DCF8] bg-white text-[#0F2957] hover:bg-[#EFF6FF]"
              >
                Acknowledge
              </button>
            )}
            {showActions && alert.status !== 'resolved' && onEscalate && (
              <button
                type="button"
                onClick={() => onEscalate(alert.id)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 text-white"
              >
                <BellRing className="w-3.5 h-3.5" />
                Escalate
              </button>
            )}
            {showActions && alert.status !== 'resolved' && onResolve ? (
              <button
                type="button"
                onClick={() => onResolve(alert.id)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white"
              >
                Mark Resolved
              </button>
            ) : showActions && alert.status === 'resolved' ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="w-4 h-4" />
                Resolved
              </span>
            ) : null}
          </div>
        )}
      </div>

      {/* Student Medical Notes Strip */}
      {showMedicalDetails && student && (
        <div className="bg-white/90 border border-[#DCE7F7] rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-start gap-2">
            <FileHeart className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-[#0F2957]">
                Medical Notes · {student.name}{' '}
                <span className="font-mono text-[#1D4ED8] ml-1">({student.bloodGroup ?? 'N/A'})</span>
              </div>
              <div className="text-[#334E7B] mt-0.5">
                {student.medicalNotes ?? 'No known allergies or medical flags.'}
              </div>
            </div>
          </div>
          {student.parentPhone && (
            <a
              href={`tel:${student.parentPhone.replace(/\s+/g, '')}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] font-semibold hover:bg-[#DBEAFE] whitespace-nowrap self-start sm:self-center"
            >
              <Phone className="w-3.5 h-3.5" />
              Call {student.parentName?.split(' ')[0] ?? 'Parent'}
            </a>
          )}
        </div>
      )}

      {/* Vertical Escalation Timeline */}
      {timeline.length > 0 && (
        <div className={compact ? 'space-y-2' : 'space-y-2.5'}>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="text-[11px] font-semibold uppercase tracking-wide text-[#334E7B] hover:text-[#1D4ED8] inline-flex items-center gap-1.5"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-[#1D4ED8]" />
            Escalation Timeline ({timeline.length} steps)
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          {expanded && (
            <ol className="relative ml-2 border-l-2 border-[#C9DCF8] space-y-3 pl-4">
              {timeline.map((step) => (
                <li key={step.id} className="relative text-xs">
                  <span
                    className={`absolute -left-[22px] top-0.5 w-3 h-3 rounded-full ring-2 ring-white ${
                      STAGE_STYLE[step.stage] ?? 'bg-[#1D4ED8]'
                    }`}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#0F2957]">{step.label}</span>
                    <span className="font-mono text-[11px] text-[#5B7399] tabular-nums">{step.timestamp}</span>
                  </div>
                  <p className="text-[#334E7B] text-[11px] mt-0.5">{step.detail}</p>
                  <div className="text-[10px] text-[#5B7399] mt-0.5">Actor: {step.actor}</div>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
};

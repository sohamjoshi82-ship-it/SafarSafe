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
  reported: 'bg-[#FFD21F] text-[#080A0C]',
  notified: 'bg-[#9A9FA3] text-[#080A0C]',
  escalated: 'bg-[#F04444] text-[#F5F5F2]',
  acknowledged: 'bg-[#FFD21F] text-[#080A0C]',
  resolved: 'bg-[#4ADE80] text-[#080A0C]',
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
          ? 'bg-[#10241A]/75 border-[#4ADE80]/35'
          : isCritical
            ? 'bg-[#2A1010]/85 border-[#F04444]/50'
            : 'bg-[#252A2E]/92 border-[#FFD21F]/45'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              alert.status === 'resolved'
                ? 'bg-[#4ADE80] text-[#080A0C]'
                : isCritical
                  ? 'bg-[#F04444] text-[#F5F5F2] animate-alert-pulse'
                  : 'bg-[#FFD21F] text-[#080A0C]'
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
              <span className="font-display text-base font-bold uppercase tracking-wide text-[#F5F5F2]">
                {alert.title}
              </span>
              <span className="font-mono text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#111416] border border-[#2C3237] text-[#F5F5F2]">
                L{alert.escalationLevel ?? 1} · {alert.status}
              </span>
            </div>
            <p className="text-xs text-[#9A9FA3] mt-0.5">{alert.message}</p>
            <div className="text-[11px] text-[#9A9FA3] font-mono mt-1 tabular-nums">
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
                className="inline-flex items-center gap-1 px-2.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wide rounded-lg border border-[#2C3237] bg-[#252A2E] text-[#FFD21F] hover:bg-[#2F353A] transition-colors"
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
                className="px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wide rounded-lg border border-[#2C3237] bg-[#252A2E] text-[#F5F5F2] hover:bg-[#2F353A] transition-colors"
              >
                Acknowledge
              </button>
            )}
            {showActions && alert.status !== 'resolved' && onEscalate && (
              <button
                type="button"
                onClick={() => onEscalate(alert.id)}
                className="inline-flex items-center gap-1 px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wide rounded-lg bg-[#FFD21F] hover:bg-[#E6BC10] text-[#080A0C] transition-colors"
              >
                <BellRing className="w-3.5 h-3.5" />
                Escalate
              </button>
            )}
            {showActions && alert.status !== 'resolved' && onResolve ? (
              <button
                type="button"
                onClick={() => onResolve(alert.id)}
                className="px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wide rounded-lg bg-[#4ADE80] hover:bg-[#38C86E] text-[#080A0C] transition-colors"
              >
                Mark Resolved
              </button>
            ) : showActions && alert.status === 'resolved' ? (
              <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase text-[#4ADE80]">
                <CheckCircle2 className="w-4 h-4" />
                Resolved
              </span>
            ) : null}
          </div>
        )}
      </div>

      {/* Student Medical Notes Strip */}
      {showMedicalDetails && student && (
        <div className="bg-[#111416] border border-[#2C3237] rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-start gap-2">
            <FileHeart className="w-4 h-4 text-[#F04444] shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-[#F5F5F2]">
                Medical Notes · {student.name}{' '}
                <span className="font-mono text-[#FFD21F] ml-1">({student.bloodGroup ?? 'N/A'})</span>
              </div>
              <div className="text-[#9A9FA3] mt-0.5">
                {student.medicalNotes ?? 'No known allergies or medical flags.'}
              </div>
            </div>
          </div>
          {student.parentPhone && (
            <a
              href={`tel:${student.parentPhone.replace(/\s+/g, '')}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#252A2E] border border-[#2C3237] text-[#FFD21F] font-mono text-[11px] font-bold hover:bg-[#2F353A] whitespace-nowrap self-start sm:self-center transition-colors"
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
            className="font-mono text-[11px] font-bold uppercase tracking-wide text-[#9A9FA3] hover:text-[#FFD21F] inline-flex items-center gap-1.5 transition-colors"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-[#FFD21F]" />
            Escalation Timeline ({timeline.length} steps)
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          {expanded && (
            <ol className="relative ml-2 border-l-2 border-[#2C3237] space-y-3 pl-4">
              {timeline.map((step) => (
                <li key={step.id} className="relative text-xs">
                  <span
                    className={`absolute -left-[22px] top-0.5 w-3 h-3 rounded-full ring-2 ring-[#1B1F22] ${
                      STAGE_STYLE[step.stage] ?? 'bg-[#FFD21F]'
                    }`}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#F5F5F2]">{step.label}</span>
                    <span className="font-mono text-[11px] text-[#9A9FA3] tabular-nums">{step.timestamp}</span>
                  </div>
                  <p className="text-[#9A9FA3] text-[11px] mt-0.5">{step.detail}</p>
                  <div className="font-mono text-[10px] text-[#9A9FA3]/80 mt-0.5">Actor: {step.actor}</div>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
};

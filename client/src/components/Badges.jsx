import { AlertTriangle, Clock } from 'lucide-react';
import { STATUS_LABELS, PRIORITY_LABELS, ROLE_LABELS, formatDurationHours } from '../utils/format';

const STATUS_STYLES = {
  OPEN: 'bg-sky-50 text-sky-700 ring-sky-200',
  ASSIGNED: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  IN_PROGRESS: 'bg-amber-50 text-amber-800 ring-amber-200',
  WAITING_FOR_REQUESTER: 'bg-purple-50 text-purple-700 ring-purple-200',
  RESOLVED: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
};

const STATUS_DOTS = {
  OPEN: 'bg-sky-500',
  ASSIGNED: 'bg-indigo-500',
  IN_PROGRESS: 'bg-amber-500',
  WAITING_FOR_REQUESTER: 'bg-purple-500',
  RESOLVED: 'bg-emerald-500',
};

const PRIORITY_STYLES = {
  LOW: 'bg-slate-100 text-slate-600 ring-slate-200',
  MEDIUM: 'bg-blue-50 text-blue-700 ring-blue-200',
  HIGH: 'bg-orange-50 text-orange-700 ring-orange-200',
  URGENT: 'bg-rose-50 text-rose-700 ring-rose-200',
};

const ROLE_STYLES = {
  REQUESTER: 'bg-slate-100 text-slate-700 ring-slate-200',
  AGENT: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  TEAM_LEAD: 'bg-amber-50 text-amber-800 ring-amber-200',
  ADMIN: 'bg-rose-50 text-rose-700 ring-rose-200',
};

export function StatusBadge({ status }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap ${STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 ring-slate-200'}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOTS[status] || 'bg-slate-400'}`} />
      {STATUS_LABELS[status] || status}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset whitespace-nowrap ${PRIORITY_STYLES[priority] || 'bg-slate-100 text-slate-600 ring-slate-200'}`}
    >
      {PRIORITY_LABELS[priority] || priority}
    </span>
  );
}

export function RoleBadge({ role }) {
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset whitespace-nowrap ${ROLE_STYLES[role] || 'bg-slate-100 text-slate-700 ring-slate-200'}`}
    >
      {ROLE_LABELS[role] || role}
    </span>
  );
}

export function SlaBadge({ ticket }) {
  if (!ticket) return null;
  if (ticket.status === 'RESOLVED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200 whitespace-nowrap">
        Resolved
      </span>
    );
  }
  if (ticket.isOverdue) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-200 whitespace-nowrap">
        <AlertTriangle className="h-3 w-3" />
        Overdue {formatDurationHours(ticket.overdueByHours)}
      </span>
    );
  }
  const urgentSoon = ticket.hoursRemaining !== null && ticket.hoursRemaining <= 4;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap ${
        urgentSoon
          ? 'bg-amber-50 text-amber-800 ring-amber-200'
          : 'bg-slate-50 text-slate-600 ring-slate-200'
      }`}
    >
      <Clock className="h-3 w-3" />
      Due in {formatDurationHours(ticket.hoursRemaining)}
    </span>
  );
}

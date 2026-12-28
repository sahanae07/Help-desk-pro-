import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Clock,
  CheckCircle2,
  Inbox,
  RefreshCw,
  ShieldCheck,
  Users,
  ArrowRight,
  AlertCircle,
  Activity,
} from 'lucide-react';
import { api } from '../api';
import { PriorityBadge, RoleBadge, StatusBadge } from '../components/Badges';
import { formatDurationHours, formatRelativeTime, STATUS_LABELS } from '../utils/format';

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getDashboard();
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700">
        <AlertCircle className="mx-auto mb-2 h-6 w-6" />
        {error}
      </div>
    );
  }

  const { summary, byStatus, byPriority, byCategory, agentWorkload, overdueTickets, recentAudit, slaRules } = data;
  const maxAgentActive = Math.max(1, ...agentWorkload.map((a) => a.activeCount));
  const totalTickets = Math.max(1, summary.totalTickets);

  const statusBarColors = {
    OPEN: 'bg-sky-500',
    ASSIGNED: 'bg-indigo-500',
    IN_PROGRESS: 'bg-amber-500',
    WAITING_FOR_REQUESTER: 'bg-purple-500',
    RESOLVED: 'bg-emerald-500',
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Team Lead Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">
            Live overview of pending tickets, overdue SLA alerts, and workload distribution per agent.
          </p>
        </div>
        <button
          type="button"
          onClick={loadDashboard}
          disabled={loading}
          className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Link
          to="/queue"
          className="group rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Pending</span>
            <Clock className="h-4 w-4 text-indigo-500" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-900">{summary.pendingCount}</p>
          <p className="mt-1 text-xs text-slate-500 group-hover:text-indigo-600">
            of {summary.totalTickets} total tickets →
          </p>
        </Link>

        <Link
          to="/queue?overdue=true"
          className={`group rounded-xl border p-5 shadow-xs transition ${
            summary.overdueCount > 0
              ? 'border-rose-200 bg-rose-50/50 hover:border-rose-400'
              : 'border-slate-200 bg-white hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-semibold uppercase tracking-wider ${summary.overdueCount > 0 ? 'text-rose-700' : 'text-slate-500'}`}>
              Overdue
            </span>
            <AlertTriangle className={`h-4 w-4 ${summary.overdueCount > 0 ? 'text-rose-600' : 'text-emerald-500'}`} />
          </div>
          <p className={`mt-2 text-3xl font-bold ${summary.overdueCount > 0 ? 'text-rose-700' : 'text-slate-900'}`}>
            {summary.overdueCount}
          </p>
          <p className={`mt-1 text-xs ${summary.overdueCount > 0 ? 'text-rose-700/80' : 'text-slate-500'}`}>
            Past SLA threshold →
          </p>
        </Link>

        <Link
          to="/queue?scope=unassigned"
          className="group rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-sky-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Unassigned</span>
            <Inbox className="h-4 w-4 text-sky-500" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-900">{summary.unassignedCount}</p>
          <p className="mt-1 text-xs text-slate-500 group-hover:text-sky-600">
            Waiting for owner →
          </p>
        </Link>

        <Link
          to="/queue?status=RESOLVED"
          className="group rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-emerald-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Resolved</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-900">{summary.resolvedCount}</p>
          <p className="mt-1 text-xs text-slate-500 group-hover:text-emerald-600">
            Closed tickets →
          </p>
        </Link>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">SLA Health</span>
            <ShieldCheck className="h-4 w-4 text-indigo-500" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-900">{summary.slaComplianceRate}%</p>
          <p className="mt-1 text-xs text-slate-500">Within SLA deadline</p>
        </div>
      </div>

      {/* Main Grid: Workload per Agent + Overdue Tickets */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Workload per Agent */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Users className="h-4 w-4 text-indigo-600" />
              Workload per Agent
            </h2>
            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-indigo-500" />Assigned</span>
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-500" />In Progress</span>
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-purple-500" />Waiting</span>
            </div>
          </div>

          <div className="mt-5 space-y-4">
            {agentWorkload.map((agent) => {
              const assignedPct = (agent.assignedCount / maxAgentActive) * 100;
              const progressPct = (agent.inProgressCount / maxAgentActive) * 100;
              const waitingPct = (agent.waitingCount / maxAgentActive) * 100;

              return (
                <Link
                  key={agent.id}
                  to={`/queue?assignedAgentId=${agent.id}`}
                  className="block rounded-lg border border-slate-100 bg-slate-50/60 p-3.5 transition hover:border-indigo-200 hover:bg-indigo-50/20"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                        {agent.name
                          .split(' ')
                          .map((p) => p[0])
                          .slice(0, 2)
                          .join('')}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-slate-900">{agent.name}</span>
                          <RoleBadge role={agent.role} />
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {agent.resolvedCount} resolved
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-right">
                      {agent.overdueCount > 0 && (
                        <span className="rounded-md bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                          {agent.overdueCount} overdue
                        </span>
                      )}
                      <span className="text-sm font-bold text-slate-900">
                        {agent.activeCount} <span className="text-xs font-normal text-slate-500">active</span>
                      </span>
                    </div>
                  </div>

                  {/* Stacked bar */}
                  <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                    {agent.assignedCount > 0 && (
                      <div
                        className="h-full bg-indigo-500 transition-all"
                        style={{ width: `${assignedPct}%` }}
                        title={`Assigned: ${agent.assignedCount}`}
                      />
                    )}
                    {agent.inProgressCount > 0 && (
                      <div
                        className="h-full bg-amber-500 transition-all"
                        style={{ width: `${progressPct}%` }}
                        title={`In Progress: ${agent.inProgressCount}`}
                      />
                    )}
                    {agent.waitingCount > 0 && (
                      <div
                        className="h-full bg-purple-500 transition-all"
                        style={{ width: `${waitingPct}%` }}
                        title={`Waiting for Requester: ${agent.waitingCount}`}
                      />
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Overdue Tickets Alert Table */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <AlertTriangle className="h-4 w-4 text-rose-600" />
              Overdue Tickets ({overdueTickets.length})
            </h2>
            <Link to="/queue?overdue=true" className="text-xs font-semibold text-indigo-600 hover:underline">
              View all in queue
            </Link>
          </div>

          {overdueTickets.length === 0 ? (
            <div className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50/50 py-10 text-center">
              <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-600" />
              <p className="mt-2 text-sm font-semibold text-emerald-900">All tickets are within SLA</p>
              <p className="mt-0.5 text-xs text-emerald-700">No overdue unresolved tickets right now.</p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {overdueTickets.map((t) => (
                <Link
                  key={t.id}
                  to={`/tickets/${t.id}`}
                  className="flex items-start justify-between gap-3 py-3.5 transition hover:bg-rose-50/30 rounded-lg px-2 -mx-2"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-indigo-600">
                        {t.referenceNumber}
                      </span>
                      <PriorityBadge priority={t.priority} />
                      <StatusBadge status={t.status} />
                    </div>
                    <p className="mt-1 truncate text-sm font-medium text-slate-900">{t.subject}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Owner: {t.assignedAgent ? t.assignedAgent.name : 'Unassigned'} · {t.category?.name}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-700">
                      +{formatDurationHours(t.overdueByHours)}
                    </span>
                    <p className="mt-1 flex items-center justify-end gap-0.5 text-[11px] font-medium text-indigo-600">
                      Open <ArrowRight className="h-3 w-3" />
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Grid: Status, Priority SLA, Category & Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Status Distribution */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900">Tickets by Status</h2>
          <div className="mt-4 space-y-3">
            {Object.entries(byStatus).map(([statusKey, count]) => (
              <Link
                key={statusKey}
                to={`/queue?status=${statusKey}`}
                className="block group"
              >
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-slate-700 group-hover:text-indigo-600">
                    {STATUS_LABELS[statusKey] || statusKey}
                  </span>
                  <span className="text-slate-900 font-semibold">{count}</span>
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${statusBarColors[statusKey] || 'bg-slate-400'}`}
                    style={{ width: `${(count / totalTickets) * 100}%` }}
                  />
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Priority & SLA Breakdown */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900">Pending by Priority & SLA</h2>
          <div className="mt-4 divide-y divide-slate-100">
            {byPriority.map((row) => (
              <Link
                key={row.priority}
                to={`/queue?priority=${row.priority}`}
                className="flex items-center justify-between py-2.5 transition hover:bg-slate-50 rounded px-1 -mx-1"
              >
                <div className="flex items-center gap-2.5">
                  <PriorityBadge priority={row.priority} />
                  <span className="text-xs text-slate-500">SLA {slaRules[row.priority]}h</span>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="font-semibold text-slate-800">{row.pending} pending</span>
                  {row.overdue > 0 && (
                    <span className="font-bold text-rose-600">{row.overdue} overdue</span>
                  )}
                </div>
              </Link>
            ))}
          </div>

          <h3 className="mt-5 border-t border-slate-100 pt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
            By Category
          </h3>
          <div className="mt-2.5 space-y-2">
            {byCategory.map((c) => (
              <div key={c.id} className="flex items-center justify-between text-xs">
                <span className="truncate text-slate-700">{c.name}</span>
                <span className="shrink-0 text-slate-500">
                  <span className="font-semibold text-slate-900">{c.pending}</span> pending / {c.total}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Audit Activity */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Activity className="h-4 w-4 text-indigo-600" />
            Recent Audit Activity
          </h2>
          <div className="mt-4 max-h-80 space-y-3 overflow-y-auto pr-1">
            {recentAudit.map((log) => (
              <div key={log.id} className="border-l-2 border-slate-200 pl-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold text-indigo-700">{log.action}</span>
                  <span className="text-[10px] text-slate-400">{formatRelativeTime(log.createdAt)}</span>
                </div>
                <p className="mt-0.5 text-slate-700">{log.details || `${log.oldValue || ''} → ${log.newValue || ''}`}</p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {log.actor?.name}
                  {log.ticket && (
                    <>
                      {' · '}
                      <Link to={`/tickets/${log.ticket.id}`} className="font-mono text-indigo-600 hover:underline">
                        {log.ticket.referenceNumber}
                      </Link>
                    </>
                  )}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

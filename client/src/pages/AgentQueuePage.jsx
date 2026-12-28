import { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, RefreshCw, AlertCircle, RotateCcw, CheckCircle2 } from 'lucide-react';
import { api } from '../api';
import TicketTable from '../components/TicketTable';

export default function AgentQueuePage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [tickets, setTickets] = useState([]);
  const [categories, setCategories] = useState([]);
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [takingId, setTakingId] = useState(null);

  const [scope, setScope] = useState(searchParams.get('scope') || 'all');
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [categoryId, setCategoryId] = useState(searchParams.get('categoryId') || '');
  const [priority, setPriority] = useState(searchParams.get('priority') || '');
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [assignedAgentId, setAssignedAgentId] = useState(searchParams.get('assignedAgentId') || '');
  const [overdueOnly, setOverdueOnly] = useState(searchParams.get('overdue') === 'true');
  const [sort, setSort] = useState(searchParams.get('sort') || 'priority');

  useEffect(() => {
    Promise.all([api.getCategories(), api.getAgents()])
      .then(([catRes, agRes]) => {
        setCategories(catRes.categories || []);
        setAgents(agRes.agents || []);
      })
      .catch(() => {});
  }, []);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        scope: scope === 'overdue' ? 'all' : scope,
        q: q.trim(),
        categoryId,
        priority,
        status,
        assignedAgentId,
        overdue: scope === 'overdue' || overdueOnly ? 'true' : '',
        sort,
      };
      const data = await api.getTickets(params);
      setTickets(data.tickets || []);
    } catch (err) {
      setError(err.message || 'Failed to load ticket queue.');
    } finally {
      setLoading(false);
    }
  }, [scope, q, categoryId, priority, status, assignedAgentId, overdueOnly, sort]);

  useEffect(() => {
    const timer = setTimeout(loadQueue, 180);
    return () => clearTimeout(timer);
  }, [loadQueue]);

  // Keep query params synchronized gently
  useEffect(() => {
    const next = {};
    if (scope && scope !== 'all') next.scope = scope;
    if (q) next.q = q;
    if (categoryId) next.categoryId = categoryId;
    if (priority) next.priority = priority;
    if (status) next.status = status;
    if (assignedAgentId) next.assignedAgentId = assignedAgentId;
    if (overdueOnly) next.overdue = 'true';
    if (sort && sort !== 'priority') next.sort = sort;
    setSearchParams(next, { replace: true });
  }, [scope, q, categoryId, priority, status, assignedAgentId, overdueOnly, sort, setSearchParams]);

  const handleTakeTicket = async (ticketId) => {
    setError('');
    setFeedback('');
    setTakingId(ticketId);
    try {
      const data = await api.takeTicket(ticketId);
      setFeedback(`You took ownership of ${data.ticket.referenceNumber}.`);
      await loadQueue();
    } catch (err) {
      setError(err.message || 'Could not take ownership of ticket.');
    } finally {
      setTakingId(null);
    }
  };

  const clearFilters = () => {
    setScope('all');
    setQ('');
    setCategoryId('');
    setPriority('');
    setStatus('');
    setAssignedAgentId('');
    setOverdueOnly(false);
    setSort('priority');
  };

  const hasFilters = Boolean(q || categoryId || priority || status || assignedAgentId || overdueOnly);

  const tabs = [
    { key: 'all', label: 'All Tickets' },
    { key: 'unassigned', label: 'Unassigned Queue' },
    { key: 'mine', label: 'My Assigned' },
    { key: 'overdue', label: 'Overdue' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Agent Queue</h1>
          <p className="mt-1 text-sm text-slate-500">
            Search, filter, claim open tickets, and monitor SLA deadlines across the support desk.
          </p>
        </div>
        <button
          type="button"
          onClick={loadQueue}
          className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh Queue
        </button>
      </div>

      {/* Queue Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setScope(t.key);
              if (t.key === 'overdue') setOverdueOnly(true);
              else setOverdueOnly(false);
            }}
            className={`rounded-lg px-3 py-2 text-xs sm:px-3.5 sm:text-sm font-semibold transition whitespace-nowrap ${
              scope === t.key
                ? t.key === 'overdue'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
        <span className="ml-auto text-xs font-medium text-slate-500">
          {tickets.length} ticket{tickets.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Ticket #, subject, or description..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="">All Priorities</option>
            <option value="URGENT">Urgent</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="WAITING_FOR_REQUESTER">Waiting for Requester</option>
            <option value="RESOLVED">Resolved</option>
          </select>

          <select
            value={assignedAgentId}
            onChange={(e) => setAssignedAgentId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="">Any Agent</option>
            <option value="unassigned">Unassigned Only</option>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => {
                setOverdueOnly(e.target.checked);
                if (!e.target.checked && scope === 'overdue') setScope('all');
              }}
              className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
            />
            Overdue SLA only
          </label>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <span>Sort:</span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="priority">Priority & SLA</option>
                <option value="due">Due Soonest</option>
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
              </select>
            </div>
            {(hasFilters || scope !== 'all') && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                <RotateCcw className="h-3 w-3" />
                Clear
              </button>
            )}
          </div>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
        </div>
      ) : (
        <TicketTable
          tickets={tickets}
          showRequester
          showTakeButton
          onTakeTicket={handleTakeTicket}
          takingId={takingId}
        />
      )}
    </div>
  );
}

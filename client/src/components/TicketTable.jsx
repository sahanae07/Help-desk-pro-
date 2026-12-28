import { Link } from 'react-router-dom';
import { MessageSquare, Paperclip, UserPlus, ArrowRight } from 'lucide-react';
import { PriorityBadge, SlaBadge, StatusBadge } from './Badges';
import { formatRelativeTime } from '../utils/format';

export default function TicketTable({
  tickets,
  showRequester = false,
  showTakeButton = false,
  onTakeTicket,
  takingId = null,
  emptyTitle = 'No tickets found',
  emptyDescription = 'Try adjusting your search or filter criteria.',
}) {
  if (!tickets || tickets.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
        <p className="text-sm font-semibold text-slate-900">{emptyTitle}</p>
        <p className="mt-1 text-sm text-slate-500">{emptyDescription}</p>
      </div>
    );
  }

  return (
    <>
      {/* Mobile card list (phones & narrow screens) */}
      <div className="space-y-3 md:hidden">
        {tickets.map((t) => (
          <div
            key={t.id}
            className={`rounded-xl border bg-white p-4 shadow-xs ${
              t.isOverdue ? 'border-rose-200 bg-rose-50/25' : 'border-slate-200'
            }`}
          >
            <Link to={`/tickets/${t.id}`} className="block">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-indigo-600">
                  {t.referenceNumber}
                </span>
                <span className="text-[11px] text-slate-400">
                  {formatRelativeTime(t.createdAt)}
                </span>
              </div>
              <p className="mt-1.5 text-sm font-semibold leading-snug text-slate-900">
                {t.subject}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <PriorityBadge priority={t.priority} />
                <StatusBadge status={t.status} />
                <SlaBadge ticket={t} />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-slate-600">
                <div className="truncate">
                  <span className="text-slate-400">Category:</span> {t.category?.name || '—'}
                </div>
                <div className="truncate">
                  <span className="text-slate-400">Agent:</span>{' '}
                  {t.assignedAgent ? t.assignedAgent.name : 'Unassigned'}
                </div>
                {showRequester && (
                  <div className="col-span-2 truncate">
                    <span className="text-slate-400">Requester:</span> {t.requester?.name || '—'}
                  </div>
                )}
              </div>
            </Link>

            <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <div className="flex items-center gap-3 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <MessageSquare className="h-3.5 w-3.5" /> {t._count?.messages ?? 0}
                </span>
                {(t._count?.attachments ?? 0) > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <Paperclip className="h-3.5 w-3.5" /> {t._count.attachments}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {showTakeButton && t.status === 'OPEN' && !t.assignedAgentId && onTakeTicket && (
                  <button
                    type="button"
                    disabled={takingId === t.id}
                    onClick={() => onTakeTicket(t.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition active:bg-indigo-800 disabled:opacity-50"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {takingId === t.id ? 'Taking...' : 'Take'}
                  </button>
                )}
                <Link
                  to={`/tickets/${t.id}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition active:bg-slate-100"
                >
                  Open
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop / tablet table */}
      <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs md:block">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Ticket</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Priority</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">SLA</th>
              {showRequester && <th className="px-4 py-3">Requester</th>}
              <th className="px-4 py-3">Assigned Agent</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {tickets.map((t) => (
              <tr
                key={t.id}
                className={`transition-colors hover:bg-slate-50/80 ${
                  t.isOverdue ? 'bg-rose-50/25' : ''
                }`}
              >
                <td className="max-w-xs px-4 py-3.5">
                  <Link
                    to={`/tickets/${t.id}`}
                    className="group block focus:outline-none"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-indigo-600 group-hover:underline">
                        {t.referenceNumber}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatRelativeTime(t.createdAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate font-medium text-slate-900 group-hover:text-indigo-700">
                      {t.subject}
                    </p>
                    <div className="mt-1 flex items-center gap-3 text-[11px] text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="h-3 w-3" /> {t._count?.messages ?? 0}
                      </span>
                      {(t._count?.attachments ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Paperclip className="h-3 w-3" /> {t._count.attachments}
                        </span>
                      )}
                    </div>
                  </Link>
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">
                  {t.category?.name || '—'}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5">
                  <PriorityBadge priority={t.priority} />
                </td>
                <td className="whitespace-nowrap px-4 py-3.5">
                  <StatusBadge status={t.status} />
                </td>
                <td className="whitespace-nowrap px-4 py-3.5">
                  <SlaBadge ticket={t} />
                </td>
                {showRequester && (
                  <td className="whitespace-nowrap px-4 py-3.5 text-slate-700">
                    {t.requester?.name || '—'}
                  </td>
                )}
                <td className="whitespace-nowrap px-4 py-3.5">
                  {t.assignedAgent ? (
                    <span className="inline-flex items-center gap-1.5 text-slate-700">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-bold text-indigo-700">
                        {t.assignedAgent.name
                          .split(' ')
                          .map((p) => p[0])
                          .slice(0, 2)
                          .join('')}
                      </span>
                      {t.assignedAgent.name}
                    </span>
                  ) : (
                    <span className="text-xs italic text-slate-400">Unassigned</span>
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-right">
                  <div className="inline-flex items-center gap-2">
                    {showTakeButton && t.status === 'OPEN' && !t.assignedAgentId && onTakeTicket && (
                      <button
                        type="button"
                        disabled={takingId === t.id}
                        onClick={() => onTakeTicket(t.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        {takingId === t.id ? 'Taking...' : 'Take'}
                      </button>
                    )}
                    <Link
                      to={`/tickets/${t.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                    >
                      View
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </div>
    </>
  );
}

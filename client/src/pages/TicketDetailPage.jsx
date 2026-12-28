import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  Paperclip,
  Download,
  ExternalLink,
  Send,
  UserPlus,
  Play,
  PauseCircle,
  CheckCircle2,
  RotateCcw,
  AlertCircle,
  Clock,
  History,
  FileText,
  Image as ImageIcon,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import { api, downloadAttachment } from '../api';
import { useAuth } from '../context/AuthContext';
import { PriorityBadge, RoleBadge, SlaBadge, StatusBadge } from '../components/Badges';
import {
  formatBytes,
  formatDateTime,
  formatRelativeTime,
  isStaffRole,
  STATUS_LABELS,
  SLA_HOURS,
} from '../utils/format';

export default function TicketDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const msgFileRef = useRef(null);

  const [ticket, setTicket] = useState(null);
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState(location.state?.banner || '');
  const [busy, setBusy] = useState(false);

  // Comment state
  const [commentBody, setCommentBody] = useState('');
  const [commentFile, setCommentFile] = useState(null);

  // Assign / Priority state (Team Lead / Admin)
  const [assignAgentId, setAssignAgentId] = useState('');
  const [assignNote, setAssignNote] = useState('');
  const [newPriority, setNewPriority] = useState('');
  const [priorityNote, setPriorityNote] = useState('');

  // Status transition inline form (resolution note / reopen note / status note)
  const [pendingTransition, setPendingTransition] = useState(null); // 'IN_PROGRESS' | 'WAITING_FOR_REQUESTER' | 'RESOLVED' | 'OPEN'
  const [transitionNote, setTransitionNote] = useState('');

  // History panel tab
  const [historyTab, setHistoryTab] = useState('status');

  const isLeadOrAdmin = user?.role === 'TEAM_LEAD' || user?.role === 'ADMIN';
  const isStaff = isStaffRole(user?.role);

  const loadTicket = useCallback(async () => {
    setError('');
    try {
      const data = await api.getTicket(id);
      setTicket(data.ticket);
      setAssignAgentId(data.ticket.assignedAgentId ? String(data.ticket.assignedAgentId) : '');
      setNewPriority(data.ticket.priority);
    } catch (err) {
      setError(err.message || 'Could not load ticket.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadTicket();
  }, [loadTicket]);

  useEffect(() => {
    if (isLeadOrAdmin) {
      api
        .getAgents()
        .then((d) => setAgents(d.agents || []))
        .catch(() => {});
    }
  }, [isLeadOrAdmin]);

  const showSuccess = (msg) => {
    setBanner(msg);
    setError('');
    setTimeout(() => setBanner(''), 5000);
  };

  const handleTakeOwnership = async () => {
    setBusy(true);
    setError('');
    try {
      const data = await api.takeTicket(ticket.id);
      setTicket(data.ticket);
      showSuccess('You now own this ticket. Status updated to Assigned.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAssign = async (e) => {
    e.preventDefault();
    if (!assignAgentId) return setError('Please choose an agent to assign.');
    setBusy(true);
    setError('');
    try {
      const data = await api.assignTicket(ticket.id, Number(assignAgentId), assignNote.trim());
      setTicket(data.ticket);
      setAssignNote('');
      showSuccess('Ticket assignment updated.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handlePriorityChange = async (e) => {
    e.preventDefault();
    if (!newPriority || newPriority === ticket.priority) return;
    setBusy(true);
    setError('');
    try {
      const data = await api.updatePriority(ticket.id, newPriority, priorityNote.trim());
      setTicket(data.ticket);
      setPriorityNote('');
      showSuccess(`Priority changed to ${newPriority}. SLA deadline recalculated.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleStatusSubmit = async (e) => {
    e.preventDefault();
    if (!pendingTransition) return;
    if (pendingTransition === 'RESOLVED' && transitionNote.trim().length < 3) {
      return setError('A resolution note is required to resolve this ticket.');
    }
    setBusy(true);
    setError('');
    try {
      const data = await api.updateStatus(ticket.id, pendingTransition, transitionNote.trim());
      setTicket(data.ticket);
      setPendingTransition(null);
      setTransitionNote('');
      showSuccess(`Ticket moved to ${STATUS_LABELS[data.ticket.status]}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleQuickStatus = async (nextStatus) => {
    if (nextStatus === 'RESOLVED' || nextStatus === 'OPEN') {
      setPendingTransition(nextStatus);
      setTransitionNote('');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const data = await api.updateStatus(ticket.id, nextStatus, '');
      setTicket(data.ticket);
      showSuccess(`Status updated to ${STATUS_LABELS[data.ticket.status]}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCommentFile = (candidate) => {
    setError('');
    if (!candidate) {
      setCommentFile(null);
      return;
    }
    const okExt = ['.jpg', '.jpeg', '.png', '.pdf'].some((ext) => candidate.name.toLowerCase().endsWith(ext));
    const okMime = ['image/jpeg', 'image/png', 'application/pdf'].includes(candidate.type);
    if (!okExt || !okMime) {
      setError('Only JPG, PNG, or PDF attachments are allowed.');
      if (msgFileRef.current) msgFileRef.current.value = '';
      return;
    }
    if (candidate.size > 5 * 1024 * 1024) {
      setError('Attachment must be 5 MB or smaller.');
      if (msgFileRef.current) msgFileRef.current.value = '';
      return;
    }
    setCommentFile(candidate);
  };

  const handlePostComment = async (e) => {
    e.preventDefault();
    if (!commentBody.trim() && !commentFile) {
      return setError('Write a message or attach a file before sending.');
    }
    const fd = new FormData();
    fd.append('body', commentBody.trim());
    if (commentFile) fd.append('attachment', commentFile);

    setBusy(true);
    setError('');
    try {
      await api.addMessage(ticket.id, fd);
      setCommentBody('');
      setCommentFile(null);
      if (msgFileRef.current) msgFileRef.current.value = '';
      await loadTicket();
      showSuccess('Message posted.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = async (att, inline = false) => {
    try {
      await downloadAttachment(ticket.id, att.id, att.originalName, inline);
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center">
        <AlertCircle className="mx-auto h-8 w-8 text-rose-600" />
        <h2 className="mt-3 text-lg font-bold text-slate-900">Unable to load ticket</h2>
        <p className="mt-1 text-sm text-rose-700">{error || 'Ticket not found.'}</p>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Go Back
        </button>
      </div>
    );
  }

  const isRequesterOwner = ticket.requesterId === user?.id;
  const isAssignedAgent = ticket.assignedAgentId === user?.id;
  const canTake = isStaff && ticket.status === 'OPEN' && !ticket.assignedAgentId;
  const canUpdateStatus = isLeadOrAdmin || (user?.role === 'AGENT' && isAssignedAgent);
  const canComment =
    (user?.role === 'REQUESTER' && isRequesterOwner) ||
    isLeadOrAdmin ||
    (user?.role === 'AGENT' && isAssignedAgent);
  const canReopen = ticket.status === 'RESOLVED' && isRequesterOwner;

  return (
    <div className="space-y-6">
      {/* Top breadcrumb & title */}
      <div>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-white">
                {ticket.referenceNumber}
              </span>
              <StatusBadge status={ticket.status} />
              <PriorityBadge priority={ticket.priority} />
              <SlaBadge ticket={ticket} />
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
              {ticket.subject}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Submitted by <span className="font-medium text-slate-700">{ticket.requester?.name}</span>{' '}
              in <span className="font-medium text-slate-700">{ticket.category?.name}</span> ·{' '}
              {formatDateTime(ticket.createdAt)}
            </p>
          </div>
        </div>
      </div>

      {/* Feedback banners */}
      {banner && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {banner}
          </span>
          <button type="button" onClick={() => setBanner('')} className="text-emerald-700 hover:text-emerald-900">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {error && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button type="button" onClick={() => setError('')} className="text-rose-600 hover:text-rose-900">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main 2-column layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left: Description, Resolution, Attachments, Thread */}
        <div className="space-y-6 lg:col-span-2">
          {/* Resolution Banner */}
          {ticket.status === 'RESOLVED' && ticket.resolutionNote && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-900">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Resolution Note
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-emerald-900/90">
                {ticket.resolutionNote}
              </p>
              <p className="mt-2 text-xs text-emerald-700">
                Resolved on {formatDateTime(ticket.resolvedAt)}
              </p>
            </div>
          )}

          {/* Ticket Description */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Original Request Description
            </h2>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
              {ticket.description}
            </p>

            {/* Attachments */}
            {ticket.attachments && ticket.attachments.length > 0 && (
              <div className="mt-6 border-t border-slate-100 pt-4">
                <h3 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <Paperclip className="h-3.5 w-3.5" />
                  Attachments ({ticket.attachments.length})
                </h3>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {ticket.attachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-white text-indigo-600 ring-1 ring-slate-200">
                          {att.mimeType === 'application/pdf' ? (
                            <FileText className="h-4 w-4" />
                          ) : (
                            <ImageIcon className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-800" title={att.originalName}>
                            {att.originalName}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {formatBytes(att.sizeBytes)} · {att.uploadedBy?.name}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDownload(att, true)}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-white hover:text-indigo-600"
                          title="Preview"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownload(att, false)}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-white hover:text-indigo-600"
                          title="Download"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Conversation Thread */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              Conversation & Updates ({ticket.messages?.length || 0})
            </h2>

            <div className="mt-5 space-y-4">
              {(!ticket.messages || ticket.messages.length === 0) && (
                <div className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500">
                  No updates or comments yet.
                </div>
              )}

              {ticket.messages?.map((msg) => {
                if (msg.type === 'SYSTEM') {
                  return (
                    <div key={msg.id} className="flex items-center gap-3 py-1">
                      <div className="h-px flex-1 bg-slate-100" />
                      <span className="text-xs text-slate-500">
                        {msg.body} · <span className="text-slate-400">{formatRelativeTime(msg.createdAt)}</span>
                      </span>
                      <div className="h-px flex-1 bg-slate-100" />
                    </div>
                  );
                }

                const isResolution = msg.type === 'RESOLUTION_NOTE';
                const isStatusUpdate = msg.type === 'STATUS_UPDATE';

                return (
                  <div
                    key={msg.id}
                    className={`rounded-xl border p-4 ${
                      isResolution
                        ? 'border-emerald-200 bg-emerald-50/50'
                        : isStatusUpdate
                          ? 'border-indigo-200 bg-indigo-50/40'
                          : 'border-slate-200 bg-slate-50/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-200 text-[11px] font-bold text-slate-700">
                          {msg.author?.name
                            ?.split(' ')
                            .map((p) => p[0])
                            .slice(0, 2)
                            .join('')}
                        </span>
                        <span className="text-sm font-semibold text-slate-900">
                          {msg.author?.name}
                        </span>
                        <RoleBadge role={msg.author?.role} />
                        {isResolution && (
                          <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                            Resolution
                          </span>
                        )}
                        {isStatusUpdate && (
                          <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                            Status Update
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-400" title={formatDateTime(msg.createdAt)}>
                        {formatDateTime(msg.createdAt)}
                      </span>
                    </div>

                    <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                      {msg.body}
                    </p>

                    {msg.attachments?.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {msg.attachments.map((att) => (
                          <button
                            key={att.id}
                            type="button"
                            onClick={() => handleDownload(att, false)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
                          >
                            <Paperclip className="h-3 w-3" />
                            {att.originalName} ({formatBytes(att.sizeBytes)})
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Reply composer */}
            <div className="mt-6 border-t border-slate-200 pt-5">
              {canComment ? (
                <form onSubmit={handlePostComment} className="space-y-3">
                  <label htmlFor="comment" className="block text-xs font-semibold text-slate-700">
                    Add a comment or update
                  </label>
                  <textarea
                    id="comment"
                    rows={3}
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder="Write a clear reply or progress update..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <input
                        ref={msgFileRef}
                        type="file"
                        accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                        className="hidden"
                        onChange={(e) => handleCommentFile(e.target.files?.[0] || null)}
                      />
                      <button
                        type="button"
                        onClick={() => msgFileRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Paperclip className="h-3.5 w-3.5" />
                        {commentFile ? commentFile.name : 'Attach file'}
                      </button>
                      {commentFile && (
                        <button
                          type="button"
                          onClick={() => handleCommentFile(null)}
                          className="text-xs text-rose-600 hover:underline"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                      Post Comment
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-800">
                  <span className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    {ticket.status === 'OPEN' && !ticket.assignedAgentId
                      ? 'Take ownership of this ticket before posting comments or changing status.'
                      : 'Only the assigned agent, team lead, admin, or ticket requester can comment.'}
                  </span>
                  {canTake && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleTakeOwnership}
                      className="shrink-0 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      Take Ownership
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Workflow Controls, Metadata, History */}
        <div className="space-y-6">
          {/* Workflow Actions Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Workflow Actions
            </h2>

            <div className="mt-4 space-y-3">
              {/* Take Ownership */}
              {canTake && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleTakeOwnership}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
                >
                  <UserPlus className="h-4 w-4" />
                  Take Ownership
                </button>
              )}

              {/* Valid status transitions for staff */}
              {canUpdateStatus && ticket.status === 'ASSIGNED' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleQuickStatus('IN_PROGRESS')}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-amber-600 disabled:opacity-60"
                >
                  <Play className="h-4 w-4" />
                  Start Working (In Progress)
                </button>
              )}

              {canUpdateStatus && ticket.status === 'IN_PROGRESS' && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleQuickStatus('WAITING_FOR_REQUESTER')}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-purple-200 bg-purple-50 px-4 py-2.5 text-sm font-semibold text-purple-700 transition hover:bg-purple-100 disabled:opacity-60"
                  >
                    <PauseCircle className="h-4 w-4" />
                    Wait for Requester
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleQuickStatus('RESOLVED')}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Resolve Ticket
                  </button>
                </>
              )}

              {canUpdateStatus && ticket.status === 'WAITING_FOR_REQUESTER' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleQuickStatus('IN_PROGRESS')}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-amber-600 disabled:opacity-60"
                >
                  <Play className="h-4 w-4" />
                  Resume In Progress
                </button>
              )}

              {/* Reopen (Requester ONLY when RESOLVED) */}
              {canReopen && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleQuickStatus('OPEN')}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-sky-300 bg-sky-50 px-4 py-2.5 text-sm font-semibold text-sky-800 transition hover:bg-sky-100 disabled:opacity-60"
                >
                  <RotateCcw className="h-4 w-4" />
                  Reopen Ticket
                </button>
              )}

              {/* Inline note box for Resolve / Reopen */}
              {pendingTransition && (
                <form
                  onSubmit={handleStatusSubmit}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2.5"
                >
                  <p className="text-xs font-bold text-slate-800">
                    {pendingTransition === 'RESOLVED'
                      ? 'Resolution Note (required)'
                      : 'Reason for Reopening (optional)'}
                  </p>
                  <textarea
                    rows={3}
                    required={pendingTransition === 'RESOLVED'}
                    value={transitionNote}
                    onChange={(e) => setTransitionNote(e.target.value)}
                    placeholder={
                      pendingTransition === 'RESOLVED'
                        ? 'Explain how the issue was resolved...'
                        : 'Let support know why this issue needs attention again...'
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPendingTransition(null);
                        setTransitionNote('');
                      }}
                      className="rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50 ${
                        pendingTransition === 'RESOLVED'
                          ? 'bg-emerald-600 hover:bg-emerald-700'
                          : 'bg-sky-600 hover:bg-sky-700'
                      }`}
                    >
                      {pendingTransition === 'RESOLVED' ? 'Confirm Resolve' : 'Confirm Reopen'}
                    </button>
                  </div>
                </form>
              )}

              {/* Message when no direct status action is available */}
              {!canTake && !canReopen && (!canUpdateStatus || ticket.status === 'RESOLVED' || ticket.status === 'OPEN') && (
                <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-500">
                  {ticket.status === 'RESOLVED'
                    ? 'This ticket is resolved. Only the requester can reopen it.'
                    : ticket.status === 'OPEN'
                      ? 'Waiting for a support agent to take ownership or a team lead to assign it.'
                      : 'No status transitions available for your role.'}
                </p>
              )}
            </div>

            {/* Assign / Reassign (Team Lead & Admin) */}
            {isLeadOrAdmin && ticket.status !== 'RESOLVED' && (
              <form onSubmit={handleAssign} className="mt-5 border-t border-slate-100 pt-4 space-y-2.5">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <UserCheck className="h-3.5 w-3.5 text-indigo-600" />
                  {ticket.assignedAgentId ? 'Reassign Agent' : 'Assign Agent'}
                </label>
                <select
                  value={assignAgentId}
                  onChange={(e) => setAssignAgentId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="">Select support agent...</option>
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.role.replace('_', ' ')})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={assignNote}
                  onChange={(e) => setAssignNote(e.target.value)}
                  placeholder="Optional assignment note"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy || !assignAgentId}
                  className="w-full rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
                >
                  {ticket.assignedAgentId ? 'Reassign Ticket' : 'Assign Ticket'}
                </button>
              </form>
            )}

            {/* Priority Selector (Team Lead & Admin) */}
            {isLeadOrAdmin && (
              <form onSubmit={handlePriorityChange} className="mt-5 border-t border-slate-100 pt-4 space-y-2.5">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Clock className="h-3.5 w-3.5 text-orange-500" />
                  Set Priority (updates SLA)
                </label>
                <select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="LOW">Low ({SLA_HOURS.LOW}h SLA)</option>
                  <option value="MEDIUM">Medium ({SLA_HOURS.MEDIUM}h SLA)</option>
                  <option value="HIGH">High ({SLA_HOURS.HIGH}h SLA)</option>
                  <option value="URGENT">Urgent ({SLA_HOURS.URGENT}h SLA)</option>
                </select>
                <input
                  type="text"
                  value={priorityNote}
                  onChange={(e) => setPriorityNote(e.target.value)}
                  placeholder="Optional reason for priority change"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy || newPriority === ticket.priority}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
                >
                  Update Priority
                </button>
              </form>
            )}
          </div>

          {/* Details Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Ticket Details
            </h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Reference</dt>
                <dd className="font-mono font-semibold text-slate-900">{ticket.referenceNumber}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Category</dt>
                <dd className="font-medium text-slate-900">{ticket.category?.name}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Requester</dt>
                <dd className="text-right font-medium text-slate-900">{ticket.requester?.name}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Assigned Agent</dt>
                <dd className="text-right font-medium text-slate-900">
                  {ticket.assignedAgent ? ticket.assignedAgent.name : <span className="italic text-slate-400">Unassigned</span>}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Created</dt>
                <dd className="text-right text-slate-700">{formatDateTime(ticket.createdAt)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">SLA Target ({SLA_HOURS[ticket.priority]}h)</dt>
                <dd className={`text-right font-medium ${ticket.isOverdue ? 'text-rose-600' : 'text-slate-700'}`}>
                  {formatDateTime(ticket.dueAt)}
                </dd>
              </div>
              {ticket.resolvedAt && (
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Resolved At</dt>
                  <dd className="text-right text-emerald-700">{formatDateTime(ticket.resolvedAt)}</dd>
                </div>
              )}
            </dl>
          </div>

          {/* History & Audit Trail Tabs */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <History className="h-3.5 w-3.5" />
              History & Audit Trail
            </div>

            <div className="mt-3 grid grid-cols-3 rounded-lg bg-slate-100 p-1 text-xs font-semibold">
              {[
                { key: 'status', label: 'Status' },
                { key: 'assignments', label: 'Owners' },
                { key: 'audit', label: 'Audit' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setHistoryTab(tab.key)}
                  className={`rounded-md py-1.5 transition ${
                    historyTab === tab.key
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="mt-4 max-h-96 space-y-3 overflow-y-auto pr-1">
              {historyTab === 'status' &&
                ticket.statusHistory?.map((h) => (
                  <div key={h.id} className="relative border-l-2 border-indigo-200 pl-3.5">
                    <span className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-indigo-500" />
                    <p className="text-xs font-semibold text-slate-900">
                      {h.fromStatus ? `${STATUS_LABELS[h.fromStatus]} → ` : ''}
                      {STATUS_LABELS[h.toStatus]}
                    </p>
                    {h.note && <p className="mt-0.5 text-xs text-slate-600">{h.note}</p>}
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {h.changedBy?.name} · {formatDateTime(h.createdAt)}
                    </p>
                  </div>
                ))}

              {historyTab === 'assignments' && (
                <>
                  {(!ticket.assignments || ticket.assignments.length === 0) && (
                    <p className="text-xs text-slate-500">No assignments recorded yet.</p>
                  )}
                  {ticket.assignments?.map((a) => (
                    <div key={a.id} className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                      <p className="text-xs font-semibold text-slate-900">
                        Assigned to {a.assignedTo?.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        By {a.assignedBy?.name} · {formatDateTime(a.createdAt)}
                      </p>
                      {a.note && <p className="mt-1 text-[11px] italic text-slate-500">{a.note}</p>}
                    </div>
                  ))}
                </>
              )}

              {historyTab === 'audit' &&
                ticket.auditLogs?.map((log) => (
                  <div key={log.id} className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold text-indigo-700">
                        {log.action}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {formatRelativeTime(log.createdAt)}
                      </span>
                    </div>
                    {(log.oldValue || log.newValue) && (
                      <p className="mt-1 text-[11px] font-medium text-slate-700">
                        {log.oldValue ? `${log.oldValue} → ` : ''}
                        {log.newValue}
                      </p>
                    )}
                    {log.details && <p className="mt-0.5 text-[11px] text-slate-500">{log.details}</p>}
                    <p className="mt-1 text-[10px] text-slate-400">
                      {log.actor?.name} · {formatDateTime(log.createdAt)}
                    </p>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

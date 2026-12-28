export const STATUS_LABELS = {
  OPEN: 'Open',
  ASSIGNED: 'Assigned',
  IN_PROGRESS: 'In Progress',
  WAITING_FOR_REQUESTER: 'Waiting for Requester',
  RESOLVED: 'Resolved',
};

export const PRIORITY_LABELS = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  URGENT: 'Urgent',
};

export const ROLE_LABELS = {
  REQUESTER: 'Requester',
  AGENT: 'Support Agent',
  TEAM_LEAD: 'Team Lead',
  ADMIN: 'Admin',
};

export const SLA_HOURS = {
  URGENT: 4,
  HIGH: 24,
  MEDIUM: 48,
  LOW: 72,
};

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeTime(value) {
  if (!value) return '—';
  const diffSec = Math.round((Date.now() - new Date(value).getTime()) / 1000);
  if (diffSec < 60) return 'just now';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return formatDateTime(value);
}

export function formatDurationHours(hours) {
  const abs = Math.abs(hours);
  if (abs < 1) {
    const mins = Math.max(1, Math.round(abs * 60));
    return `${mins}m`;
  }
  const h = Math.floor(abs);
  const m = Math.round((abs - h) * 60);
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getHomeRouteForRole(role) {
  switch (role) {
    case 'TEAM_LEAD':
    case 'ADMIN':
      return '/dashboard';
    case 'AGENT':
      return '/queue';
    default:
      return '/my-tickets';
  }
}

export function isStaffRole(role) {
  return role === 'AGENT' || role === 'TEAM_LEAD' || role === 'ADMIN';
}

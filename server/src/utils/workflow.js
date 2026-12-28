const { STATUSES, PRIORITIES, SLA_HOURS } = require('../config');

/**
 * Strict status flow:
 * Open -> Assigned -> In Progress -> Resolved
 * In Progress <-> Waiting for Requester
 * Resolved -> Open (requester only)
 * All other transitions are rejected.
 */
const ALLOWED_TRANSITIONS = {
  [STATUSES.OPEN]: [STATUSES.ASSIGNED],
  [STATUSES.ASSIGNED]: [STATUSES.IN_PROGRESS],
  [STATUSES.IN_PROGRESS]: [STATUSES.WAITING_FOR_REQUESTER, STATUSES.RESOLVED],
  [STATUSES.WAITING_FOR_REQUESTER]: [STATUSES.IN_PROGRESS],
  [STATUSES.RESOLVED]: [STATUSES.OPEN],
};

function isTransitionAllowed(fromStatus, toStatus) {
  if (fromStatus === toStatus) return false;
  const allowed = ALLOWED_TRANSITIONS[fromStatus] || [];
  return allowed.includes(toStatus);
}

function getAllowedNextStatuses(fromStatus) {
  return ALLOWED_TRANSITIONS[fromStatus] || [];
}

function computeDueAt(createdAt, priority) {
  const base = createdAt instanceof Date ? createdAt : new Date(createdAt);
  const hours = SLA_HOURS[priority] ?? SLA_HOURS[PRIORITIES.MEDIUM];
  return new Date(base.getTime() + hours * 60 * 60 * 1000);
}

function enrichTicketSla(ticket, now = new Date()) {
  if (!ticket) return ticket;
  const dueAtMs = new Date(ticket.dueAt).getTime();
  const nowMs = now.getTime();
  const isResolved = ticket.status === STATUSES.RESOLVED;
  const diffMs = dueAtMs - nowMs;
  const isOverdue = !isResolved && diffMs < 0;
  const hoursRemaining = isResolved ? null : Number((diffMs / (60 * 60 * 1000)).toFixed(2));
  const overdueByHours = isOverdue ? Number((Math.abs(diffMs) / (60 * 60 * 1000)).toFixed(2)) : 0;

  return {
    ...ticket,
    slaHours: SLA_HOURS[ticket.priority] ?? SLA_HOURS[PRIORITIES.MEDIUM],
    isOverdue,
    hoursRemaining,
    overdueByHours,
    allowedNextStatuses: getAllowedNextStatuses(ticket.status),
  };
}

/**
 * Generates unique sequential reference number: HD-YYYY-0001
 */
async function generateReferenceNumber(tx, date = new Date()) {
  const year = date.getFullYear();
  const prefix = `HD-${year}-`;
  const lastTicket = await tx.ticket.findFirst({
    where: {
      referenceNumber: {
        startsWith: prefix,
      },
    },
    orderBy: {
      referenceNumber: 'desc',
    },
    select: {
      referenceNumber: true,
    },
  });

  let nextSeq = 1;
  if (lastTicket && lastTicket.referenceNumber) {
    const parts = lastTicket.referenceNumber.split('-');
    const parsed = parseInt(parts[2], 10);
    if (!Number.isNaN(parsed)) {
      nextSeq = parsed + 1;
    }
  }
  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}

function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

module.exports = {
  ALLOWED_TRANSITIONS,
  isTransitionAllowed,
  getAllowedNextStatuses,
  computeDueAt,
  enrichTicketSla,
  generateReferenceNumber,
  sanitizeUser,
};

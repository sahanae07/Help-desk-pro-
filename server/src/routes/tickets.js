const fs = require('fs');
const path = require('path');
const express = require('express');
const prisma = require('../db');
const {
  ROLES,
  PRIORITIES,
  VALID_PRIORITIES,
  STATUSES,
  VALID_STATUSES,
  UPLOADS_DIR,
} = require('../config');
const { requireAuth, requireRole } = require('../middleware/auth');
const { uploadSingle, verifyUploadedFile, safeUnlink } = require('../middleware/upload');
const {
  isTransitionAllowed,
  getAllowedNextStatuses,
  computeDueAt,
  enrichTicketSla,
  generateReferenceNumber,
} = require('../utils/workflow');
const { logAudit } = require('../utils/audit');

const router = express.Router();

const ticketSummaryInclude = {
  category: { select: { id: true, name: true } },
  requester: { select: { id: true, name: true, email: true, role: true } },
  assignedAgent: { select: { id: true, name: true, email: true, role: true } },
  _count: {
    select: { messages: true, attachments: true },
  },
};

const ticketDetailInclude = {
  category: { select: { id: true, name: true, description: true } },
  requester: { select: { id: true, name: true, email: true, role: true } },
  assignedAgent: { select: { id: true, name: true, email: true, role: true } },
  messages: {
    orderBy: { createdAt: 'asc' },
    include: {
      author: { select: { id: true, name: true, email: true, role: true } },
      attachments: {
        include: {
          uploadedBy: { select: { id: true, name: true, role: true } },
        },
      },
    },
  },
  attachments: {
    orderBy: { createdAt: 'asc' },
    include: {
      uploadedBy: { select: { id: true, name: true, role: true } },
    },
  },
  assignments: {
    orderBy: { createdAt: 'desc' },
    include: {
      assignedTo: { select: { id: true, name: true, email: true, role: true } },
      assignedBy: { select: { id: true, name: true, email: true, role: true } },
    },
  },
  statusHistory: {
    orderBy: { createdAt: 'asc' },
    include: {
      changedBy: { select: { id: true, name: true, email: true, role: true } },
    },
  },
  auditLogs: {
    orderBy: { createdAt: 'desc' },
    include: {
      actor: { select: { id: true, name: true, email: true, role: true } },
    },
  },
};

async function findTicketByIdOrRef(idOrRef, include = undefined) {
  const str = String(idOrRef || '').trim();
  const isNumeric = /^\d+$/.test(str);
  return prisma.ticket.findFirst({
    where: isNumeric ? { id: parseInt(str, 10) } : { referenceNumber: str.toUpperCase() },
    include,
  });
}

function isStaff(role) {
  return role === ROLES.AGENT || role === ROLES.TEAM_LEAD || role === ROLES.ADMIN;
}

const PRIORITY_RANK = {
  URGENT: 1,
  HIGH: 2,
  MEDIUM: 3,
  LOW: 4,
};

// GET /api/tickets — List, search and filter tickets
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const where = {};

    // Strict ownership enforcement for requesters
    if (req.user.role === ROLES.REQUESTER) {
      where.requesterId = req.user.id;
    } else {
      const scope = String(req.query.scope || 'all').toLowerCase();
      if (scope === 'mine') {
        where.assignedAgentId = req.user.id;
      } else if (scope === 'unassigned') {
        where.assignedAgentId = null;
      }
    }

    const q = String(req.query.q || '').trim();
    const ticketNumber = String(req.query.ticketNumber || '').trim();
    if (ticketNumber) {
      where.referenceNumber = { contains: ticketNumber.toUpperCase() };
    } else if (q) {
      where.OR = [
        { referenceNumber: { contains: q.toUpperCase() } },
        { referenceNumber: { contains: q } },
        { subject: { contains: q } },
        { description: { contains: q } },
      ];
    }

    if (req.query.categoryId) {
      const catId = parseInt(req.query.categoryId, 10);
      if (!Number.isNaN(catId)) where.categoryId = catId;
    }

    if (req.query.priority) {
      const priority = String(req.query.priority).toUpperCase();
      if (VALID_PRIORITIES.includes(priority)) where.priority = priority;
    }

    if (req.query.status) {
      const status = String(req.query.status).toUpperCase();
      if (VALID_STATUSES.includes(status)) where.status = status;
    }

    if (req.query.assignedAgentId && isStaff(req.user.role)) {
      if (String(req.query.assignedAgentId).toLowerCase() === 'unassigned') {
        where.assignedAgentId = null;
      } else {
        const agentId = parseInt(req.query.assignedAgentId, 10);
        if (!Number.isNaN(agentId)) where.assignedAgentId = agentId;
      }
    }

    const now = new Date();
    if (req.query.overdue === 'true') {
      where.status = where.status ? where.status : { not: STATUSES.RESOLVED };
      where.dueAt = { lt: now };
    }

    let orderBy = { createdAt: 'desc' };
    const sort = String(req.query.sort || 'newest').toLowerCase();
    if (sort === 'oldest') orderBy = { createdAt: 'asc' };
    if (sort === 'due') orderBy = { dueAt: 'asc' };

    const tickets = await prisma.ticket.findMany({
      where,
      include: ticketSummaryInclude,
      orderBy,
    });

    let enriched = tickets.map((t) => enrichTicketSla(t, now));
    if (sort === 'priority') {
      enriched.sort((a, b) => {
        const diff = (PRIORITY_RANK[a.priority] || 9) - (PRIORITY_RANK[b.priority] || 9);
        if (diff !== 0) return diff;
        return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
      });
    }

    return res.json({ tickets: enriched, total: enriched.length });
  } catch (err) {
    return next(err);
  }
});

// POST /api/tickets — Create ticket with optional attachment (JPG, PNG, PDF, max 5MB)
router.post(
  '/',
  requireAuth,
  uploadSingle.single('attachment'),
  verifyUploadedFile,
  async (req, res, next) => {
    try {
      const categoryId = parseInt(req.body.categoryId, 10);
      const subject = String(req.body.subject || '').trim();
      const description = String(req.body.description || '').trim();
      const requestedPriority = req.body.priority
        ? String(req.body.priority).toUpperCase()
        : PRIORITIES.MEDIUM;

      if (Number.isNaN(categoryId)) {
        safeUnlink(req.file?.path);
        return res.status(400).json({ error: 'Please select a valid category.' });
      }
      if (subject.length < 4) {
        safeUnlink(req.file?.path);
        return res.status(400).json({ error: 'Subject must be at least 4 characters.' });
      }
      if (description.length < 10) {
        safeUnlink(req.file?.path);
        return res.status(400).json({ error: 'Description must be at least 10 characters.' });
      }
      if (!VALID_PRIORITIES.includes(requestedPriority)) {
        safeUnlink(req.file?.path);
        return res.status(400).json({
          error: `Invalid priority. Must be one of: ${VALID_PRIORITIES.join(', ')}`,
        });
      }

      const category = await prisma.category.findUnique({ where: { id: categoryId } });
      if (!category || !category.isActive) {
        safeUnlink(req.file?.path);
        return res.status(400).json({ error: 'Selected category is invalid or inactive.' });
      }

      const now = new Date();
      const dueAt = computeDueAt(now, requestedPriority);

      const ticket = await prisma.$transaction(async (tx) => {
        const referenceNumber = await generateReferenceNumber(tx, now);
        const created = await tx.ticket.create({
          data: {
            referenceNumber,
            subject,
            description,
            priority: requestedPriority,
            status: STATUSES.OPEN,
            categoryId: category.id,
            requesterId: req.user.id,
            dueAt,
            createdAt: now,
          },
        });

        await tx.statusHistory.create({
          data: {
            ticketId: created.id,
            changedById: req.user.id,
            fromStatus: null,
            toStatus: STATUSES.OPEN,
            note: 'Ticket submitted.',
            createdAt: now,
          },
        });

        await logAudit(tx, {
          ticketId: created.id,
          actorId: req.user.id,
          action: 'TICKET_CREATED',
          entityType: 'TICKET',
          entityId: String(created.id),
          newValue: STATUSES.OPEN,
          details: `Created ticket ${referenceNumber} (${requestedPriority}) in ${category.name}`,
        });

        if (req.file) {
          await tx.attachment.create({
            data: {
              ticketId: created.id,
              uploadedById: req.user.id,
              originalName: path.basename(req.file.originalname),
              storedName: req.file.filename,
              mimeType: req.file.mimetype.toLowerCase(),
              sizeBytes: req.file.size,
            },
          });

          await logAudit(tx, {
            ticketId: created.id,
            actorId: req.user.id,
            action: 'ATTACHMENT_UPLOADED',
            entityType: 'ATTACHMENT',
            entityId: req.file.filename,
            newValue: path.basename(req.file.originalname),
            details: `Uploaded attachment "${path.basename(req.file.originalname)}" (${req.file.size} bytes)`,
          });
        }

        return tx.ticket.findUnique({
          where: { id: created.id },
          include: ticketDetailInclude,
        });
      });

      return res.status(201).json({ ticket: enrichTicketSla(ticket, now) });
    } catch (err) {
      safeUnlink(req.file?.path);
      return next(err);
    }
  }
);

// GET /api/tickets/:id — Get full ticket detail with history, messages, attachments, audit log
router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const ticket = await findTicketByIdOrRef(req.params.id, ticketDetailInclude);
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found.' });
    }

    if (req.user.role === ROLES.REQUESTER && ticket.requesterId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied. You can only view your own tickets.' });
    }

    return res.json({ ticket: enrichTicketSla(ticket) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/tickets/:id/take — Support Agent (or Lead/Admin) takes ownership of an OPEN unassigned ticket
router.post(
  '/:id/take',
  requireAuth,
  requireRole(ROLES.AGENT, ROLES.TEAM_LEAD, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const existing = await findTicketByIdOrRef(req.params.id);
      if (!existing) {
        return res.status(404).json({ error: 'Ticket not found.' });
      }
      if (existing.status === STATUSES.RESOLVED) {
        return res.status(400).json({ error: 'Cannot take ownership of a resolved ticket.' });
      }
      if (existing.assignedAgentId && existing.assignedAgentId !== req.user.id) {
        return res.status(409).json({
          error: 'This ticket is already assigned to another agent. Ask a Team Lead to reassign it.',
        });
      }
      if (existing.assignedAgentId === req.user.id && existing.status !== STATUSES.OPEN) {
        return res.status(400).json({ error: 'You already own this ticket.' });
      }

      const now = new Date();
      const updated = await prisma.$transaction(async (tx) => {
        const nextStatus = existing.status === STATUSES.OPEN ? STATUSES.ASSIGNED : existing.status;

        await tx.ticket.update({
          where: { id: existing.id },
          data: {
            assignedAgentId: req.user.id,
            status: nextStatus,
            updatedAt: now,
          },
        });

        await tx.assignment.create({
          data: {
            ticketId: existing.id,
            assignedToId: req.user.id,
            assignedById: req.user.id,
            previousAgentId: existing.assignedAgentId,
            note: 'Agent took ownership from queue.',
            createdAt: now,
          },
        });

        await logAudit(tx, {
          ticketId: existing.id,
          actorId: req.user.id,
          action: 'TICKET_ASSIGNED',
          entityType: 'TICKET',
          entityId: String(existing.id),
          oldValue: existing.assignedAgentId ? String(existing.assignedAgentId) : 'Unassigned',
          newValue: req.user.name,
          details: `${req.user.name} took ownership of ticket ${existing.referenceNumber}`,
        });

        if (existing.status === STATUSES.OPEN) {
          await tx.statusHistory.create({
            data: {
              ticketId: existing.id,
              changedById: req.user.id,
              fromStatus: STATUSES.OPEN,
              toStatus: STATUSES.ASSIGNED,
              note: `${req.user.name} took ownership.`,
              createdAt: now,
            },
          });

          await logAudit(tx, {
            ticketId: existing.id,
            actorId: req.user.id,
            action: 'STATUS_CHANGED',
            entityType: 'TICKET',
            entityId: String(existing.id),
            oldValue: STATUSES.OPEN,
            newValue: STATUSES.ASSIGNED,
            details: `Status automatically moved to Assigned when ${req.user.name} took ownership.`,
          });
        }

        await tx.message.create({
          data: {
            ticketId: existing.id,
            authorId: req.user.id,
            type: 'SYSTEM',
            body: `${req.user.name} took ownership of this ticket.`,
            createdAt: now,
          },
        });

        return tx.ticket.findUnique({
          where: { id: existing.id },
          include: ticketDetailInclude,
        });
      });

      return res.json({ ticket: enrichTicketSla(updated) });
    } catch (err) {
      return next(err);
    }
  }
);

// POST /api/tickets/:id/assign — Team Lead or Admin assigns / reassigns ticket
router.post(
  '/:id/assign',
  requireAuth,
  requireRole(ROLES.TEAM_LEAD, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const existing = await findTicketByIdOrRef(req.params.id);
      if (!existing) {
        return res.status(404).json({ error: 'Ticket not found.' });
      }
      if (existing.status === STATUSES.RESOLVED) {
        return res.status(400).json({ error: 'Cannot assign or reassign a resolved ticket.' });
      }

      const agentId = parseInt(req.body.agentId, 10);
      const note = req.body.note ? String(req.body.note).trim() : null;
      if (Number.isNaN(agentId)) {
        return res.status(400).json({ error: 'Please select a valid agent.' });
      }

      const targetAgent = await prisma.user.findUnique({ where: { id: agentId } });
      if (!targetAgent || !targetAgent.isActive) {
        return res.status(404).json({ error: 'Target agent not found or inactive.' });
      }
      if (!isStaff(targetAgent.role)) {
        return res.status(400).json({ error: 'Tickets can only be assigned to support staff.' });
      }

      const previousAgent = existing.assignedAgentId
        ? await prisma.user.findUnique({ where: { id: existing.assignedAgentId } })
        : null;

      if (existing.assignedAgentId === targetAgent.id && existing.status !== STATUSES.OPEN) {
        return res.status(400).json({ error: `Ticket is already assigned to ${targetAgent.name}.` });
      }

      const now = new Date();
      const updated = await prisma.$transaction(async (tx) => {
        const nextStatus = existing.status === STATUSES.OPEN ? STATUSES.ASSIGNED : existing.status;

        await tx.ticket.update({
          where: { id: existing.id },
          data: {
            assignedAgentId: targetAgent.id,
            status: nextStatus,
            updatedAt: now,
          },
        });

        await tx.assignment.create({
          data: {
            ticketId: existing.id,
            assignedToId: targetAgent.id,
            assignedById: req.user.id,
            previousAgentId: existing.assignedAgentId,
            note: note || (previousAgent ? `Reassigned from ${previousAgent.name} to ${targetAgent.name}.` : `Assigned to ${targetAgent.name}.`),
            createdAt: now,
          },
        });

        await logAudit(tx, {
          ticketId: existing.id,
          actorId: req.user.id,
          action: previousAgent ? 'TICKET_REASSIGNED' : 'TICKET_ASSIGNED',
          entityType: 'TICKET',
          entityId: String(existing.id),
          oldValue: previousAgent ? previousAgent.name : 'Unassigned',
          newValue: targetAgent.name,
          details: note || `${previousAgent ? 'Reassigned' : 'Assigned'} to ${targetAgent.name}`,
        });

        if (existing.status === STATUSES.OPEN) {
          await tx.statusHistory.create({
            data: {
              ticketId: existing.id,
              changedById: req.user.id,
              fromStatus: STATUSES.OPEN,
              toStatus: STATUSES.ASSIGNED,
              note: note || `Assigned to ${targetAgent.name}.`,
              createdAt: now,
            },
          });

          await logAudit(tx, {
            ticketId: existing.id,
            actorId: req.user.id,
            action: 'STATUS_CHANGED',
            entityType: 'TICKET',
            entityId: String(existing.id),
            oldValue: STATUSES.OPEN,
            newValue: STATUSES.ASSIGNED,
            details: `Status moved to Assigned (${targetAgent.name}).`,
          });
        }

        const msgBody = previousAgent
          ? `Ticket reassigned from ${previousAgent.name} to ${targetAgent.name} by ${req.user.name}.${note ? ` Note: ${note}` : ''}`
          : `Ticket assigned to ${targetAgent.name} by ${req.user.name}.${note ? ` Note: ${note}` : ''}`;

        await tx.message.create({
          data: {
            ticketId: existing.id,
            authorId: req.user.id,
            type: 'SYSTEM',
            body: msgBody,
            createdAt: now,
          },
        });

        return tx.ticket.findUnique({
          where: { id: existing.id },
          include: ticketDetailInclude,
        });
      });

      return res.json({ ticket: enrichTicketSla(updated) });
    } catch (err) {
      return next(err);
    }
  }
);

// PATCH /api/tickets/:id/priority — Team Lead or Admin updates ticket priority (recomputes SLA dueAt)
router.patch(
  '/:id/priority',
  requireAuth,
  requireRole(ROLES.TEAM_LEAD, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const existing = await findTicketByIdOrRef(req.params.id);
      if (!existing) {
        return res.status(404).json({ error: 'Ticket not found.' });
      }

      const priority = String(req.body.priority || '').toUpperCase();
      const note = req.body.note ? String(req.body.note).trim() : null;
      if (!VALID_PRIORITIES.includes(priority)) {
        return res.status(400).json({
          error: `Invalid priority. Must be one of: ${VALID_PRIORITIES.join(', ')}`,
        });
      }
      if (priority === existing.priority) {
        return res.status(400).json({ error: `Ticket priority is already ${priority}.` });
      }

      const newDueAt = computeDueAt(existing.createdAt, priority);
      const now = new Date();

      const updated = await prisma.$transaction(async (tx) => {
        await tx.ticket.update({
          where: { id: existing.id },
          data: {
            priority,
            dueAt: newDueAt,
            updatedAt: now,
          },
        });

        await logAudit(tx, {
          ticketId: existing.id,
          actorId: req.user.id,
          action: 'PRIORITY_CHANGED',
          entityType: 'TICKET',
          entityId: String(existing.id),
          oldValue: existing.priority,
          newValue: priority,
          details: note || `Priority changed from ${existing.priority} to ${priority} (SLA updated).`,
        });

        await tx.message.create({
          data: {
            ticketId: existing.id,
            authorId: req.user.id,
            type: 'SYSTEM',
            body: `Priority changed from ${existing.priority} to ${priority} by ${req.user.name}.${note ? ` Note: ${note}` : ''}`,
            createdAt: now,
          },
        });

        return tx.ticket.findUnique({
          where: { id: existing.id },
          include: ticketDetailInclude,
        });
      });

      return res.json({ ticket: enrichTicketSla(updated) });
    } catch (err) {
      return next(err);
    }
  }
);

// PATCH /api/tickets/:id/status — Strict workflow status transitions
router.patch('/:id/status', requireAuth, async (req, res, next) => {
  try {
    const existing = await findTicketByIdOrRef(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Ticket not found.' });
    }

    const toStatus = String(req.body.status || '').toUpperCase();
    const note = req.body.note ? String(req.body.note).trim() : '';

    if (!VALID_STATUSES.includes(toStatus)) {
      return res.status(400).json({
        error: `Invalid status "${toStatus}". Must be one of: ${VALID_STATUSES.join(', ')}`,
      });
    }

    if (!isTransitionAllowed(existing.status, toStatus)) {
      const allowed = getAllowedNextStatuses(existing.status);
      return res.status(400).json({
        error: `Invalid status transition: ${existing.status} -> ${toStatus}. Allowed next status(es): ${allowed.join(', ') || 'none'}.`,
      });
    }

    // Reopening a RESOLVED ticket is allowed for the ticket's REQUESTER only
    if (existing.status === STATUSES.RESOLVED && toStatus === STATUSES.OPEN) {
      if (existing.requesterId !== req.user.id) {
        return res.status(403).json({
          error: 'Only the ticket requester can reopen a resolved ticket.',
        });
      }

      const now = new Date();
      const updated = await prisma.$transaction(async (tx) => {
        await tx.ticket.update({
          where: { id: existing.id },
          data: {
            status: STATUSES.OPEN,
            assignedAgentId: null,
            resolvedAt: null,
            updatedAt: now,
          },
        });

        await tx.statusHistory.create({
          data: {
            ticketId: existing.id,
            changedById: req.user.id,
            fromStatus: STATUSES.RESOLVED,
            toStatus: STATUSES.OPEN,
            note: note || 'Ticket reopened by requester.',
            createdAt: now,
          },
        });

        await tx.message.create({
          data: {
            ticketId: existing.id,
            authorId: req.user.id,
            type: 'STATUS_UPDATE',
            body: note ? `Ticket reopened: ${note}` : 'Ticket reopened by requester.',
            createdAt: now,
          },
        });

        await logAudit(tx, {
          ticketId: existing.id,
          actorId: req.user.id,
          action: 'TICKET_REOPENED',
          entityType: 'TICKET',
          entityId: String(existing.id),
          oldValue: STATUSES.RESOLVED,
          newValue: STATUSES.OPEN,
          details: note || 'Requester reopened resolved ticket (returned to Open queue).',
        });

        return tx.ticket.findUnique({
          where: { id: existing.id },
          include: ticketDetailInclude,
        });
      });

      return res.json({ ticket: enrichTicketSla(updated) });
    }

    // OPEN -> ASSIGNED must go through /take or /assign so an owner is recorded
    if (existing.status === STATUSES.OPEN && toStatus === STATUSES.ASSIGNED) {
      return res.status(400).json({
        error: 'To move a ticket from Open to Assigned, take ownership or assign an agent.',
      });
    }

    // All other transitions require Support Agent (owner), Team Lead, or Admin
    if (req.user.role === ROLES.REQUESTER) {
      return res.status(403).json({
        error: 'Requesters cannot perform this status change.',
      });
    }
    if (req.user.role === ROLES.AGENT && existing.assignedAgentId !== req.user.id) {
      return res.status(403).json({
        error: 'Support agents can only update the status of their own assigned tickets.',
      });
    }

    // Resolution note is mandatory to resolve
    if (toStatus === STATUSES.RESOLVED && note.length < 3) {
      return res.status(400).json({
        error: 'A resolution note is required to mark a ticket as Resolved.',
      });
    }

    const now = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      await tx.ticket.update({
        where: { id: existing.id },
        data: {
          status: toStatus,
          ...(toStatus === STATUSES.RESOLVED
            ? { resolvedAt: now, resolutionNote: note }
            : {}),
          updatedAt: now,
        },
      });

      await tx.statusHistory.create({
        data: {
          ticketId: existing.id,
          changedById: req.user.id,
          fromStatus: existing.status,
          toStatus,
          note: note || `Status changed from ${existing.status} to ${toStatus}.`,
          createdAt: now,
        },
      });

      await tx.message.create({
        data: {
          ticketId: existing.id,
          authorId: req.user.id,
          type: toStatus === STATUSES.RESOLVED ? 'RESOLUTION_NOTE' : 'STATUS_UPDATE',
          body:
            toStatus === STATUSES.RESOLVED
              ? note
              : note
                ? `Status changed to ${toStatus.replace(/_/g, ' ')}: ${note}`
                : `Status changed from ${existing.status.replace(/_/g, ' ')} to ${toStatus.replace(/_/g, ' ')}.`,
          createdAt: now,
        },
      });

      await logAudit(tx, {
        ticketId: existing.id,
        actorId: req.user.id,
        action: toStatus === STATUSES.RESOLVED ? 'TICKET_RESOLVED' : 'STATUS_CHANGED',
        entityType: 'TICKET',
        entityId: String(existing.id),
        oldValue: existing.status,
        newValue: toStatus,
        details: note || `Status updated from ${existing.status} to ${toStatus}.`,
      });

      return tx.ticket.findUnique({
        where: { id: existing.id },
        include: ticketDetailInclude,
      });
    });

    return res.json({ ticket: enrichTicketSla(updated) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/tickets/:id/messages — Add comment (and optional attachment)
router.post(
  '/:id/messages',
  requireAuth,
  uploadSingle.single('attachment'),
  verifyUploadedFile,
  async (req, res, next) => {
    try {
      const existing = await findTicketByIdOrRef(req.params.id);
      if (!existing) {
        safeUnlink(req.file?.path);
        return res.status(404).json({ error: 'Ticket not found.' });
      }

      if (req.user.role === ROLES.REQUESTER && existing.requesterId !== req.user.id) {
        safeUnlink(req.file?.path);
        return res.status(403).json({ error: 'Access denied. You can only comment on your own tickets.' });
      }
      if (req.user.role === ROLES.AGENT && existing.assignedAgentId !== req.user.id) {
        safeUnlink(req.file?.path);
        return res.status(403).json({
          error: 'Support agents can only comment on tickets assigned to them. Take ownership first.',
        });
      }

      const body = String(req.body.body || '').trim();
      if (!body && !req.file) {
        return res.status(400).json({ error: 'Please enter a comment or attach a file.' });
      }

      const now = new Date();
      const message = await prisma.$transaction(async (tx) => {
        const msg = await tx.message.create({
          data: {
            ticketId: existing.id,
            authorId: req.user.id,
            type: 'COMMENT',
            body: body || `Uploaded attachment: ${path.basename(req.file.originalname)}`,
            createdAt: now,
          },
        });

        await tx.ticket.update({
          where: { id: existing.id },
          data: { updatedAt: now },
        });

        if (req.file) {
          await tx.attachment.create({
            data: {
              ticketId: existing.id,
              messageId: msg.id,
              uploadedById: req.user.id,
              originalName: path.basename(req.file.originalname),
              storedName: req.file.filename,
              mimeType: req.file.mimetype.toLowerCase(),
              sizeBytes: req.file.size,
              createdAt: now,
            },
          });

          await logAudit(tx, {
            ticketId: existing.id,
            actorId: req.user.id,
            action: 'ATTACHMENT_UPLOADED',
            entityType: 'ATTACHMENT',
            entityId: req.file.filename,
            newValue: path.basename(req.file.originalname),
            details: `Uploaded attachment "${path.basename(req.file.originalname)}"`,
          });
        }

        await logAudit(tx, {
          ticketId: existing.id,
          actorId: req.user.id,
          action: 'COMMENT_ADDED',
          entityType: 'MESSAGE',
          entityId: String(msg.id),
          details: `Added comment on ${existing.referenceNumber}`,
        });

        return tx.message.findUnique({
          where: { id: msg.id },
          include: {
            author: { select: { id: true, name: true, email: true, role: true } },
            attachments: {
              include: { uploadedBy: { select: { id: true, name: true, role: true } } },
            },
          },
        });
      });

      return res.status(201).json({ message });
    } catch (err) {
      safeUnlink(req.file?.path);
      return next(err);
    }
  }
);

// POST /api/tickets/:id/attachments — Upload standalone attachment to ticket
router.post(
  '/:id/attachments',
  requireAuth,
  uploadSingle.single('attachment'),
  verifyUploadedFile,
  async (req, res, next) => {
    try {
      const existing = await findTicketByIdOrRef(req.params.id);
      if (!existing) {
        safeUnlink(req.file?.path);
        return res.status(404).json({ error: 'Ticket not found.' });
      }
      if (req.user.role === ROLES.REQUESTER && existing.requesterId !== req.user.id) {
        safeUnlink(req.file?.path);
        return res.status(403).json({ error: 'Access denied.' });
      }
      if (req.user.role === ROLES.AGENT && existing.assignedAgentId !== req.user.id) {
        safeUnlink(req.file?.path);
        return res.status(403).json({ error: 'Support agents can only upload attachments to their own tickets.' });
      }
      if (!req.file) {
        return res.status(400).json({ error: 'Please select a JPG, PNG, or PDF file to upload.' });
      }

      const attachment = await prisma.$transaction(async (tx) => {
        const created = await tx.attachment.create({
          data: {
            ticketId: existing.id,
            uploadedById: req.user.id,
            originalName: path.basename(req.file.originalname),
            storedName: req.file.filename,
            mimeType: req.file.mimetype.toLowerCase(),
            sizeBytes: req.file.size,
          },
          include: {
            uploadedBy: { select: { id: true, name: true, role: true } },
          },
        });

        await logAudit(tx, {
          ticketId: existing.id,
          actorId: req.user.id,
          action: 'ATTACHMENT_UPLOADED',
          entityType: 'ATTACHMENT',
          entityId: String(created.id),
          newValue: created.originalName,
          details: `Uploaded attachment "${created.originalName}" (${created.sizeBytes} bytes)`,
        });

        return created;
      });

      return res.status(201).json({ attachment });
    } catch (err) {
      safeUnlink(req.file?.path);
      return next(err);
    }
  }
);

// GET /api/tickets/:id/attachments/:attachmentId/download — Secure download
router.get('/:id/attachments/:attachmentId/download', requireAuth, async (req, res, next) => {
  try {
    const ticket = await findTicketByIdOrRef(req.params.id);
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found.' });
    }
    if (req.user.role === ROLES.REQUESTER && ticket.requesterId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const attachmentId = parseInt(req.params.attachmentId, 10);
    if (Number.isNaN(attachmentId)) {
      return res.status(400).json({ error: 'Invalid attachment ID.' });
    }

    const attachment = await prisma.attachment.findFirst({
      where: { id: attachmentId, ticketId: ticket.id },
    });
    if (!attachment) {
      return res.status(404).json({ error: 'Attachment not found.' });
    }

    const filePath = path.resolve(UPLOADS_DIR, path.basename(attachment.storedName));
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Attachment file is missing on server.' });
    }

    const disposition = req.query.inline === '1' ? 'inline' : 'attachment';
    const safeDownloadName = attachment.originalName.replace(/["\r\n]/g, '_');
    res.setHeader('Content-Type', attachment.mimeType);
    res.setHeader('Content-Disposition', `${disposition}; filename="${safeDownloadName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.sendFile(filePath);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;

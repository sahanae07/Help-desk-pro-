const express = require('express');
const prisma = require('../db');
const { ROLES, STATUSES, VALID_PRIORITIES, VALID_STATUSES, SLA_HOURS } = require('../config');
const { requireAuth, requireRole } = require('../middleware/auth');
const { enrichTicketSla } = require('../utils/workflow');

const router = express.Router();

// Team Lead & Admin Dashboard metrics
router.get('/', requireAuth, requireRole(ROLES.TEAM_LEAD, ROLES.ADMIN), async (_req, res, next) => {
  try {
    const now = new Date();

    const [tickets, agents, categories, recentAudit] = await Promise.all([
      prisma.ticket.findMany({
        include: {
          category: { select: { id: true, name: true } },
          requester: { select: { id: true, name: true, email: true } },
          assignedAgent: { select: { id: true, name: true, email: true, role: true } },
        },
        orderBy: { dueAt: 'asc' },
      }),
      prisma.user.findMany({
        where: {
          role: { in: [ROLES.AGENT, ROLES.TEAM_LEAD, ROLES.ADMIN] },
          isActive: true,
        },
        select: { id: true, name: true, email: true, role: true },
        orderBy: { name: 'asc' },
      }),
      prisma.category.findMany({
        orderBy: { name: 'asc' },
        select: { id: true, name: true, isActive: true },
      }),
      prisma.auditLog.findMany({
        take: 15,
        orderBy: { createdAt: 'desc' },
        include: {
          actor: { select: { id: true, name: true, role: true } },
          ticket: { select: { id: true, referenceNumber: true } },
        },
      }),
    ]);

    const enriched = tickets.map((t) => enrichTicketSla(t, now));

    const pendingTickets = enriched.filter((t) => t.status !== STATUSES.RESOLVED);
    const overdueTickets = pendingTickets
      .filter((t) => t.isOverdue)
      .sort((a, b) => b.overdueByHours - a.overdueByHours);
    const unassignedTickets = pendingTickets.filter((t) => !t.assignedAgentId);
    const resolvedTickets = enriched.filter((t) => t.status === STATUSES.RESOLVED);

    // Status counts
    const byStatus = {};
    for (const s of VALID_STATUSES) byStatus[s] = 0;
    for (const t of enriched) byStatus[t.status] = (byStatus[t.status] || 0) + 1;

    // Priority counts (pending vs total)
    const byPriority = VALID_PRIORITIES.map((priority) => {
      const all = enriched.filter((t) => t.priority === priority);
      const pending = all.filter((t) => t.status !== STATUSES.RESOLVED);
      const overdue = pending.filter((t) => t.isOverdue);
      return {
        priority,
        slaHours: SLA_HOURS[priority],
        total: all.length,
        pending: pending.length,
        overdue: overdue.length,
      };
    });

    // Category breakdown
    const byCategory = categories.map((c) => {
      const catTickets = enriched.filter((t) => t.categoryId === c.id);
      const pending = catTickets.filter((t) => t.status !== STATUSES.RESOLVED);
      const overdue = pending.filter((t) => t.isOverdue);
      return {
        id: c.id,
        name: c.name,
        isActive: c.isActive,
        total: catTickets.length,
        pending: pending.length,
        overdue: overdue.length,
      };
    });

    // Workload per agent
    const agentWorkload = agents.map((agent) => {
      const mine = enriched.filter((t) => t.assignedAgentId === agent.id);
      const active = mine.filter((t) => t.status !== STATUSES.RESOLVED);
      const overdue = active.filter((t) => t.isOverdue);
      const resolved = mine.filter((t) => t.status === STATUSES.RESOLVED);
      const assigned = mine.filter((t) => t.status === STATUSES.ASSIGNED);
      const inProgress = mine.filter((t) => t.status === STATUSES.IN_PROGRESS);
      const waiting = mine.filter((t) => t.status === STATUSES.WAITING_FOR_REQUESTER);

      return {
        id: agent.id,
        name: agent.name,
        email: agent.email,
        role: agent.role,
        activeCount: active.length,
        overdueCount: overdue.length,
        resolvedCount: resolved.length,
        assignedCount: assigned.length,
        inProgressCount: inProgress.length,
        waitingCount: waiting.length,
      };
    });

    agentWorkload.sort((a, b) => b.activeCount - a.activeCount || b.overdueCount - a.overdueCount);

    return res.json({
      summary: {
        totalTickets: enriched.length,
        pendingCount: pendingTickets.length,
        overdueCount: overdueTickets.length,
        unassignedCount: unassignedTickets.length,
        resolvedCount: resolvedTickets.length,
        slaComplianceRate:
          enriched.length === 0
            ? 100
            : Math.round(((enriched.length - overdueTickets.length) / enriched.length) * 100),
      },
      slaRules: SLA_HOURS,
      byStatus,
      byPriority,
      byCategory,
      agentWorkload,
      overdueTickets,
      recentAudit,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;

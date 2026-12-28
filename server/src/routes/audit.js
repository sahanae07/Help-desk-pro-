const express = require('express');
const prisma = require('../db');
const { ROLES } = require('../config');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// Global audit trail (Admin & Team Lead)
router.get('/', requireAuth, requireRole(ROLES.ADMIN, ROLES.TEAM_LEAD), async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 300);
    const action = req.query.action ? String(req.query.action).toUpperCase() : undefined;

    const where = {};
    if (action) where.action = action;

    const logs = await prisma.auditLog.findMany({
      where,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        actor: { select: { id: true, name: true, email: true, role: true } },
        ticket: { select: { id: true, referenceNumber: true, subject: true } },
      },
    });

    return res.json({ logs });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;

const express = require('express');
const bcrypt = require('bcryptjs');
const prisma = require('../db');
const { ROLES, VALID_ROLES } = require('../config');
const { requireAuth, requireRole } = require('../middleware/auth');
const { sanitizeUser } = require('../utils/workflow');
const { logAudit } = require('../utils/audit');

const router = express.Router();

// Assignable agents list (Agents, Team Leads, Admins) for filters and assignment dropdowns
router.get('/agents', requireAuth, requireRole(ROLES.AGENT, ROLES.TEAM_LEAD, ROLES.ADMIN), async (_req, res, next) => {
  try {
    const agents = await prisma.user.findMany({
      where: {
        role: { in: [ROLES.AGENT, ROLES.TEAM_LEAD, ROLES.ADMIN] },
        isActive: true,
      },
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
      },
    });
    return res.json({ agents });
  } catch (err) {
    return next(err);
  }
});

// List all users (Admin only)
router.get('/', requireAuth, requireRole(ROLES.ADMIN), async (req, res, next) => {
  try {
    const search = String(req.query.q || '').trim();
    const roleFilter = req.query.role ? String(req.query.role).toUpperCase() : undefined;

    const where = {};
    if (roleFilter && VALID_ROLES.includes(roleFilter)) {
      where.role = roleFilter;
    }
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { email: { contains: search } },
      ];
    }

    const users = await prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: {
            requestedTickets: true,
            assignedTickets: true,
          },
        },
      },
    });

    return res.json({
      users: users.map((u) => ({
        ...sanitizeUser(u),
        requestedCount: u._count.requestedTickets,
        assignedCount: u._count.assignedTickets,
      })),
    });
  } catch (err) {
    return next(err);
  }
});

// Create user (Admin only)
router.post('/', requireAuth, requireRole(ROLES.ADMIN), async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const role = String(req.body.role || ROLES.REQUESTER).toUpperCase();

    if (!name || name.length < 2) {
      return res.status(400).json({ error: 'Name must be at least 2 characters.' });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'A valid email address is required.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    if (!VALID_ROLES.includes(role)) {
      return res.status(400).json({ error: `Invalid role. Must be one of: ${VALID_ROLES.join(', ')}` });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { name, email, passwordHash, role, isActive: true },
    });

    await logAudit(prisma, {
      actorId: req.user.id,
      action: 'USER_CREATED',
      entityType: 'USER',
      entityId: String(user.id),
      newValue: `${user.email} (${user.role})`,
      details: `Admin created user ${user.name} with role ${user.role}`,
    });

    return res.status(201).json({ user: sanitizeUser(user) });
  } catch (err) {
    return next(err);
  }
});

// Update user role, name, status, or reset password (Admin only)
router.patch('/:id', requireAuth, requireRole(ROLES.ADMIN), async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const data = {};
    const changes = [];

    if (req.body.name !== undefined) {
      const name = String(req.body.name).trim();
      if (name.length < 2) {
        return res.status(400).json({ error: 'Name must be at least 2 characters.' });
      }
      data.name = name;
    }

    if (req.body.role !== undefined) {
      const role = String(req.body.role).toUpperCase();
      if (!VALID_ROLES.includes(role)) {
        return res.status(400).json({ error: `Invalid role. Must be one of: ${VALID_ROLES.join(', ')}` });
      }
      if (id === req.user.id && role !== ROLES.ADMIN) {
        return res.status(400).json({ error: 'You cannot remove your own Admin role.' });
      }
      if (role !== existing.role) {
        data.role = role;
        changes.push(`role ${existing.role} -> ${role}`);
      }
    }

    if (req.body.isActive !== undefined) {
      const isActive = Boolean(req.body.isActive);
      if (id === req.user.id && !isActive) {
        return res.status(400).json({ error: 'You cannot deactivate your own account.' });
      }
      if (isActive !== existing.isActive) {
        data.isActive = isActive;
        changes.push(`active ${existing.isActive} -> ${isActive}`);
      }
    }

    if (req.body.password !== undefined && String(req.body.password).length > 0) {
      const password = String(req.body.password);
      if (password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters.' });
      }
      data.passwordHash = await bcrypt.hash(password, 10);
      changes.push('password reset');
    }

    const updated = await prisma.user.update({ where: { id }, data });

    if (changes.length > 0 || req.body.name !== undefined) {
      await logAudit(prisma, {
        actorId: req.user.id,
        action: data.role ? 'USER_ROLE_CHANGED' : 'USER_UPDATED',
        entityType: 'USER',
        entityId: String(updated.id),
        oldValue: existing.role,
        newValue: updated.role,
        details: `Updated ${updated.email}: ${changes.join(', ') || 'profile details'}`,
      });
    }

    return res.json({ user: sanitizeUser(updated) });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;

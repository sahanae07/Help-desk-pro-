const express = require('express');
const prisma = require('../db');
const { ROLES } = require('../config');
const { requireAuth, requireRole } = require('../middleware/auth');
const { logAudit } = require('../utils/audit');

const router = express.Router();

// List categories (authenticated users see active; Admin can pass ?includeInactive=true)
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const includeInactive = req.query.includeInactive === 'true' && req.user.role === ROLES.ADMIN;
    const categories = await prisma.category.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: { tickets: true },
        },
      },
    });
    return res.json({ categories });
  } catch (err) {
    return next(err);
  }
});

// Create category (Admin only)
router.post('/', requireAuth, requireRole(ROLES.ADMIN), async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const description = req.body.description ? String(req.body.description).trim() : null;

    if (!name || name.length < 2) {
      return res.status(400).json({ error: 'Category name must be at least 2 characters.' });
    }

    const category = await prisma.category.create({
      data: { name, description, isActive: true },
      include: { _count: { select: { tickets: true } } },
    });

    await logAudit(prisma, {
      actorId: req.user.id,
      action: 'CATEGORY_CREATED',
      entityType: 'CATEGORY',
      entityId: String(category.id),
      newValue: category.name,
      details: `Created category "${category.name}"`,
    });

    return res.status(201).json({ category });
  } catch (err) {
    return next(err);
  }
});

// Update category (Admin only)
router.patch('/:id', requireAuth, requireRole(ROLES.ADMIN), async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Invalid category ID.' });
    }

    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Category not found.' });
    }

    const data = {};
    if (req.body.name !== undefined) {
      const name = String(req.body.name).trim();
      if (name.length < 2) {
        return res.status(400).json({ error: 'Category name must be at least 2 characters.' });
      }
      data.name = name;
    }
    if (req.body.description !== undefined) {
      data.description = req.body.description ? String(req.body.description).trim() : null;
    }
    if (req.body.isActive !== undefined) {
      data.isActive = Boolean(req.body.isActive);
    }

    const category = await prisma.category.update({
      where: { id },
      data,
      include: { _count: { select: { tickets: true } } },
    });

    await logAudit(prisma, {
      actorId: req.user.id,
      action: 'CATEGORY_UPDATED',
      entityType: 'CATEGORY',
      entityId: String(category.id),
      oldValue: `${existing.name} (active=${existing.isActive})`,
      newValue: `${category.name} (active=${category.isActive})`,
      details: `Updated category "${category.name}"`,
    });

    return res.json({ category });
  } catch (err) {
    return next(err);
  }
});

// Delete category if unused (Admin only)
router.delete('/:id', requireAuth, requireRole(ROLES.ADMIN), async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Invalid category ID.' });
    }

    const existing = await prisma.category.findUnique({
      where: { id },
      include: { _count: { select: { tickets: true } } },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Category not found.' });
    }
    if (existing._count.tickets > 0) {
      return res.status(409).json({
        error: 'Cannot delete a category with existing tickets. Deactivate it instead.',
      });
    }

    await prisma.category.delete({ where: { id } });

    await logAudit(prisma, {
      actorId: req.user.id,
      action: 'CATEGORY_DELETED',
      entityType: 'CATEGORY',
      entityId: String(id),
      oldValue: existing.name,
      details: `Deleted unused category "${existing.name}"`,
    });

    return res.json({ deleted: true, id });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;

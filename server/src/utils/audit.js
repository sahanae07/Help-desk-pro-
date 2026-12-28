async function logAudit(tx, { ticketId = null, actorId, action, entityType, entityId, oldValue = null, newValue = null, details = null }) {
  return tx.auditLog.create({
    data: {
      ticketId,
      actorId,
      action,
      entityType,
      entityId: String(entityId),
      oldValue: oldValue === null || oldValue === undefined ? null : String(oldValue),
      newValue: newValue === null || newValue === undefined ? null : String(newValue),
      details,
    },
  });
}

module.exports = { logAudit };

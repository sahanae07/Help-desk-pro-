const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const ROLES = {
  REQUESTER: 'REQUESTER',
  AGENT: 'AGENT',
  TEAM_LEAD: 'TEAM_LEAD',
  ADMIN: 'ADMIN',
};

const VALID_ROLES = Object.values(ROLES);

const PRIORITIES = {
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
  URGENT: 'URGENT',
};

const VALID_PRIORITIES = Object.values(PRIORITIES);

const STATUSES = {
  OPEN: 'OPEN',
  ASSIGNED: 'ASSIGNED',
  IN_PROGRESS: 'IN_PROGRESS',
  WAITING_FOR_REQUESTER: 'WAITING_FOR_REQUESTER',
  RESOLVED: 'RESOLVED',
};

const VALID_STATUSES = Object.values(STATUSES);

const SLA_HOURS = {
  URGENT: 4,
  HIGH: 24,
  MEDIUM: 48,
  LOW: 72,
};

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME_TYPES = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'application/pdf': ['.pdf'],
};

const DEV_FALLBACK_SECRET = 'helpdesk-pro-dev-secret-change-in-production';
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const JWT_SECRET = process.env.JWT_SECRET || DEV_FALLBACK_SECRET;

if (IS_PRODUCTION && JWT_SECRET === DEV_FALLBACK_SECRET) {
  console.warn(
    '[Security] WARNING: JWT_SECRET is using the insecure default value. Set a strong random JWT_SECRET environment variable!'
  );
}

const SHOW_DEMO_ACCOUNTS =
  process.env.SHOW_DEMO_ACCOUNTS !== undefined
    ? process.env.SHOW_DEMO_ACCOUNTS.toLowerCase() === 'true'
    : !IS_PRODUCTION;

module.exports = {
  IS_PRODUCTION,
  PORT: Number(process.env.PORT) || 4000,
  JWT_SECRET,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '24h',
  CLIENT_ORIGIN: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  UPLOADS_DIR: process.env.UPLOADS_DIR || path.join(__dirname, '..', 'uploads'),
  SHOW_DEMO_ACCOUNTS,
  ROLES,
  VALID_ROLES,
  PRIORITIES,
  VALID_PRIORITIES,
  STATUSES,
  VALID_STATUSES,
  SLA_HOURS,
  MAX_ATTACHMENT_BYTES,
  ALLOWED_MIME_TYPES,
};

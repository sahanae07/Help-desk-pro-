const fs = require('fs');
const os = require('os');
const path = require('path');
const { execSync } = require('child_process');
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

// Create isolated temp DB & uploads directory BEFORE loading app/prisma
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'helpdesk-pro-test-'));
const testDbPath = path.join(tmpDir, 'test.db');
const testUploadsDir = path.join(tmpDir, 'uploads');
fs.mkdirSync(testUploadsDir, { recursive: true });

process.env.DATABASE_URL = `file:${testDbPath.replace(/\\/g, '/')}`;
process.env.JWT_SECRET = 'test-secret-key-for-helpdesk-pro';
process.env.UPLOADS_DIR = testUploadsDir;

const serverRoot = path.join(__dirname, '..');
execSync('npx prisma db push --skip-generate', {
  cwd: serverRoot,
  env: { ...process.env },
  stdio: 'pipe',
});

const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const prisma = require('../src/db');
const { computeDueAt } = require('../src/utils/workflow');

// Valid minimal magic-byte buffers
const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const VALID_PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF\n');
const FAKE_JPG = Buffer.from('not really a jpeg image at all');
const OVERSIZED_PNG = Buffer.concat([VALID_PNG, Buffer.alloc(5 * 1024 * 1024 + 1024)]);

const tokens = {};
const users = {};
let catIT;
let catBilling;
let mainTicket;
let otherReqTicket;

async function login(email, password) {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  assert.equal(res.status, 200, `Login failed for ${email}: ${JSON.stringify(res.body)}`);
  return res.body.token;
}

describe('HelpDesk Pro API Tests', () => {
  before(async () => {
    const hash = await bcrypt.hash('Pass123!', 10);
    users.admin = await prisma.user.create({
      data: { name: 'Test Admin', email: 'admin@test.local', passwordHash: hash, role: 'ADMIN' },
    });
    users.lead = await prisma.user.create({
      data: { name: 'Test Lead', email: 'lead@test.local', passwordHash: hash, role: 'TEAM_LEAD' },
    });
    users.agent1 = await prisma.user.create({
      data: { name: 'Agent One', email: 'agent1@test.local', passwordHash: hash, role: 'AGENT' },
    });
    users.agent2 = await prisma.user.create({
      data: { name: 'Agent Two', email: 'agent2@test.local', passwordHash: hash, role: 'AGENT' },
    });
    users.req1 = await prisma.user.create({
      data: { name: 'Requester One', email: 'req1@test.local', passwordHash: hash, role: 'REQUESTER' },
    });
    users.req2 = await prisma.user.create({
      data: { name: 'Requester Two', email: 'req2@test.local', passwordHash: hash, role: 'REQUESTER' },
    });

    catIT = await prisma.category.create({ data: { name: 'IT Support', description: 'Tech issues' } });
    catBilling = await prisma.category.create({ data: { name: 'Billing', description: 'Invoice issues' } });

    tokens.admin = await login('admin@test.local', 'Pass123!');
    tokens.lead = await login('lead@test.local', 'Pass123!');
    tokens.agent1 = await login('agent1@test.local', 'Pass123!');
    tokens.agent2 = await login('agent2@test.local', 'Pass123!');
    tokens.req1 = await login('req1@test.local', 'Pass123!');
    tokens.req2 = await login('req2@test.local', 'Pass123!');
  });

  after(async () => {
    await prisma.$disconnect();
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore Windows temp file lock
    }
  });

  describe('Auth & Self-Registration', () => {
    it('rejects unauthenticated requests to protected endpoints', async () => {
      const res = await request(app).get('/api/tickets');
      assert.equal(res.status, 401);
    });

    it('rejects invalid credentials', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'req1@test.local', password: 'wrong' });
      assert.equal(res.status, 401);
    });

    it('forces self-registered users to REQUESTER role even if ADMIN is sent', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'New Person',
          email: 'newperson@test.local',
          password: 'Password123!',
          role: 'ADMIN',
        });
      assert.equal(res.status, 201);
      assert.equal(res.body.user.role, 'REQUESTER');
      assert.equal(res.body.user.passwordHash, undefined);
    });
  });

  describe('Ticket Creation & Attachment Restrictions', () => {
    it('creates a ticket with unique HD-YYYY-XXXX reference and valid PNG attachment', async () => {
      const res = await request(app)
        .post('/api/tickets')
        .set('Authorization', `Bearer ${tokens.req1}`)
        .field('categoryId', String(catIT.id))
        .field('priority', 'HIGH')
        .field('subject', 'VPN disconnects every five minutes')
        .field('description', 'My office VPN drops repeatedly when joining meetings.')
        .attach('attachment', VALID_PNG, { filename: 'screenshot.png', contentType: 'image/png' });

      assert.equal(res.status, 201);
      const year = new Date().getFullYear();
      assert.match(res.body.ticket.referenceNumber, new RegExp(`^HD-${year}-\\d{4}$`));
      assert.equal(res.body.ticket.status, 'OPEN');
      assert.equal(res.body.ticket.attachments.length, 1);
      assert.equal(res.body.ticket.attachments[0].mimeType, 'image/png');
      assert.equal(res.body.ticket.statusHistory.length, 1);
      assert.equal(res.body.ticket.auditLogs.length, 2); // created + attachment
      mainTicket = res.body.ticket;
    });

    it('accepts a valid PDF attachment', async () => {
      const res = await request(app)
        .post('/api/tickets')
        .set('Authorization', `Bearer ${tokens.req2}`)
        .field('categoryId', String(catBilling.id))
        .field('priority', 'URGENT')
        .field('subject', 'Double charge on invoice 4412')
        .field('description', 'Please refund the duplicate charge attached as PDF.')
        .attach('attachment', VALID_PDF, { filename: 'invoice.pdf', contentType: 'application/pdf' });

      assert.equal(res.status, 201);
      assert.equal(res.body.ticket.attachments[0].mimeType, 'application/pdf');
      otherReqTicket = res.body.ticket;
    });

    it('rejects unsupported file types (.txt / .exe)', async () => {
      const res = await request(app)
        .post('/api/tickets')
        .set('Authorization', `Bearer ${tokens.req1}`)
        .field('categoryId', String(catIT.id))
        .field('subject', 'Trying bad attachment')
        .field('description', 'This request attaches a forbidden script file.')
        .attach('attachment', Buffer.from('echo hi'), { filename: 'notes.txt', contentType: 'text/plain' });

      assert.equal(res.status, 400);
      assert.match(res.body.error, /JPG, PNG, or PDF/i);
    });

    it('rejects fake JPG files whose content fails magic-byte check', async () => {
      const res = await request(app)
        .post('/api/tickets')
        .set('Authorization', `Bearer ${tokens.req1}`)
        .field('categoryId', String(catIT.id))
        .field('subject', 'Trying disguised file')
        .field('description', 'Disguised text file renamed to .jpg should be rejected.')
        .attach('attachment', FAKE_JPG, { filename: 'fake.jpg', contentType: 'image/jpeg' });

      assert.equal(res.status, 400);
      assert.match(res.body.error, /Invalid file content/i);
    });

    it('rejects attachments exceeding 5 MB', async () => {
      const res = await request(app)
        .post('/api/tickets')
        .set('Authorization', `Bearer ${tokens.req1}`)
        .field('categoryId', String(catIT.id))
        .field('subject', 'Oversized attachment test')
        .field('description', 'Testing that files over 5 MB are strictly rejected.')
        .attach('attachment', OVERSIZED_PNG, { filename: 'huge.png', contentType: 'image/png' });

      assert.equal(res.status, 400);
      assert.match(res.body.error, /5 MB/i);
    });
  });

  describe('Role-Based Access Control', () => {
    it('prevents requester from viewing another requester ticket or attachment', async () => {
      const viewRes = await request(app)
        .get(`/api/tickets/${otherReqTicket.id}`)
        .set('Authorization', `Bearer ${tokens.req1}`);
      assert.equal(viewRes.status, 403);

      const attId = otherReqTicket.attachments[0].id;
      const dlRes = await request(app)
        .get(`/api/tickets/${otherReqTicket.id}/attachments/${attId}/download`)
        .set('Authorization', `Bearer ${tokens.req1}`);
      assert.equal(dlRes.status, 403);
    });

    it('allows owning requester to download their own attachment', async () => {
      const attId = mainTicket.attachments[0].id;
      const dlRes = await request(app)
        .get(`/api/tickets/${mainTicket.id}/attachments/${attId}/download`)
        .set('Authorization', `Bearer ${tokens.req1}`);
      assert.equal(dlRes.status, 200);
      assert.match(dlRes.headers['content-type'], /image\/png/);
    });

    it('prevents requester from commenting on another requester ticket', async () => {
      const res = await request(app)
        .post(`/api/tickets/${otherReqTicket.id}/messages`)
        .set('Authorization', `Bearer ${tokens.req1}`)
        .field('body', 'Trying to hijack thread');
      assert.equal(res.status, 403);
    });

    it('prevents requester from taking, assigning, prioritizing, dashboard, or admin endpoints', async () => {
      assert.equal(
        (await request(app).post(`/api/tickets/${mainTicket.id}/take`).set('Authorization', `Bearer ${tokens.req1}`)).status,
        403
      );
      assert.equal(
        (await request(app).post(`/api/tickets/${mainTicket.id}/assign`).set('Authorization', `Bearer ${tokens.req1}`).send({ agentId: users.agent1.id })).status,
        403
      );
      assert.equal(
        (await request(app).patch(`/api/tickets/${mainTicket.id}/priority`).set('Authorization', `Bearer ${tokens.req1}`).send({ priority: 'URGENT' })).status,
        403
      );
      assert.equal(
        (await request(app).get('/api/dashboard').set('Authorization', `Bearer ${tokens.req1}`)).status,
        403
      );
      assert.equal(
        (await request(app).get('/api/users').set('Authorization', `Bearer ${tokens.req1}`)).status,
        403
      );
    });

    it('prevents agent from accessing team dashboard, assign, priority, or admin routes', async () => {
      assert.equal(
        (await request(app).get('/api/dashboard').set('Authorization', `Bearer ${tokens.agent1}`)).status,
        403
      );
      assert.equal(
        (await request(app).post(`/api/tickets/${mainTicket.id}/assign`).set('Authorization', `Bearer ${tokens.agent1}`).send({ agentId: users.agent2.id })).status,
        403
      );
      assert.equal(
        (await request(app).patch(`/api/tickets/${mainTicket.id}/priority`).set('Authorization', `Bearer ${tokens.agent1}`).send({ priority: 'LOW' })).status,
        403
      );
      assert.equal(
        (await request(app).get('/api/users').set('Authorization', `Bearer ${tokens.agent1}`)).status,
        403
      );
    });

    it('prevents team lead from accessing admin-only user and category management', async () => {
      assert.equal(
        (await request(app).get('/api/users').set('Authorization', `Bearer ${tokens.lead}`)).status,
        403
      );
      assert.equal(
        (await request(app).post('/api/categories').set('Authorization', `Bearer ${tokens.lead}`).send({ name: 'Nope' })).status,
        403
      );
      assert.equal(
        (await request(app).get('/api/dashboard').set('Authorization', `Bearer ${tokens.lead}`)).status,
        200
      );
    });
  });

  describe('Status Workflow & Invalid Transitions', () => {
    it('rejects skipping straight from OPEN to IN_PROGRESS, WAITING, or RESOLVED', async () => {
      for (const badStatus of ['IN_PROGRESS', 'WAITING_FOR_REQUESTER', 'RESOLVED', 'OPEN']) {
        const res = await request(app)
          .patch(`/api/tickets/${mainTicket.id}/status`)
          .set('Authorization', `Bearer ${tokens.agent1}`)
          .send({ status: badStatus, note: 'Attempting invalid jump' });
        assert.equal(res.status, 400, `Expected 400 for OPEN -> ${badStatus}`);
      }
    });

    it('allows Agent One to take ownership (OPEN -> ASSIGNED) and blocks Agent Two', async () => {
      const takeRes = await request(app)
        .post(`/api/tickets/${mainTicket.id}/take`)
        .set('Authorization', `Bearer ${tokens.agent1}`);
      assert.equal(takeRes.status, 200);
      assert.equal(takeRes.body.ticket.status, 'ASSIGNED');
      assert.equal(takeRes.body.ticket.assignedAgentId, users.agent1.id);

      const secondTake = await request(app)
        .post(`/api/tickets/${mainTicket.id}/take`)
        .set('Authorization', `Bearer ${tokens.agent2}`);
      assert.equal(secondTake.status, 409);

      const otherAgentComment = await request(app)
        .post(`/api/tickets/${mainTicket.id}/messages`)
        .set('Authorization', `Bearer ${tokens.agent2}`)
        .field('body', 'Unowned agent comment');
      assert.equal(otherAgentComment.status, 403);
    });

    it('rejects ASSIGNED -> RESOLVED and ASSIGNED -> WAITING_FOR_REQUESTER', async () => {
      for (const badStatus of ['RESOLVED', 'WAITING_FOR_REQUESTER', 'OPEN']) {
        const res = await request(app)
          .patch(`/api/tickets/${mainTicket.id}/status`)
          .set('Authorization', `Bearer ${tokens.agent1}`)
          .send({ status: badStatus, note: 'Invalid skip' });
        assert.equal(res.status, 400);
      }
    });

    it('walks full valid lifecycle including waiting, mandatory resolution note, and requester reopen', async () => {
      // ASSIGNED -> IN_PROGRESS
      let res = await request(app)
        .patch(`/api/tickets/${mainTicket.id}/status`)
        .set('Authorization', `Bearer ${tokens.agent1}`)
        .send({ status: 'IN_PROGRESS', note: 'Checking VPN logs' });
      assert.equal(res.status, 200);
      assert.equal(res.body.ticket.status, 'IN_PROGRESS');

      // IN_PROGRESS -> WAITING_FOR_REQUESTER
      res = await request(app)
        .patch(`/api/tickets/${mainTicket.id}/status`)
        .set('Authorization', `Bearer ${tokens.agent1}`)
        .send({ status: 'WAITING_FOR_REQUESTER', note: 'Please share client version' });
      assert.equal(res.status, 200);
      assert.equal(res.body.ticket.status, 'WAITING_FOR_REQUESTER');

      // WAITING_FOR_REQUESTER -> RESOLVED must be rejected
      res = await request(app)
        .patch(`/api/tickets/${mainTicket.id}/status`)
        .set('Authorization', `Bearer ${tokens.agent1}`)
        .send({ status: 'RESOLVED', note: 'Should fail' });
      assert.equal(res.status, 400);

      // WAITING_FOR_REQUESTER -> IN_PROGRESS
      res = await request(app)
        .patch(`/api/tickets/${mainTicket.id}/status`)
        .set('Authorization', `Bearer ${tokens.agent1}`)
        .send({ status: 'IN_PROGRESS', note: 'Received client version' });
      assert.equal(res.status, 200);

      // IN_PROGRESS -> RESOLVED WITHOUT note must fail
      res = await request(app)
        .patch(`/api/tickets/${mainTicket.id}/status`)
        .set('Authorization', `Bearer ${tokens.agent1}`)
        .send({ status: 'RESOLVED', note: '' });
      assert.equal(res.status, 400);
      assert.match(res.body.error, /resolution note/i);

      // IN_PROGRESS -> RESOLVED WITH note succeeds
      res = await request(app)
        .patch(`/api/tickets/${mainTicket.id}/status`)
        .set('Authorization', `Bearer ${tokens.agent1}`)
        .send({ status: 'RESOLVED', note: 'Updated VPN profile and verified stable connection.' });
      assert.equal(res.status, 200);
      assert.equal(res.body.ticket.status, 'RESOLVED');
      assert.ok(res.body.ticket.resolutionNote);
      assert.ok(res.body.ticket.resolvedAt);

      // Agent and non-owning requester CANNOT reopen
      assert.equal(
        (await request(app).patch(`/api/tickets/${mainTicket.id}/status`).set('Authorization', `Bearer ${tokens.agent1}`).send({ status: 'OPEN' })).status,
        403
      );
      assert.equal(
        (await request(app).patch(`/api/tickets/${mainTicket.id}/status`).set('Authorization', `Bearer ${tokens.req2}`).send({ status: 'OPEN' })).status,
        403
      );

      // Owning requester CAN reopen RESOLVED -> OPEN
      res = await request(app)
        .patch(`/api/tickets/${mainTicket.id}/status`)
        .set('Authorization', `Bearer ${tokens.req1}`)
        .send({ status: 'OPEN', note: 'Disconnected again this morning' });
      assert.equal(res.status, 200);
      assert.equal(res.body.ticket.status, 'OPEN');
      assert.equal(res.body.ticket.assignedAgentId, null);
      assert.equal(res.body.ticket.resolvedAt, null);
      assert.ok(res.body.ticket.statusHistory.length >= 6);
    });

    it('allows Team Lead to assign, reassign, and update priority (recomputing SLA)', async () => {
      const assignRes = await request(app)
        .post(`/api/tickets/${mainTicket.id}/assign`)
        .set('Authorization', `Bearer ${tokens.lead}`)
        .send({ agentId: users.agent2.id, note: 'Escalating to network specialist' });
      assert.equal(assignRes.status, 200);
      assert.equal(assignRes.body.ticket.status, 'ASSIGNED');
      assert.equal(assignRes.body.ticket.assignedAgentId, users.agent2.id);

      const oldDue = new Date(assignRes.body.ticket.dueAt).getTime();
      const prioRes = await request(app)
        .patch(`/api/tickets/${mainTicket.id}/priority`)
        .set('Authorization', `Bearer ${tokens.lead}`)
        .send({ priority: 'URGENT', note: 'Blocking remote office' });
      assert.equal(prioRes.status, 200);
      assert.equal(prioRes.body.ticket.priority, 'URGENT');
      assert.ok(new Date(prioRes.body.ticket.dueAt).getTime() < oldDue);
    });
  });

  describe('Ticket Search, Filters & SLA Overdue Detection', () => {
    before(async () => {
      // Backdate otherReqTicket so it is overdue (URGENT > 4h)
      const sixHoursAgo = new Date(Date.now() - 6 * 60 * 60 * 1000);
      await prisma.ticket.update({
        where: { id: otherReqTicket.id },
        data: { createdAt: sixHoursAgo, dueAt: computeDueAt(sixHoursAgo, 'URGENT') },
      });
    });

    it('searches by exact reference number', async () => {
      const res = await request(app)
        .get(`/api/tickets?q=${mainTicket.referenceNumber}`)
        .set('Authorization', `Bearer ${tokens.agent1}`);
      assert.equal(res.status, 200);
      assert.equal(res.body.tickets.length, 1);
      assert.equal(res.body.tickets[0].id, mainTicket.id);
    });

    it('filters by category, priority, status, and assigned agent', async () => {
      const res = await request(app)
        .get(`/api/tickets?categoryId=${catBilling.id}&priority=URGENT&status=OPEN&assignedAgentId=unassigned`)
        .set('Authorization', `Bearer ${tokens.lead}`);
      assert.equal(res.status, 200);
      assert.equal(res.body.tickets.length, 1);
      assert.equal(res.body.tickets[0].id, otherReqTicket.id);
    });

    it('scopes requester search strictly to their own tickets', async () => {
      const res = await request(app)
        .get(`/api/tickets?q=${otherReqTicket.referenceNumber}`)
        .set('Authorization', `Bearer ${tokens.req1}`);
      assert.equal(res.status, 200);
      assert.equal(res.body.tickets.length, 0);
    });

    it('reports overdue tickets and agent workload accurately on dashboard', async () => {
      const res = await request(app)
        .get('/api/dashboard')
        .set('Authorization', `Bearer ${tokens.lead}`);
      assert.equal(res.status, 200);
      assert.equal(res.body.summary.overdueCount, 1);
      assert.equal(res.body.overdueTickets[0].id, otherReqTicket.id);
      assert.equal(res.body.overdueTickets[0].isOverdue, true);
      const agent2Load = res.body.agentWorkload.find((a) => a.id === users.agent2.id);
      assert.equal(agent2Load.activeCount, 1);
    });
  });

  describe('Admin Management & Account Deactivation', () => {
    it('allows Admin to create categories and manage users', async () => {
      const catRes = await request(app)
        .post('/api/categories')
        .set('Authorization', `Bearer ${tokens.admin}`)
        .send({ name: 'Security', description: 'Security incidents' });
      assert.equal(catRes.status, 201);

      const newUserRes = await request(app)
        .post('/api/users')
        .set('Authorization', `Bearer ${tokens.admin}`)
        .send({ name: 'Temp Agent', email: 'temp@test.local', password: 'Password1!', role: 'AGENT' });
      assert.equal(newUserRes.status, 201);
      const tempToken = await login('temp@test.local', 'Password1!');

      // Deactivate user -> existing token rejected & login rejected
      const deactRes = await request(app)
        .patch(`/api/users/${newUserRes.body.user.id}`)
        .set('Authorization', `Bearer ${tokens.admin}`)
        .send({ isActive: false });
      assert.equal(deactRes.status, 200);

      assert.equal(
        (await request(app).get('/api/auth/me').set('Authorization', `Bearer ${tempToken}`)).status,
        401
      );
      assert.equal(
        (await request(app).post('/api/auth/login').send({ email: 'temp@test.local', password: 'Password1!' })).status,
        403
      );
    });
  });
});

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const { computeDueAt } = require('../src/utils/workflow');

const prisma = new PrismaClient();

function hoursAgo(hours) {
  return new Date(Date.now() - hours * 60 * 60 * 1000);
}

async function main() {
  console.log('Seeding HelpDesk Pro database...');

  const existingTickets = await prisma.ticket.count();
  if (existingTickets > 0) {
    console.log('Database already contains tickets. Ensuring demo accounts & categories exist...');
  }

  const demoUsers = [
    { name: 'Alice Morgan', email: 'admin@helpdesk.local', password: 'Admin123!', role: 'ADMIN' },
    { name: 'Marcus Chen', email: 'lead@helpdesk.local', password: 'Lead123!', role: 'TEAM_LEAD' },
    { name: 'Priya Nair', email: 'agent@helpdesk.local', password: 'Agent123!', role: 'AGENT' },
    { name: 'Daniel Brooks', email: 'agent2@helpdesk.local', password: 'Agent123!', role: 'AGENT' },
    { name: 'Sarah Patel', email: 'requester@helpdesk.local', password: 'Requester123!', role: 'REQUESTER' },
    { name: 'Liam OConnor', email: 'requester2@helpdesk.local', password: 'Requester123!', role: 'REQUESTER' },
  ];

  const usersByEmail = {};
  for (const u of demoUsers) {
    const hash = await bcrypt.hash(u.password, 10);
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { name: u.name, role: u.role, isActive: true },
      create: {
        name: u.name,
        email: u.email,
        passwordHash: hash,
        role: u.role,
        isActive: true,
      },
    });
    usersByEmail[u.email] = user;
  }

  const categoryDefs = [
    { name: 'IT Support', description: 'Software, email, network, and workstation issues.' },
    { name: 'Billing & Payments', description: 'Invoices, refunds, duplicate charges, and subscription issues.' },
    { name: 'Account & Access', description: 'Login problems, password resets, SSO, and permissions.' },
    { name: 'Service Complaint', description: 'Delays, escalations, and customer service complaints.' },
    { name: 'Facilities', description: 'Office maintenance, access badges, HVAC, and workspace requests.' },
    { name: 'Hardware Request', description: 'Laptops, monitors, docking stations, and peripherals.' },
  ];

  const categoriesByName = {};
  for (const c of categoryDefs) {
    const cat = await prisma.category.upsert({
      where: { name: c.name },
      update: { description: c.description, isActive: true },
      create: c,
    });
    categoriesByName[c.name] = cat;
  }

  if (existingTickets > 0) {
    console.log('Seed completed (existing tickets preserved).');
    return;
  }

  const admin = usersByEmail['admin@helpdesk.local'];
  const lead = usersByEmail['lead@helpdesk.local'];
  const agent1 = usersByEmail['agent@helpdesk.local'];
  const agent2 = usersByEmail['agent2@helpdesk.local'];
  const req1 = usersByEmail['requester@helpdesk.local'];
  const req2 = usersByEmail['requester2@helpdesk.local'];

  const year = new Date().getFullYear();

  const seedTickets = [
    {
      referenceNumber: `HD-${year}-0001`,
      subject: 'Unable to access payroll portal after MFA reset',
      description: 'After resetting my authenticator app on a new phone, the SSO login loops back to the MFA prompt and locks my account for 15 minutes. I need access before Friday payroll cut-off.',
      priority: 'URGENT',
      status: 'IN_PROGRESS',
      category: 'Account & Access',
      requester: req1,
      assignedAgent: agent1,
      createdAt: hoursAgo(6), // Overdue (Urgent = 4h)
      messages: [
        { author: agent1, type: 'STATUS_UPDATE', body: 'Status changed from Assigned to In Progress. Checking SSO identity logs with security.', offsetHours: 4.5 },
        { author: req1, type: 'COMMENT', body: 'Thank you! My employee ID is EMP-4082 if that helps speed up the lookup.', offsetHours: 4 },
      ],
      history: [
        { from: null, to: 'OPEN', by: req1, note: 'Ticket submitted by requester.', offsetHours: 6 },
        { from: 'OPEN', to: 'ASSIGNED', by: lead, note: 'Assigned to Priya Nair (Urgent payroll impact).', offsetHours: 5.5 },
        { from: 'ASSIGNED', to: 'IN_PROGRESS', by: agent1, note: 'Investigating MFA token desync.', offsetHours: 4.5 },
      ],
      assignedBy: lead,
    },
    {
      referenceNumber: `HD-${year}-0002`,
      subject: 'Duplicate invoice charge for October subscription',
      description: 'Our corporate card was billed twice for invoice #INV-9921 ($1,450 each). Please verify the duplicate transaction and issue a refund receipt to accounting.',
      priority: 'HIGH',
      status: 'WAITING_FOR_REQUESTER',
      category: 'Billing & Payments',
      requester: req1,
      assignedAgent: agent2,
      createdAt: hoursAgo(30), // Overdue (High = 24h)
      messages: [
        { author: agent2, type: 'STATUS_UPDATE', body: 'I located one settled charge and one pending authorization. Could you confirm the last 4 digits of the card and attach the bank statement?', offsetHours: 12 },
      ],
      history: [
        { from: null, to: 'OPEN', by: req1, note: 'Ticket submitted by requester.', offsetHours: 30 },
        { from: 'OPEN', to: 'ASSIGNED', by: lead, note: 'Assigned to Daniel Brooks for billing reconciliation.', offsetHours: 28 },
        { from: 'ASSIGNED', to: 'IN_PROGRESS', by: agent2, note: 'Pulling payment gateway settlement records.', offsetHours: 20 },
        { from: 'IN_PROGRESS', to: 'WAITING_FOR_REQUESTER', by: agent2, note: 'Awaiting card confirmation from requester.', offsetHours: 12 },
      ],
      assignedBy: lead,
    },
    {
      referenceNumber: `HD-${year}-0003`,
      subject: 'Wi-Fi keeps dropping in 3rd floor East conference room',
      description: 'During video calls in Room 3B, laptops lose connection every 10 minutes and switch to cellular. Affects client demos happening this week.',
      priority: 'HIGH',
      status: 'OPEN',
      category: 'IT Support',
      requester: req2,
      assignedAgent: null,
      createdAt: hoursAgo(5),
      messages: [],
      history: [
        { from: null, to: 'OPEN', by: req2, note: 'Ticket submitted by requester.', offsetHours: 5 },
      ],
    },
    {
      referenceNumber: `HD-${year}-0004`,
      subject: 'Replacement USB-C docking station requested',
      description: 'My desk docking station stopped outputting to the secondary HDMI monitor after yesterday’s power blink. The laptop charges slowly through it.',
      priority: 'MEDIUM',
      status: 'ASSIGNED',
      category: 'Hardware Request',
      requester: req2,
      assignedAgent: agent1,
      createdAt: hoursAgo(10),
      messages: [
        { author: lead, type: 'SYSTEM', body: 'Ticket assigned to Priya Nair.', offsetHours: 8 },
      ],
      history: [
        { from: null, to: 'OPEN', by: req2, note: 'Ticket submitted by requester.', offsetHours: 10 },
        { from: 'OPEN', to: 'ASSIGNED', by: lead, note: 'Assigned to Priya Nair from IT hardware desk.', offsetHours: 8 },
      ],
      assignedBy: lead,
    },
    {
      referenceNumber: `HD-${year}-0005`,
      subject: 'Late courier delivery complaint on order #ORD-7714',
      description: 'Promised next-day delivery arrived four days late with no proactive notification. We missed a client onboarding milestone and would like a formal review.',
      priority: 'MEDIUM',
      status: 'OPEN',
      category: 'Service Complaint',
      requester: req1,
      assignedAgent: null,
      createdAt: hoursAgo(2),
      messages: [],
      history: [
        { from: null, to: 'OPEN', by: req1, note: 'Ticket submitted by requester.', offsetHours: 2 },
      ],
    },
    {
      referenceNumber: `HD-${year}-0006`,
      subject: 'HVAC vent rattling loudly above desk cluster 4A',
      description: 'The ceiling vent directly above row 4A has been making a loud metallic rattle since Monday morning, making phone support calls difficult.',
      priority: 'LOW',
      status: 'RESOLVED',
      category: 'Facilities',
      requester: req1,
      assignedAgent: agent2,
      createdAt: hoursAgo(40),
      resolvedAt: hoursAgo(6),
      resolutionNote: 'Facilities technician tightened the loose damper bracket and replaced the rubber isolation gasket. Tested airflow for 30 minutes with no noise remaining.',
      messages: [
        { author: agent2, type: 'STATUS_UPDATE', body: 'Dispatched building maintenance technician to inspect row 4A.', offsetHours: 18 },
        { author: agent2, type: 'RESOLUTION_NOTE', body: 'Facilities technician tightened the loose damper bracket and replaced the rubber isolation gasket. Tested airflow for 30 minutes with no noise remaining.', offsetHours: 6 },
      ],
      history: [
        { from: null, to: 'OPEN', by: req1, note: 'Ticket submitted by requester.', offsetHours: 40 },
        { from: 'OPEN', to: 'ASSIGNED', by: agent2, note: 'Agent took ownership from queue.', offsetHours: 34 },
        { from: 'ASSIGNED', to: 'IN_PROGRESS', by: agent2, note: 'Maintenance work order created.', offsetHours: 18 },
        { from: 'IN_PROGRESS', to: 'RESOLVED', by: agent2, note: 'Bracket tightened and noise eliminated.', offsetHours: 6 },
      ],
      assignedBy: agent2,
    },
    {
      referenceNumber: `HD-${year}-0007`,
      subject: 'Shared finance drive missing Q4 folder permissions',
      description: 'Two new analysts cannot view the Q4 Forecast folder on the shared drive even though they are listed in the Finance-Analysts group.',
      priority: 'MEDIUM',
      status: 'IN_PROGRESS',
      category: 'Account & Access',
      requester: req2,
      assignedAgent: agent1,
      createdAt: hoursAgo(52), // Overdue (Medium = 48h)
      messages: [
        { author: agent1, type: 'COMMENT', body: 'Confirmed group membership synced. Waiting for nightly ACL inheritance check after manual override.', offsetHours: 8 },
      ],
      history: [
        { from: null, to: 'OPEN', by: req2, note: 'Ticket submitted by requester.', offsetHours: 52 },
        { from: 'OPEN', to: 'ASSIGNED', by: lead, note: 'Assigned to Priya Nair.', offsetHours: 44 },
        { from: 'ASSIGNED', to: 'IN_PROGRESS', by: agent1, note: 'Updating folder ACL rules.', offsetHours: 22 },
      ],
      assignedBy: lead,
    },
    {
      referenceNumber: `HD-${year}-0008`,
      subject: 'Monitor arm clamp missing mounting screws',
      description: 'Received the dual monitor stand from facilities storage, but the VESA screws packet was missing. No rush—whenever someone swings by.',
      priority: 'LOW',
      status: 'OPEN',
      category: 'Hardware Request',
      requester: req2,
      assignedAgent: null,
      createdAt: hoursAgo(8),
      messages: [],
      history: [
        { from: null, to: 'OPEN', by: req2, note: 'Ticket submitted by requester.', offsetHours: 8 },
      ],
    },
    {
      referenceNumber: `HD-${year}-0009`,
      subject: 'Email signature template misaligned in Outlook web',
      description: 'The company logo appears stretched on Outlook on the web after the branding update. Desktop Outlook looks fine.',
      priority: 'LOW',
      status: 'RESOLVED',
      category: 'IT Support',
      requester: req2,
      assignedAgent: agent1,
      createdAt: hoursAgo(26),
      resolvedAt: hoursAgo(4),
      resolutionNote: 'Updated the HTML signature table width and explicit height attributes on the logo image. Verified rendering in Outlook Web, Chrome, and Edge.',
      messages: [
        { author: agent1, type: 'RESOLUTION_NOTE', body: 'Updated the HTML signature table width and explicit height attributes on the logo image. Verified rendering in Outlook Web, Chrome, and Edge.', offsetHours: 4 },
      ],
      history: [
        { from: null, to: 'OPEN', by: req2, note: 'Ticket submitted by requester.', offsetHours: 26 },
        { from: 'OPEN', to: 'ASSIGNED', by: agent1, note: 'Agent took ownership from queue.', offsetHours: 20 },
        { from: 'ASSIGNED', to: 'IN_PROGRESS', by: agent1, note: 'Reproducing layout issue in OWA.', offsetHours: 14 },
        { from: 'IN_PROGRESS', to: 'RESOLVED', by: agent1, note: 'Fixed HTML logo dimensions.', offsetHours: 4 },
      ],
      assignedBy: agent1,
    },
  ];

  for (const t of seedTickets) {
    const dueAt = computeDueAt(t.createdAt, t.priority);
    const createdTicket = await prisma.ticket.create({
      data: {
        referenceNumber: t.referenceNumber,
        subject: t.subject,
        description: t.description,
        priority: t.priority,
        status: t.status,
        categoryId: categoriesByName[t.category].id,
        requesterId: t.requester.id,
        assignedAgentId: t.assignedAgent ? t.assignedAgent.id : null,
        dueAt,
        resolvedAt: t.resolvedAt || null,
        resolutionNote: t.resolutionNote || null,
        createdAt: t.createdAt,
        updatedAt: t.resolvedAt || t.createdAt,
      },
    });

    await prisma.auditLog.create({
      data: {
        ticketId: createdTicket.id,
        actorId: t.requester.id,
        action: 'TICKET_CREATED',
        entityType: 'TICKET',
        entityId: String(createdTicket.id),
        newValue: t.status,
        details: `Created ticket ${t.referenceNumber} (${t.priority}) in ${t.category}`,
        createdAt: t.createdAt,
      },
    });

    if (t.assignedAgent) {
      const assignTime = hoursAgo(Math.max(1, (Date.now() - t.createdAt.getTime()) / 3600000 - 0.5));
      await prisma.assignment.create({
        data: {
          ticketId: createdTicket.id,
          assignedToId: t.assignedAgent.id,
          assignedById: (t.assignedBy || lead).id,
          previousAgentId: null,
          note: t.assignedBy?.id === t.assignedAgent.id ? 'Agent took ownership.' : 'Initial assignment.',
          createdAt: assignTime,
        },
      });
      await prisma.auditLog.create({
        data: {
          ticketId: createdTicket.id,
          actorId: (t.assignedBy || lead).id,
          action: 'TICKET_ASSIGNED',
          entityType: 'TICKET',
          entityId: String(createdTicket.id),
          oldValue: null,
          newValue: t.assignedAgent.name,
          details: `Assigned to ${t.assignedAgent.name}`,
          createdAt: assignTime,
        },
      });
    }

    for (const h of t.history) {
      const ts = hoursAgo(h.offsetHours);
      await prisma.statusHistory.create({
        data: {
          ticketId: createdTicket.id,
          changedById: h.by.id,
          fromStatus: h.from,
          toStatus: h.to,
          note: h.note,
          createdAt: ts,
        },
      });
      if (h.from !== null) {
        await prisma.auditLog.create({
          data: {
            ticketId: createdTicket.id,
            actorId: h.by.id,
            action: 'STATUS_CHANGED',
            entityType: 'TICKET',
            entityId: String(createdTicket.id),
            oldValue: h.from,
            newValue: h.to,
            details: h.note,
            createdAt: ts,
          },
        });
      }
    }

    for (const m of t.messages) {
      await prisma.message.create({
        data: {
          ticketId: createdTicket.id,
          authorId: m.author.id,
          type: m.type,
          body: m.body,
          createdAt: hoursAgo(m.offsetHours),
        },
      });
    }
  }

  await prisma.auditLog.create({
    data: {
      actorId: admin.id,
      action: 'SYSTEM_SEEDED',
      entityType: 'SYSTEM',
      entityId: 'bootstrap',
      details: 'Initialized HelpDesk Pro with demo accounts, categories, and sample tickets.',
    },
  });

  console.log('Seed completed successfully!');
  console.log('Demo accounts:');
  for (const u of demoUsers) {
    console.log(`  [${u.role}] ${u.email} / ${u.password}`);
  }
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

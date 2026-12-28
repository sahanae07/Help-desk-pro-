const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const DEFAULT_CATEGORIES = [
  { name: 'IT Support', description: 'Software, email, network, and workstation issues.' },
  { name: 'Billing & Payments', description: 'Invoices, refunds, duplicate charges, and subscription issues.' },
  { name: 'Account & Access', description: 'Login problems, password resets, SSO, and permissions.' },
  { name: 'Service Complaint', description: 'Delays, escalations, and customer service complaints.' },
  { name: 'Facilities', description: 'Office maintenance, access badges, HVAC, and workspace requests.' },
  { name: 'Hardware Request', description: 'Laptops, monitors, docking stations, and peripherals.' },
];

async function main() {
  // Always ensure default categories exist on a fresh production database
  const existingCategories = await prisma.category.count();
  if (existingCategories === 0) {
    for (const c of DEFAULT_CATEGORIES) {
      await prisma.category.upsert({
        where: { name: c.name },
        update: {},
        create: c,
      });
    }
    console.log('[Bootstrap] Created default support categories.');
  }

  // Create initial Admin account from env vars if no Admin exists yet
  const adminEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPassword = String(process.env.ADMIN_PASSWORD || '');
  const adminName = String(process.env.ADMIN_NAME || 'Administrator').trim();

  if (adminEmail && adminPassword) {
    if (adminPassword.length < 8) {
      throw new Error('ADMIN_PASSWORD must be at least 8 characters long.');
    }
    const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } });
    if (!existingAdmin) {
      const passwordHash = await bcrypt.hash(adminPassword, 10);
      await prisma.user.create({
        data: {
          name: adminName,
          email: adminEmail,
          passwordHash,
          role: 'ADMIN',
          isActive: true,
        },
      });
      console.log(`[Bootstrap] Created initial Admin user: ${adminEmail}`);
    } else {
      console.log(`[Bootstrap] Admin user already exists (${adminEmail}), skipping.`);
    }
  } else {
    const adminCount = await prisma.user.count({ where: { role: 'ADMIN' } });
    if (adminCount === 0) {
      console.warn(
        '[Bootstrap] WARNING: No ADMIN user exists yet. Set ADMIN_EMAIL and ADMIN_PASSWORD environment variables (or SEED_DEMO_DATA=true for a demo deployment).'
      );
    }
  }
}

main()
  .catch((err) => {
    console.error('[Bootstrap] Failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

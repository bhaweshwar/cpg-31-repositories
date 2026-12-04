
import 'dotenv/config';
import bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // 1. Provision administrator
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME || 'Administrator';

  if (!email || !password) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD are required.');
  }

  const passwordHash = await bcrypt.hash(password, 12);

  await prisma.admin.upsert({
    where: { email },
    update: { name, passwordHash },
    create: { name, email, passwordHash, role: 'SUPER_ADMIN' },
  });

  console.log('Administrator provisioned.');

  // 2. Create demo drivers
  const drivers = [
    { employeeId: 'DRV001', name: 'Aman Sharma', phone: '0000000001', email: 'aman.demo@ecosort.test', ward: 'Ward 1' },
    { employeeId: 'DRV002', name: 'Rahul Verma', phone: '0000000002', email: 'rahul.demo@ecosort.test', ward: 'Ward 1' },
    { employeeId: 'DRV003', name: 'Karan Singh', phone: '0000000003', email: 'karan.demo@ecosort.test', ward: 'Ward 2' },
    { employeeId: 'DRV004', name: 'Arjun Mehta', phone: '0000000004', email: 'arjun.demo@ecosort.test', ward: 'Ward 2' },
  ];

  for (const driver of drivers) {
    await prisma.driver.upsert({
      where: { employeeId: driver.employeeId },
      update: { ...driver, status: 'AVAILABLE' },
      create: { ...driver, status: 'AVAILABLE' },
    });
  }

  console.log('4 demo drivers provisioned.');

  // 3. Create demo vans
  const vans = [
    { vanId: 'VAN001', registrationNo: 'DEMO-PB11-001', capacityKg: 500 },
    { vanId: 'VAN002', registrationNo: 'DEMO-PB11-002', capacityKg: 750 },
    { vanId: 'VAN003', registrationNo: 'DEMO-PB11-003', capacityKg: 500 },
  ];

  for (const van of vans) {
    await prisma.van.upsert({
      where: { vanId: van.vanId },
      update: { ...van, status: 'AVAILABLE' },
      create: { ...van, status: 'AVAILABLE' },
    });
  }

  console.log('3 demo vans provisioned.');
  console.log('Demo fleet setup completed successfully.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

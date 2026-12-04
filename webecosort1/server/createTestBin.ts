
import { prisma } from './src/utils/db.js';

async function main() {
  // Create or reuse a demo household
  const household = await prisma.household.upsert({
    where: { houseNumber: 'DEMO-HOUSE-001' },
    update: {},
    create: {
      houseNumber: 'DEMO-HOUSE-001',
      customerName: 'Demo Household',
      contact: '9999999999',
      ward: 'Ward 1',
    },
  });

  // Create or reuse its bin
  const bin = await prisma.bin.upsert({
    where: { binId: 'ECOSORT_001' },
    update: { householdId: household.id },
    create: {
      binId: 'ECOSORT_001',
      householdId: household.id,
    },
  });

  console.log('Household created:', household.houseNumber);
  console.log('Bin registered:', bin.binId);
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });

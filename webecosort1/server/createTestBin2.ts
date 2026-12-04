
import { prisma } from './src/utils/db.js';

async function main() {
  // Create or reuse the second demo household
  const household = await prisma.household.upsert({
    where: { houseNumber: 'DEMO-HOUSE-002' },
    update: {},
    create: {
      houseNumber: 'DEMO-HOUSE-002',
      customerName: 'Test Household 2',
      contact: '9999999998',
      ward: 'Ward 2',
    },
  });

  // Create or reuse the second test bin
  const bin = await prisma.bin.upsert({
    where: { binId: 'ECOSORT_002' },
    update: { householdId: household.id },
    create: {
      binId: 'ECOSORT_002',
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

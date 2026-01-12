/**
 * Backfill script to create ledger entries for existing commission records
 * Run this once to create ledger entries for all existing ACCRUED commission records
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function backfillLedgerEntries() {
  console.log('🔄 Starting ledger entries backfill...');

  try {
    // Get all commission records that don't have ledger entries
    const commissionRecords = await prisma.commissionRecord.findMany({
      where: {
        status: 'ACCRUED',
      },
      orderBy: {
        accruedAt: 'asc',
      },
    });

    console.log(`📊 Found ${commissionRecords.length} commission records to process`);

    let created = 0;
    let skipped = 0;
    let errors = 0;

    // Process in batches to avoid memory issues
    const batchSize = 50;
    for (let i = 0; i < commissionRecords.length; i += batchSize) {
      const batch = commissionRecords.slice(i, i + batchSize);

      await prisma.$transaction(async (tx) => {
        for (const record of batch) {
          try {
            // Check if ledger entry already exists
            const existingEntry = await tx.commissionLedgerEntry.findFirst({
              where: {
                commissionRecordId: record.id,
                entryType: 'ACCRUED',
              },
            });

            if (existingEntry) {
              skipped++;
              continue;
            }

            // Get trader balance at the time of accrual
            // We need to calculate what the balance was before this commission
            const previousEntries = await tx.commissionLedgerEntry.findMany({
              where: {
                traderId: record.traderId,
                createdAt: {
                  lt: record.accruedAt,
                },
              },
              orderBy: {
                createdAt: 'desc',
              },
              take: 1,
            });

            // Calculate balance before this commission
            let balanceBefore = 0;
            if (previousEntries.length > 0) {
              balanceBefore = previousEntries[0].balanceAfter;
            } else {
              // No previous entries, check if trader has a current balance
              // and subtract this commission to get the balance before
              const trader = await tx.traderProfile.findUnique({
                where: { id: record.traderId },
                select: { commissionBalance: true },
              });
              if (trader) {
                // Approximate: current balance - this commission
                // This is not perfect but close enough for backfill
                balanceBefore = Math.max(0, trader.commissionBalance - record.commissionAmount);
              }
            }

            const balanceAfter = balanceBefore + record.commissionAmount;

            // Create ledger entry
            await tx.commissionLedgerEntry.create({
              data: {
                traderId: record.traderId,
                entryType: 'ACCRUED',
                amount: record.commissionAmount,
                balanceBefore,
                balanceAfter,
                commissionRecordId: record.id,
                description: `Commission accrued for SubOrder ${record.subOrderId.slice(0, 8)}...`,
              },
            });

            created++;
            console.log(`✅ Created ledger entry for commission record ${record.id}`);
          } catch (error: any) {
            errors++;
            console.error(`❌ Error processing commission record ${record.id}:`, error.message);
          }
        }
      });

      console.log(`📦 Processed batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(commissionRecords.length / batchSize)}`);
    }

    console.log('\n✅ Backfill completed!');
    console.log(`   Created: ${created}`);
    console.log(`   Skipped: ${skipped} (already have entries)`);
    console.log(`   Errors: ${errors}`);
  } catch (error) {
    console.error('❌ Backfill failed:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Run the backfill
backfillLedgerEntries()
  .then(() => {
    console.log('🎉 Done!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('💥 Fatal error:', error);
    process.exit(1);
  });

import dotenv from 'dotenv';
import path from 'path';

// Load environment variables
dotenv.config({ path: path.join(__dirname, '../../.env') });

import mongoose from 'mongoose';
import { connectDB, maskMongoUri, getCleanMongoUri } from '../config/db';

/**
 * GoReflexa - Safe Database Migration & Cleanup Script: Cycle Tracker Removal
 *
 * This script safely audits or cleans up legacy Cycle Tracker collections and fields:
 * 1. Drops legacy collection: 'cyclelogs'
 * 2. Drops legacy collection: 'cyclesettings'
 * 3. Removes 'periodTrackerEnabled' field from all user documents ($unset)
 * 4. Removes legacy notifications of type 'period'
 *
 * Usage:
 *   Audit / Dry-Run (Default - No modifications):
 *     npx ts-node src/scripts/cleanupCycleTracker.ts --dry-run
 *
 *   Execute Migration (Apply changes):
 *     npx ts-node src/scripts/cleanupCycleTracker.ts --apply
 */

async function main() {
  const args = process.argv.slice(2);
  const isApply = args.includes('--apply') || args.includes('--execute');
  const isDryRun = !isApply || args.includes('--dry-run');

  console.log('================================================================');
  console.log(' GoReflexa: Cycle Tracker Database Cleanup & Migration Script');
  console.log('================================================================');
  console.log(`Execution Mode: ${isDryRun ? 'DRY RUN (Audit only - No changes)' : 'APPLY (Modifications enabled)'}`);
  console.log(`Target Database: ${maskMongoUri(getCleanMongoUri())}`);
  console.log('----------------------------------------------------------------\n');

  try {
    await connectDB();
    const db = mongoose.connection.db;
    if (!db) {
      throw new Error('Database connection is not initialized');
    }

    const collections = await db.listCollections().toArray();
    const collectionNames = collections.map((c) => c.name);

    // 1. Audit 'cyclelogs' collection
    const hasCycleLogs = collectionNames.includes('cyclelogs');
    let cycleLogsCount = 0;
    if (hasCycleLogs) {
      cycleLogsCount = await db.collection('cyclelogs').countDocuments();
      console.log(`[Collection] 'cyclelogs' found with ${cycleLogsCount} document(s).`);
    } else {
      console.log(`[Collection] 'cyclelogs' does not exist in database.`);
    }

    // 2. Audit 'cyclesettings' collection
    const hasCycleSettings = collectionNames.includes('cyclesettings');
    let cycleSettingsCount = 0;
    if (hasCycleSettings) {
      cycleSettingsCount = await db.collection('cyclesettings').countDocuments();
      console.log(`[Collection] 'cyclesettings' found with ${cycleSettingsCount} document(s).`);
    } else {
      console.log(`[Collection] 'cyclesettings' does not exist in database.`);
    }

    // 3. Audit 'users.periodTrackerEnabled'
    const usersWithFlag = await db.collection('users').countDocuments({
      periodTrackerEnabled: { $exists: true },
    });
    console.log(`[Field] 'users.periodTrackerEnabled' present on ${usersWithFlag} user document(s).`);

    // 4. Audit 'notifications' of type 'period'
    const periodNotifications = await db.collection('notifications').countDocuments({
      type: 'period',
    });
    console.log(`[Collection] 'notifications' has ${periodNotifications} notification(s) with type 'period'.`);

    console.log('\n----------------------------------------------------------------');

    if (isDryRun) {
      console.log('AUDIT COMPLETE (DRY RUN). Summary of actions that would be performed:');
      if (hasCycleLogs) console.log(`  - Drop collection 'cyclelogs' (${cycleLogsCount} docs)`);
      if (hasCycleSettings) console.log(`  - Drop collection 'cyclesettings' (${cycleSettingsCount} docs)`);
      if (usersWithFlag > 0) console.log(`  - Unset 'periodTrackerEnabled' on ${usersWithFlag} user doc(s)`);
      if (periodNotifications > 0) console.log(`  - Delete ${periodNotifications} legacy period notification doc(s)`);
      if (!hasCycleLogs && !hasCycleSettings && usersWithFlag === 0 && periodNotifications === 0) {
        console.log('  - Database is already completely clean of Cycle Tracker data!');
      }
      console.log('\nTo execute these changes, re-run with:');
      console.log('  npx ts-node src/scripts/cleanupCycleTracker.ts --apply');
      console.log('================================================================');
      return;
    }

    // Execute Apply Mode
    console.log('APPLYING CLEANUP CHANGES TO DATABASE...');

    // 1. Drop cyclelogs
    if (hasCycleLogs) {
      await db.collection('cyclelogs').drop();
      console.log(`✓ Dropped collection 'cyclelogs' successfully.`);
    }

    // 2. Drop cyclesettings
    if (hasCycleSettings) {
      await db.collection('cyclesettings').drop();
      console.log(`✓ Dropped collection 'cyclesettings' successfully.`);
    }

    // 3. Unset periodTrackerEnabled from users
    if (usersWithFlag > 0) {
      const updateResult = await db.collection('users').updateMany(
        { periodTrackerEnabled: { $exists: true } },
        { $unset: { periodTrackerEnabled: '' } }
      );
      console.log(`✓ Removed 'periodTrackerEnabled' from ${updateResult.modifiedCount} user document(s).`);
    }

    // 4. Delete notifications with type 'period'
    if (periodNotifications > 0) {
      const deleteResult = await db.collection('notifications').deleteMany({
        type: 'period',
      });
      console.log(`✓ Removed ${deleteResult.deletedCount} legacy period notification document(s).`);
    }

    console.log('\n✓ Cycle Tracker database cleanup applied successfully!');
    console.log('================================================================');
  } catch (error: any) {
    console.error('\n[Error] Database cleanup failed:', error.message || error);
    process.exitCode = 1;
  } finally {
    try {
      await mongoose.disconnect();
      console.log('[Database] Disconnected cleanly.');
    } catch {
      // Ignore disconnect error
    }
  }
}

if (require.main === module) {
  main();
}

export default main;

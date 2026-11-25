import dotenv from 'dotenv';
import path from 'path';

// Load environment variables
dotenv.config({ path: path.join(__dirname, '../../.env') });

import mongoose from 'mongoose';
import { connectDB, maskMongoUri, getCleanMongoUri } from '../config/db';
import { Post } from '../models/Post';

/**
 * GoReflexa - Safe Database Migration: Post Visibility Default Migration
 *
 * Requirements:
 * - Default existing posts that do not have isPublic to isPublic: false (Friends Only).
 * - Do not automatically expose existing posts publicly.
 * - Preserve all existing post text, media, comments, likes, ownership and timestamps.
 * - Do not delete or recreate existing posts.
 *
 * Usage:
 *   Audit / Dry-Run:
 *     npx ts-node src/scripts/migratePostVisibility.ts --dry-run
 *
 *   Execute Migration:
 *     npx ts-node src/scripts/migratePostVisibility.ts --apply
 */
async function main() {
  const args = process.argv.slice(2);
  const isApply = args.includes('--apply') || args.includes('--execute');
  const isDryRun = !isApply || args.includes('--dry-run');

  console.log('================================================================');
  console.log(' GoReflexa: Post Visibility Default Migration (isPublic: false)');
  console.log('================================================================');
  console.log(`Execution Mode: ${isDryRun ? 'DRY RUN (Audit only - No changes)' : 'APPLY (Modifications enabled)'}`);
  console.log(`Target Database: ${maskMongoUri(getCleanMongoUri())}`);
  console.log('----------------------------------------------------------------\n');

  try {
    await connectDB();

    const totalPosts = await Post.countDocuments();
    const missingVisibilityCount = await Post.countDocuments({
      $or: [
        { isPublic: { $exists: false } },
        { isPublic: null },
        { isPublic: { $nin: [true, false] } },
      ],
    });
    const alreadyPublicCount = await Post.countDocuments({ isPublic: true });
    const alreadyFriendsOnlyCount = await Post.countDocuments({ isPublic: false });

    console.log(`[Audit] Total posts in database: ${totalPosts}`);
    console.log(`[Audit] Posts with isPublic: true (Public): ${alreadyPublicCount}`);
    console.log(`[Audit] Posts with isPublic: false (Friends-Only): ${alreadyFriendsOnlyCount}`);
    console.log(`[Audit] Posts missing isPublic field: ${missingVisibilityCount}\n`);

    if (missingVisibilityCount === 0) {
      console.log('All posts already have the isPublic visibility field set. No migration needed.');
    } else if (isDryRun) {
      console.log(`[DRY RUN] Would update ${missingVisibilityCount} post(s) to isPublic: false.`);
      console.log('Run with --apply to execute the migration.');
    } else {
      console.log(`[APPLY] Updating ${missingVisibilityCount} post(s) to isPublic: false...`);
      const updateResult = await Post.updateMany(
        {
          $or: [
            { isPublic: { $exists: false } },
            { isPublic: null },
            { isPublic: { $nin: [true, false] } },
          ],
        },
        { $set: { isPublic: false } }
      );
      console.log(`Successfully migrated ${updateResult.modifiedCount} post(s) to isPublic: false (Friends-Only).`);
    }

    console.log('\n================================================================');
    console.log(' Migration process completed successfully.');
    console.log('================================================================');
    process.exit(0);
  } catch (error: any) {
    console.error('Migration failed with error:', error);
    process.exit(1);
  }
}

main();

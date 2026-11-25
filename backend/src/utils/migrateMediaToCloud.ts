/**
 * GoReflexa - Safe Media Migration Utility
 * Migrates existing local '/uploads/...' files to Cloud Object Storage (Cloudinary/S3).
 * Preserves all database integrity, checks for file existence on disk,
 * and updates document records in User, Message, and ProofSubmission collections.
 */

import dotenv from 'dotenv';
dotenv.config();

import mongoose from 'mongoose';
import fs from 'fs';
import path from 'path';
import { connectDB } from '../config/db';
import { User } from '../models/User';
import { Message } from '../models/Message';
import { ProofSubmission } from '../models/ProofSubmission';
import { uploadBufferToStorage, isCloudinaryConfigured } from './cloudStorage';

export async function runMediaMigration(): Promise<{
  avatarsMigrated: number;
  coversMigrated: number;
  messagesMigrated: number;
  proofsMigrated: number;
  skipped: number;
}> {
  console.log('\n======================================================');
  console.log('   GOREFLEXA CLOUD MEDIA MIGRATION UTILITY');
  console.log('======================================================\n');

  if (!isCloudinaryConfigured()) {
    console.warn(
      '⚠️ Cloudinary credentials not found in environment (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET).'
    );
    console.warn('Files will remain in local disk storage until cloud credentials are provided.\n');
  }

  await connectDB();

  const uploadRoot = process.env.UPLOAD_DIR
    ? path.resolve(process.env.UPLOAD_DIR)
    : path.resolve(process.cwd(), 'uploads');

  let avatarsMigrated = 0;
  let coversMigrated = 0;
  let messagesMigrated = 0;
  let proofsMigrated = 0;
  let skipped = 0;

  // 1. Migrate User Avatars & Covers
  const usersWithLocalMedia = await User.find({
    $or: [
      { avatar: { $regex: '^/uploads/' } },
      { coverImage: { $regex: '^/uploads/' } },
    ],
  });

  console.log(`Found ${usersWithLocalMedia.length} users with local media paths.`);

  for (const user of usersWithLocalMedia) {
    let updated = false;

    if (user.avatar && user.avatar.startsWith('/uploads/')) {
      const localRel = user.avatar.replace(/^\/uploads\//, '');
      const localPath = path.join(uploadRoot, localRel);
      if (fs.existsSync(localPath)) {
        try {
          const buf = fs.readFileSync(localPath);
          const res = await uploadBufferToStorage(buf, {
            folder: 'profiles',
            filename: path.basename(localPath),
          });
          user.avatar = res.url;
          updated = true;
          avatarsMigrated++;
        } catch (e: any) {
          console.error(`Failed to migrate avatar for user ${user.username}:`, e.message);
        }
      } else {
        skipped++;
      }
    }

    if (user.coverImage && user.coverImage.startsWith('/uploads/')) {
      const localRel = user.coverImage.replace(/^\/uploads\//, '');
      const localPath = path.join(uploadRoot, localRel);
      if (fs.existsSync(localPath)) {
        try {
          const buf = fs.readFileSync(localPath);
          const res = await uploadBufferToStorage(buf, {
            folder: 'covers',
            filename: path.basename(localPath),
          });
          user.coverImage = res.url;
          updated = true;
          coversMigrated++;
        } catch (e: any) {
          console.error(`Failed to migrate cover for user ${user.username}:`, e.message);
        }
      } else {
        skipped++;
      }
    }

    if (updated) {
      await user.save();
    }
  }

  // 2. Migrate Messages Media
  const messagesWithLocalMedia = await Message.find({
    mediaUrl: { $regex: '^/uploads/' },
  });
  console.log(`Found ${messagesWithLocalMedia.length} messages with local media.`);

  for (const msg of messagesWithLocalMedia) {
    if (!msg.mediaUrl) continue;
    const localRel = msg.mediaUrl.replace(/^\/uploads\//, '');
    const localPath = path.join(uploadRoot, localRel);
    if (fs.existsSync(localPath)) {
      try {
        const buf = fs.readFileSync(localPath);
        const res = await uploadBufferToStorage(buf, {
          folder: 'messages',
          filename: path.basename(localPath),
        });
        msg.mediaUrl = res.url;
        await msg.save();
        messagesMigrated++;
      } catch (e: any) {
        console.error(`Failed to migrate message ${msg._id}:`, e.message);
      }
    } else {
      skipped++;
    }
  }

  // 3. Migrate Proof Submissions
  const proofsWithLocalMedia = await ProofSubmission.find({
    mediaUrl: { $regex: '^/uploads/' },
  });
  console.log(`Found ${proofsWithLocalMedia.length} proof submissions with local media.`);

  for (const proof of proofsWithLocalMedia) {
    if (!proof.mediaUrl) continue;
    const localRel = proof.mediaUrl.replace(/^\/uploads\//, '');
    const localPath = path.join(uploadRoot, localRel);
    if (fs.existsSync(localPath)) {
      try {
        const buf = fs.readFileSync(localPath);
        const folder = proof.proofType === 'video' ? 'proofs/videos' : 'proofs/photos';
        const res = await uploadBufferToStorage(buf, {
          folder,
          filename: path.basename(localPath),
        });
        proof.mediaUrl = res.url;
        await proof.save();
        proofsMigrated++;
      } catch (e: any) {
        console.error(`Failed to migrate proof ${proof._id}:`, e.message);
      }
    } else {
      skipped++;
    }
  }

  console.log('\n--- Migration Summary ---');
  console.log(`Avatars migrated: ${avatarsMigrated}`);
  console.log(`Covers migrated: ${coversMigrated}`);
  console.log(`Messages migrated: ${messagesMigrated}`);
  console.log(`Proofs migrated: ${proofsMigrated}`);
  console.log(`Files missing on disk / skipped: ${skipped}`);
  console.log('======================================================\n');

  return {
    avatarsMigrated,
    coversMigrated,
    messagesMigrated,
    proofsMigrated,
    skipped,
  };
}

if (require.main === module) {
  runMediaMigration()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Fatal migration error:', err);
      process.exit(1);
    });
}

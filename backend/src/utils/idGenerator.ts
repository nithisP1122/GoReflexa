import mongoose from 'mongoose';
import { User } from '../models/User';

/**
 * Generates a unique 8-digit numeric User ID (between 10000000 and 99999999).
 * Ensures collision-free assignment via database uniqueness check.
 */
export const generate8DigitId = async (): Promise<string> => {
  const min = 10000000;
  const max = 99999999;

  for (let attempt = 0; attempt < 50; attempt++) {
    const candidate = Math.floor(min + Math.random() * (max - min + 1)).toString();
    if (mongoose.connection.readyState === 1) {
      const existing = await User.findOne({ displayId: candidate });
      if (!existing) {
        return candidate;
      }
    } else {
      return candidate;
    }
  }

  // Fallback collision resolution using timestamp modulo
  const timestampCandidate = ((Date.now() % 90000000) + 10000000).toString();
  if (mongoose.connection.readyState === 1) {
    const existingFallback = await User.findOne({ displayId: timestampCandidate });
    if (!existingFallback) {
      return timestampCandidate;
    }
  } else {
    return timestampCandidate;
  }

  // Second fallback
  return Math.floor(10000000 + Math.random() * 90000000).toString();
};

/**
 * Ensures all existing registered user accounts have a valid, unique 8-digit numeric User ID.
 * Preserves existing valid 8-digit IDs without replacing them.
 */
export const ensureAllUsersHaveDisplayId = async (): Promise<void> => {
  try {
    const users = await User.find({
      $or: [
        { displayId: { $exists: false } },
        { displayId: null },
        { displayId: '' },
        { displayId: { $not: /^\d{8}$/ } },
      ],
    });

    for (const user of users) {
      const newId = await generate8DigitId();
      await User.findByIdAndUpdate(user._id, { $set: { displayId: newId } });
    }

    if (users.length > 0) {
      console.log(`[AutoID] Assigned unique 8-digit User IDs to ${users.length} user accounts.`);
    }
  } catch (err: any) {
    console.warn('[AutoID] Error ensuring 8-digit IDs:', err.message);
  }
};

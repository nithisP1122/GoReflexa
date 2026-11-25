import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../../.env') });

import { User } from '../models/User';

async function testProfileUpdate() {
  await mongoose.connect(process.env.MONGODB_URI as string);
  console.log('Connected to DB');

  const testUser = await User.findOne({ role: 'user' });
  if (!testUser) {
    console.log('No user found');
    await mongoose.disconnect();
    return;
  }
  console.log('Found user:', testUser.email, testUser.username);
  console.log('Current user education:', JSON.stringify(testUser.education));
  console.log('Current user aboutMe:', JSON.stringify(testUser.aboutMe));
  console.log('Current user personalInterests:', JSON.stringify(testUser.personalInterests));

  await mongoose.disconnect();
}

testProfileUpdate().catch(console.error);

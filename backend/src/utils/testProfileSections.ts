import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../../.env') });

import { User } from '../models/User';

async function testProfilePersistence() {
  await mongoose.connect(process.env.MONGODB_URI as string);
  console.log('Connected to MongoDB');

  const user = await User.findOne({ role: 'user' });
  if (!user) {
    console.error('No test user found');
    await mongoose.disconnect();
    return;
  }

  console.log('Testing on user:', user.email);

  // 1. Test About persistence
  user.aboutMe = {
    whoIAm: 'Productivity enthusiast building mindful daily habits.',
    personality: 'Calm, thoughtful, and analytical',
    strengths: 'Consistency, Deep Work, Perseverance',
    goals: 'Read 24 books this year and maintain 100-day meditation streak',
    dreams: 'Launch an educational foundation for mindful living',
    values: 'Truth, Continuous Improvement, Kindness',
    interests: 'Habit science, Psychology, Endurance running',
    languages: ['English', 'Spanish', 'Hindi'],
    bio: 'Productivity enthusiast building mindful daily habits.',
  };
  user.bio = 'Productivity enthusiast building mindful daily habits.';

  // 2. Test Education persistence
  user.education = [
    {
      institutionName: 'Stanford University',
      institutionType: 'University',
      school: 'Stanford University',
      college: 'Stanford University',
      degree: 'Master of Science',
      major: 'Computer Science',
      department: 'Computer Science',
      startYear: 2019,
      endYear: 2021,
      graduationYear: 2021,
      isCurrentlyStudying: false,
      description: 'Specialized in Human-Computer Interaction and intelligent behavioral interfaces.',
    },
    {
      institutionName: 'University of California, Berkeley',
      institutionType: 'University',
      school: 'UC Berkeley',
      college: 'UC Berkeley',
      degree: 'Bachelor of Science',
      major: 'Cognitive Science',
      department: 'Cognitive Science',
      startYear: 2015,
      endYear: 2019,
      graduationYear: 2019,
      isCurrentlyStudying: false,
      description: 'Graduated Magna Cum Laude with honors thesis in attention span dynamics.',
    },
  ];

  // 3. Test Interests persistence
  user.personalInterests = {
    food: 'Mediterranean & Matcha green tea',
    colour: 'Sage Green (#A4B5A0)',
    music: 'Ambient Lo-Fi & Classical piano',
    movie: 'Interstellar',
    book: 'Atomic Habits by James Clear',
    sport: 'Trail running & Swimming',
    destination: 'Kyoto, Japan',
    travel: 'Kyoto, Japan',
    hobby: 'Bonsai gardening & Chess',
    game: 'The Legend of Zelda',
    inspiration: 'Marcus Aurelius',
    quote: 'We are what we repeatedly do. Excellence, then, is not an act, but a habit.',
    weekendActivities: 'Sunrise hike and silent reading in nature',
    customInterests: ['Stoicism', 'Minimalism', 'Cold plunges', 'Micro-journaling'],
  };

  await user.save();
  console.log('Saved to MongoDB successfully!');

  // Verify by re-fetching fresh from database
  const refreshedUser = await User.findById(user._id);
  console.log('Verified re-fetched aboutMe:', refreshedUser?.aboutMe?.whoIAm);
  console.log('Verified re-fetched education count:', refreshedUser?.education?.length);
  console.log('Verified education[0]:', refreshedUser?.education?.[0]?.institutionName, refreshedUser?.education?.[0]?.degree);
  console.log('Verified re-fetched food:', refreshedUser?.personalInterests?.food);
  console.log('Verified re-fetched custom interests:', refreshedUser?.personalInterests?.customInterests);

  if (
    refreshedUser?.aboutMe?.whoIAm &&
    refreshedUser?.education?.length === 2 &&
    refreshedUser?.personalInterests?.food
  ) {
    console.log('ALL SECTION PERSISTENCE CHECKS PASSED!');
  } else {
    console.error('Persistence verification failed');
  }

  await mongoose.disconnect();
}

testProfilePersistence().catch(console.error);

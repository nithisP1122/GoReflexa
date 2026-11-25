import dotenv from 'dotenv';
dotenv.config();

import mongoose from 'mongoose';
import { connectDB } from '../config/db';
import { User } from '../models/User';
import { Achievement } from '../models/Achievement';
import { Reward } from '../models/Reward';
import { Habit } from '../models/Habit';
import { Notification } from '../models/Notification';
import { ProofSubmission } from '../models/ProofSubmission';
import { HabitCompletion } from '../models/HabitCompletion';
import { AdminAction } from '../models/AdminAction';

export const seedDatabase = async () => {
  try {
    await connectDB();

    console.log('[Seed] Seeding default platform data...');

    // 1. Create Default Admin Accounts
    const adminEmail = 'admin@goreflexa.com';
    let admin = await User.findOne({ email: adminEmail });

    if (!admin) {
      admin = await User.create({
        name: 'Ranjani Ramanathan',
        username: 'admin',
        email: adminEmail,
        password: 'Admin@123456',
        role: 'admin',
        bio: 'Chief System Operations Lead & Habit Reviewer',
        xp: 2200,
        level: 5,
        honorPoints: 1200,
        lastActiveAt: new Date(),
      });
      console.log(`[Seed] ✅ Default Administrator initialized: ${adminEmail} / Admin@123456`);
    } else {
      admin.name = 'Ranjani Ramanathan';
      admin.lastActiveAt = new Date();
      await admin.save();
    }

    // Secondary Admin for demonstration of multi-admin members
    let secondAdmin = await User.findOne({ email: 'marcus@goreflexa.com' });
    if (!secondAdmin) {
      secondAdmin = await User.create({
        name: 'Marcus Vance',
        username: 'marcusv',
        email: 'marcus@goreflexa.com',
        password: 'Admin@123456',
        role: 'admin',
        bio: 'Discipline Evaluation Specialist',
        xp: 1800,
        level: 4,
        honorPoints: 950,
        lastActiveAt: new Date(),
      });
    }

    // 2. Create Default Demo User Accounts
    const demoEmail = 'user@goreflexa.com';
    let demoUser = await User.findOne({ email: demoEmail });

    if (!demoUser) {
      demoUser = await User.create({
        name: 'Alex Rivera',
        username: 'alexrivera',
        email: demoEmail,
        password: 'User@123456',
        role: 'user',
        bio: 'Building consistent daily disciplines and mastering self-reflection.',
        xp: 450,
        level: 2,
        honorPoints: 310,
        lastActiveAt: new Date(),
      });
      console.log(`[Seed] ✅ Demo User initialized: ${demoEmail} / User@123456`);
    }

    let user2 = await User.findOne({ email: 'elena@example.com' });
    if (!user2) {
      user2 = await User.create({
        name: 'Elena Rostova',
        username: 'elenar',
        email: 'elena@example.com',
        password: 'User@123456',
        role: 'user',
        bio: 'Fitness and mindfulness practitioner.',
        xp: 680,
        level: 3,
        honorPoints: 480,
        lastActiveAt: new Date(),
      });
    }

    // Seed sample habits
    const habitsCount = await Habit.countDocuments();
    let habit1, habit2;
    if (habitsCount === 0) {
      habit1 = await Habit.create({
        user: demoUser._id,
        name: 'Morning Hydration & 20m Yoga',
        description: 'Drink 500ml water and complete 20 minutes of morning sun salutation flow.',
        category: 'Health & Fitness',
        schedule: {
          frequency: 'daily',
          daysOfWeek: [],
          monthlyDates: [],
          startTime: '06:30',
          endTime: '07:00',
          startDate: new Date(),
        },
        currentStreak: 5,
        longestStreak: 7,
        totalCompletions: 12,
      });

      habit2 = await Habit.create({
        user: user2._id,
        name: 'Deep Work Coding & Architecture',
        description: 'Focus on core system modules without distraction.',
        category: 'Productivity',
        schedule: {
          frequency: 'weekly',
          daysOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
          monthlyDates: [],
          startTime: '09:00',
          endTime: '11:00',
          startDate: new Date(),
        },
        currentStreak: 3,
        longestStreak: 5,
        totalCompletions: 8,
      });
    } else {
      habit1 = await Habit.findOne({ user: demoUser._id });
      habit2 = await Habit.findOne({ user: user2._id }) || habit1;
    }

    // 3. Seed Sample Proof Submissions with Pending, Approved, and Rejected statuses
    const proofCount = await ProofSubmission.countDocuments();
    if (proofCount === 0 && habit1 && habit2) {
      const todayStr = new Date().toISOString().split('T')[0];

      // Submission 1: Pending Note proof
      await ProofSubmission.create({
        user: demoUser._id,
        habit: habit1._id,
        proofType: 'note',
        note: 'Completed full 20m vinyasa yoga session followed by hydration. Heart rate avg 115 bpm.',
        status: 'pending',
      });

      // Submission 2: Approved Note proof
      const approvedSub = await ProofSubmission.create({
        user: user2._id,
        habit: habit2._id,
        proofType: 'note',
        note: 'Engineered modular API routes and tested boundary validations for 2 hours with zero phone interruptions.',
        status: 'approved',
        reviewedBy: admin._id,
        reviewedAt: new Date(),
      });

      // Submission 3: Rejected proof with recorded rejection reason
      const rejectedSub = await ProofSubmission.create({
        user: demoUser._id,
        habit: habit1._id,
        proofType: 'note',
        note: 'Did some stretching while checking social media.',
        status: 'rejected',
        reviewedBy: admin._id,
        reviewedAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
        rejectionReason: 'Session does not meet focus criteria. Continuous mindfulness without social media required.',
      });

      // 4. Seed Actual Admin Audit Action Records
      await AdminAction.create([
        {
          admin: admin._id,
          adminName: admin.name,
          adminEmail: admin.email,
          adminAvatar: admin.avatar || '',
          actionType: 'Approved Habit Submission',
          actionDate: new Date(),
          relatedUser: user2._id,
          relatedUserName: user2.name,
          relatedHabit: habit2._id,
          relatedHabitName: habit2.name,
          reviewStatus: 'Approved',
          rejectionReason: '',
          submissionId: approvedSub._id,
        },
        {
          admin: admin._id,
          adminName: admin.name,
          adminEmail: admin.email,
          adminAvatar: admin.avatar || '',
          actionType: 'Rejected Habit Submission',
          actionDate: new Date(Date.now() - 24 * 60 * 60 * 1000),
          relatedUser: demoUser._id,
          relatedUserName: demoUser.name,
          relatedHabit: habit1._id,
          relatedHabitName: habit1.name,
          reviewStatus: 'Rejected',
          rejectionReason: 'Session does not meet focus criteria. Continuous mindfulness without social media required.',
          submissionId: rejectedSub._id,
        },
      ]);
      console.log(`[Seed] ✅ Seeded initial proof submissions and admin audit history.`);
    }

    // 5. Seed Default Achievements
    const defaultAchievements = [
      {
        key: 'first_habit',
        title: 'The First Spark',
        description: 'Created your very first habit on GoReflexa.',
        icon: 'Sparkles',
        category: 'habits',
        criteriaType: 'total_habits',
        targetValue: 1,
        xpReward: 50,
      },
      {
        key: 'streak_3',
        title: 'Building Momentum',
        description: 'Maintained an unbroken 3-day completion streak.',
        icon: 'Flame',
        category: 'streak',
        criteriaType: 'streak_days',
        targetValue: 3,
        xpReward: 100,
      },
      {
        key: 'streak_7',
        title: '7-Day Warrior',
        description: 'Crushed a full 7-day uninterrupted streak.',
        icon: 'Shield',
        category: 'streak',
        criteriaType: 'streak_days',
        targetValue: 7,
        xpReward: 250,
      },
      {
        key: 'proof_master',
        title: 'Verifiable Proof Master',
        description: 'Submitted 5 photo, video, or note reflection proofs.',
        icon: 'Camera',
        category: 'proofs',
        criteriaType: 'total_proofs',
        targetValue: 5,
        xpReward: 150,
      },
      {
        key: 'level_3_attained',
        title: 'Consistent Practicioner',
        description: 'Ascended to Level 3 through dedication and discipline.',
        icon: 'Award',
        category: 'level',
        criteriaType: 'reach_level',
        targetValue: 3,
        xpReward: 300,
      },
    ];

    for (const ach of defaultAchievements) {
      await Achievement.findOneAndUpdate({ key: ach.key }, { $set: ach }, { upsert: true, new: true });
    }

    // 6. Seed Default Rewards
    const defaultRewards = [
      {
        title: 'Golden Aura Badge',
        description: 'Exclusive golden profile ring highlighting your consistency.',
        costXP: 250,
        icon: 'Award',
        tier: 'bronze',
        category: 'badge',
      },
      {
        title: 'Honor Guardian Title',
        description: 'Display the honorary "Honor Guardian" title next to your username.',
        costXP: 500,
        icon: 'ShieldCheck',
        tier: 'silver',
        category: 'title',
      },
      {
        title: 'Midnight Obsidian Theme',
        description: 'Unlock the sleek high-contrast dark theme mode for your dashboard.',
        costXP: 750,
        icon: 'Palette',
        tier: 'gold',
        category: 'theme',
      },
      {
        title: 'Master of Willpower Trophy',
        description: 'Permanent prestige showcase item on your public reflexa card.',
        costXP: 1200,
        icon: 'Crown',
        tier: 'platinum',
        category: 'perk',
      },
    ];

    for (const rew of defaultRewards) {
      await Reward.findOneAndUpdate({ title: rew.title }, { $set: rew }, { upsert: true, new: true });
    }

    console.log('[Seed] Database initialization completed successfully! 🎉');
  } catch (error: any) {
    console.error('[Seed] Error during seeding:', error);
  }
};

if (require.main === module) {
  seedDatabase().then(() => {
    mongoose.connection.close();
    process.exit(0);
  });
}

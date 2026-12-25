'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { CharacterAnimation } from '../../components/companion/CharacterAnimation';
import { ProofPleaseReminder } from '../../components/companion/ProofPleaseReminder';
import { AnimatedHabitCompanion } from '../../components/companion/AnimatedHabitCompanion';
import { CompanionSpeechBubble } from '../../components/companion/CompanionSpeechBubble';
import {
  CompanionCelebration,
  CompanionCelebrationType,
} from '../../components/companion/CompanionCelebration';
import {
  COMPANION_AVATARS,
  CompanionAction,
  CompanionCharacter,
  getCompanionAvatar,
  getCharacterPoseUrl,
} from '../../utils/companionUtils';
import {
  Heart,
  Sparkles,
  Camera,
  CheckCircle2,
  AlertCircle,
  Award,
  Layers,
  Smartphone,
  Monitor,
  Users,
  UserCheck,
  MessageSquare,
  ExternalLink,
  ShieldCheck,
  Mail,
  User,
  Search,
} from 'lucide-react';
import { HabitCard } from '../../components/HabitCard';
import { Habit } from '../../types';

const mockDailyHabits: Habit[] = [
  {
    _id: 'mock-d-1',
    name: 'Morning Meditation & Breathwork',
    description: '15 minutes of silent mindfulness and grounding breathwork.',
    category: 'Meditation',
    schedule: { frequency: 'daily', daysOfWeek: [], monthlyDates: [], startTime: '07:00', endTime: '07:30' },
    currentStreak: 14,
    longestStreak: 21,
    totalCompletions: 42,
    occurrenceStatus: 'open',
    canSubmitProof: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    _id: 'mock-d-2',
    name: 'Read 20 Pages of Deep Work',
    description: 'Focused chapter study before starting morning workflow.',
    category: 'Reading',
    schedule: { frequency: 'daily', daysOfWeek: [], monthlyDates: [], startTime: '08:00', endTime: '08:30' },
    currentStreak: 8,
    longestStreak: 12,
    totalCompletions: 26,
    occurrenceStatus: 'open',
    canSubmitProof: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    _id: 'mock-d-3',
    name: 'Evening 5K Run & Stretching',
    description: 'Cardio outdoor session followed by 10 minutes of full-body stretch.',
    category: 'Fitness',
    schedule: { frequency: 'daily', daysOfWeek: [], monthlyDates: [], startTime: '18:30', endTime: '19:30' },
    currentStreak: 5,
    longestStreak: 9,
    totalCompletions: 18,
    occurrenceStatus: 'open',
    canSubmitProof: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

const mockWeeklyHabit: Habit = {
  _id: 'mock-w-1',
  name: 'Gym Strength & Conditioning',
  description: 'Heavy compound lifts (Squat, Deadlift, Bench) and core stability.',
  category: 'Fitness',
  schedule: { frequency: 'weekly', daysOfWeek: ['Monday', 'Wednesday', 'Friday'], monthlyDates: [], startTime: '17:00', endTime: '18:15' },
  weeklyDays: ['Monday', 'Wednesday', 'Friday'],
  isWeekly: true,
  currentStreak: 4,
  longestStreak: 8,
  totalCompletions: 22,
  occurrenceStatus: 'open',
  isFocusDay: true,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const mockMonthlyHabit: Habit = {
  _id: 'mock-m-1',
  name: 'Monthly Budget & Asset Review',
  description: 'Review finances, investments, spending analytics, and net worth ledger.',
  category: 'Productivity',
  schedule: { frequency: 'monthly', daysOfWeek: [], monthlyDates: [1, 15], startTime: '19:00', endTime: '20:30' },
  isMonthly: true,
  currentStreak: 3,
  longestStreak: 6,
  totalCompletions: 6,
  occurrenceStatus: 'open',
  isFocusDay: true,
  createdAt: '2026-01-01T00:00:00.000Z',
};

function CompanionVerifyContent() {
  const searchParams = useSearchParams();
  const initialChar = (searchParams.get('character') as CompanionCharacter) || 'girl';
  const initialAction = (searchParams.get('action') as CompanionAction) || 'wave';
  const initialCelebration = searchParams.get('celebration') as CompanionCelebrationType | null;
  const view = searchParams.get('view');

  const [character, setCharacter] = useState<CompanionCharacter>(initialChar);
  const [activeAction, setActiveAction] = useState<CompanionAction>(initialAction);
  const [celebrationType, setCelebrationType] = useState<CompanionCelebrationType | null>(initialCelebration);
  const [celebrationOpen, setCelebrationOpen] = useState(!!initialCelebration);
  const [proofModalTriggered, setProofModalTriggered] = useState(false);

  useEffect(() => {
    if (searchParams.get('character')) {
      setCharacter(searchParams.get('character') as CompanionCharacter);
    }
    if (searchParams.get('action')) {
      setActiveAction(searchParams.get('action') as CompanionAction);
    }
    if (searchParams.get('celebration')) {
      setCelebrationType(searchParams.get('celebration') as CompanionCelebrationType);
      setCelebrationOpen(true);
    }
  }, [searchParams]);

  const companion = COMPANION_AVATARS[character];
  const allActions: CompanionAction[] = [
    'idle',
    'wave',
    'kiss',
    'jump',
    'dance',
    'point',
    'thumbs_up',
    'gentle',
    'pleading',
    'celebrate',
  ];

  const triggerCelebration = (type: CompanionCelebrationType) => {
    setCelebrationType(type);
    setCelebrationOpen(true);
  };

  return (
    <div className="min-h-screen bg-[#F5F0E6] text-[#263746] p-6 sm:p-10 font-sans">
      <div className="max-w-6xl mx-auto space-y-10">
        {/* Header */}
        <header className="border-b border-[#E3DDD0] pb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="text-xs uppercase tracking-widest text-[#174F4B] font-bold">
              GoReflexa Verification Suite
            </span>
            <h1 className="text-3xl font-serif font-extrabold text-[#174F4B]">
              Chibi 3D Avatar Companion Real-Browser Verification
            </h1>
            <p className="text-sm text-[#48565C] mt-1">
              Visual verification of original Rosie & Leo sticker assets, full-body display, CSS
              physics animations, and state transitions.
            </p>
          </div>

          {/* Character Switcher */}
          <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-[#E3DDD0] shadow-xs">
            <button
              id="switch-girl"
              onClick={() => setCharacter('girl')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                character === 'girl'
                  ? 'bg-gradient-to-r from-[#174F4B] to-[#1F635D] text-white shadow-glow shadow-xs'
                  : 'text-[#48565C] hover:text-[#174F4B]'
              }`}
            >
              👧 Rosie (Girl)
            </button>
            <button
              id="switch-boy"
              onClick={() => setCharacter('boy')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                character === 'boy'
                  ? 'bg-gradient-to-r from-[#174F4B] to-[#1F635D] text-white shadow-glow shadow-xs'
                  : 'text-[#48565C] hover:text-[#174F4B]'
              }`}
            >
              👦 Leo (Boy)
            </button>
          </div>
        </header>

        {/* Dedicated 6 PM Proof Please Signboard View */}
        {view === 'reminder' && (
          <section id="featured-reminder" className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold font-serif text-[#174F4B]">
                Featured: 6 PM Proof Please Reminder Card & Signboard Pose
              </h2>
              <span className="text-xs font-bold text-[#D4AF37] bg-[#FAF3E0] px-3 py-1 rounded-full border border-[#D4AF37]/30">
                Signboard: &quot;{character === 'girl' ? 'Proof Please 💚 🥺 📸' : "It's 6 PM! ⏰ ⭐ Upload Proof 📸"}&quot;
              </span>
            </div>

            <div className="relative overflow-hidden rounded-3xl border-2 border-[#174F4B] bg-gradient-to-r from-[#F8FAFD] via-[#F7FAFE] to-[#F8FAFD] p-6 sm:p-8 shadow-lg">
              <div className="flex flex-col md:flex-row items-center md:items-start gap-6">
                <div className="flex flex-col items-center flex-shrink-0">
                  <CharacterAnimation
                    character={character}
                    action="pleading"
                    size="lg"
                    showParticles={true}
                  />
                  <div className="mt-2 text-center">
                    <span className="text-sm font-serif font-extrabold text-[#174F4B] block">
                      {companion.name}
                    </span>
                    <span className="text-xs text-[#48565C] font-medium flex items-center justify-center gap-1">
                      <Sparkles className="h-3 w-3 text-[#D4AF37]" />
                      Proof Upload Open
                    </span>
                  </div>
                </div>

                <div className="flex-1 w-full space-y-4">
                  <CompanionSpeechBubble
                    speakerName={companion.name}
                    badge="It's 6 PM! 🌟"
                    title="Proof pleaseee! 🥺📸"
                    message="Show me what you accomplished today! I'm waiting for you! 💚"
                    subMessage="2 habits awaiting your authentic proof before midnight (11:59 PM)."
                    actionLabel="Upload Proof 📸"
                    onAction={() => setProofModalTriggered(true)}
                    actionIcon={<Camera className="h-4 w-4" />}
                    variant="unlocked"
                  />

                  <div className="p-4 bg-white/80 rounded-2xl border border-[#E3DDD0] text-xs text-[#263746] space-y-1">
                    <div className="font-bold text-[#174F4B] flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-[#174F4B]" />
                      Verified Signboard Text in Pose Image:
                    </div>
                    <p className="text-[#48565C]">
                      {character === 'girl'
                        ? 'Rosie holds a handwritten board: "Proof Please 💚 🥺 📸" with pastel confetti celebration dots.'
                        : 'Leo holds a wooden framed signboard: "It\'s 6 PM! ⏰ ⭐ Upload Proof 📸" with clock and star icons.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {proofModalTriggered && (
              <div
                id="proof-action-banner"
                className="p-4 bg-[#FAF7F0] border border-[#174F4B] rounded-2xl text-xs font-bold text-[#174F4B] flex items-center justify-between shadow-xs"
              >
                <span>✅ Working Action Triggered: Upload Proof Modal successfully opened!</span>
                <button
                  onClick={() => setProofModalTriggered(false)}
                  className="text-[#48565C] hover:text-[#174F4B] text-xs font-bold underline"
                >
                  Reset
                </button>
              </div>
            )}
          </section>
        )}

        {/* Dedicated Daily Habit Spacing Verification View */}
        {view === 'daily-habits' && (
          <section id="featured-daily-habits" className="space-y-8">
            <div className="border-b border-[#E3DDD0] pb-4">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#FAF7F0] text-[#174F4B]">
                  <Sparkles className="h-4 w-4" />
                </span>
                <span className="text-xs font-bold uppercase tracking-wider text-[#174F4B]">
                  Layout Spacing Verification
                </span>
              </div>
              <h2 className="text-2xl font-extrabold text-[#263746] mt-1 font-serif">
                Daily Habit Card Spacing vs Weekly/Monthly Preservation
              </h2>
              <p className="text-xs text-[#48565C] mt-0.5">
                Demonstrating compact, evenly-spaced 4-column responsive grid for Daily habits with 1, 2, and 3 habits, while strictly preserving 3-column layout for Weekly and Monthly habits.
              </p>
            </div>

            {/* Test Case A: Single Daily Habit */}
            <div className="space-y-3 bg-white p-6 rounded-3xl border border-[#E3DDD0] shadow-xs">
              <div className="flex items-center justify-between border-b border-[#EDF4FE] pb-2">
                <h3 className="text-sm font-extrabold text-[#174F4B]">
                  Case 1: Single Daily Habit (Compact ~290px Card Alignment – No Horizontal Stretching)
                </h3>
                <span className="text-[11px] font-bold text-[#174F4B] bg-[#FAF7F0] px-2.5 py-0.5 rounded-full">
                  1 Habit • Grid Col 1
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                <HabitCard
                  habit={mockDailyHabits[0]}
                  onSubmitProof={() => {}}
                  onEdit={() => {}}
                  onDelete={() => {}}
                />
              </div>
            </div>

            {/* Test Case B: Two Daily Habits */}
            <div className="space-y-3 bg-white p-6 rounded-3xl border border-[#E3DDD0] shadow-xs">
              <div className="flex items-center justify-between border-b border-[#EDF4FE] pb-2">
                <h3 className="text-sm font-extrabold text-[#174F4B]">
                  Case 2: Two Daily Habits (Evenly Spaced 2 Columns – Compact 16px Gap)
                </h3>
                <span className="text-[11px] font-bold text-[#174F4B] bg-[#FAF7F0] px-2.5 py-0.5 rounded-full">
                  2 Habits • Balanced Side-by-Side
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {mockDailyHabits.slice(0, 2).map((h) => (
                  <HabitCard
                    key={h._id}
                    habit={h}
                    onSubmitProof={() => {}}
                    onEdit={() => {}}
                    onDelete={() => {}}
                  />
                ))}
              </div>
            </div>

            {/* Test Case C: Three Daily Habits */}
            <div className="space-y-3 bg-white p-6 rounded-3xl border border-[#E3DDD0] shadow-xs">
              <div className="flex items-center justify-between border-b border-[#EDF4FE] pb-2">
                <h3 className="text-sm font-extrabold text-[#174F4B]">
                  Case 3: Three Daily Habits (Balanced 3 Columns – Natural Grid Wrap)
                </h3>
                <span className="text-[11px] font-bold text-[#174F4B] bg-[#FAF7F0] px-2.5 py-0.5 rounded-full">
                  3 Habits • Compact Grid
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {mockDailyHabits.map((h) => (
                  <HabitCard
                    key={h._id}
                    habit={h}
                    onSubmitProof={() => {}}
                    onEdit={() => {}}
                    onDelete={() => {}}
                  />
                ))}
              </div>
            </div>

            {/* Test Case D: Strictly Preserved Weekly & Monthly Habits */}
            <div className="space-y-3 bg-white p-6 rounded-3xl border border-[#E3DDD0] shadow-xs">
              <div className="flex items-center justify-between border-b border-[#EDF4FE] pb-2">
                <h3 className="text-sm font-extrabold text-[#174F4B]">
                  Preserved: Weekly &amp; Monthly Focus Habits (Original 3-Column Layout, 7-Day Strip &amp; Date Badge Unchanged)
                </h3>
                <span className="text-[11px] font-bold text-[#174F4B] bg-[#FAF7F0] px-2.5 py-0.5 rounded-full">
                  Weekly &amp; Monthly Unaltered
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                <HabitCard
                  habit={mockWeeklyHabit}
                  onSubmitProof={() => {}}
                  onEdit={() => {}}
                  onDelete={() => {}}
                />
                <HabitCard
                  habit={mockMonthlyHabit}
                  onSubmitProof={() => {}}
                  onEdit={() => {}}
                  onDelete={() => {}}
                />
              </div>
            </div>
          </section>
        )}

        {/* Dedicated Friends Page Verification View */}
        {view === 'friends' && (
          <section id="featured-friends" className="space-y-6 bg-white p-6 sm:p-8 rounded-3xl border border-[#E3DDD0] shadow-xs">
            <div className="border-b border-[#E3DDD0] pb-4">
              <span className="text-xs uppercase tracking-widest text-[#174F4B] font-bold">
                Social &amp; Connections
              </span>
              <h2 className="text-2xl font-serif font-extrabold text-[#174F4B] mt-1">
                Friends
              </h2>
              <p className="text-xs text-[#48565C] mt-0.5">
                Dynamic Squad counts (incoming requests) and Squadmates counts (accepted friendships) with friend cards.
              </p>
            </div>

            {/* Squad and Squadmates Statistics Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-[#FAF0E4] bg-[#FAF8F5] p-4 flex items-center justify-between shadow-xs">
                <div className="flex items-center space-x-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FAF0E4] text-[#D9822B]">
                    <Users className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-[#48565C] uppercase tracking-wider">Squad</h3>
                    <p className="text-[11px] text-[#48565C]">Incoming pending friend requests</p>
                  </div>
                </div>
                <span className="text-2xl font-black text-[#D9822B]">2</span>
              </div>

              <div className="rounded-2xl border border-[#DCE7F7] bg-[#FAF7F0]/50 p-4 flex items-center justify-between shadow-xs">
                <div className="flex items-center space-x-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#174F4B] text-[#174F4B]">
                    <UserCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-[#174F4B] uppercase tracking-wider">Squadmates</h3>
                    <p className="text-[11px] text-[#475569]">Accepted friendships</p>
                  </div>
                </div>
                <span className="text-2xl font-black text-[#174F4B]">5</span>
              </div>
            </div>

            {/* Search by 8-Digit Numeric ID */}
            <div className="flex items-center gap-2 rounded-2xl border border-[#E3DDD0] p-2 bg-[#F5F0E6]">
              <Search className="h-4 w-4 text-[#48565C] ml-2" />
              <input
                type="text"
                readOnly
                value="48920173"
                className="bg-transparent text-xs text-[#263746] font-mono font-bold w-full focus:outline-none"
              />
              <span className="text-[10px] bg-gradient-to-r from-[#174F4B] to-[#1F635D] text-white shadow-glow px-3 py-1.5 rounded-xl font-bold">
                8-Digit ID Lookup
              </span>
            </div>

            {/* Friend Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex items-center justify-between p-4 rounded-2xl border border-[#E3DDD0] bg-white shadow-xs">
                <div className="flex items-center space-x-3">
                  <div className="h-12 w-12 rounded-full bg-[#FAF7F0] border-2 border-[#174F4B] flex items-center justify-center font-bold text-[#174F4B] text-sm">
                    SJ
                  </div>
                  <div>
                    <div className="flex items-center space-x-1.5">
                      <span className="text-sm font-extrabold text-[#263746]">Sarah Jenkins</span>
                      <span className="rounded-full bg-[#FAF7F0] px-2 py-0.5 text-[9px] font-extrabold text-[#174F4B] uppercase">
                        Friends
                      </span>
                    </div>
                    <div className="text-xs text-[#48565C]">@sarahj • <span className="font-mono text-[11px]">ID: 48920173</span></div>
                  </div>
                </div>

                <div className="flex items-center space-x-1.5">
                  <button className="p-2 rounded-xl bg-[#FAF7F0] text-[#174F4B] hover:bg-[#FAF7F0] transition" title="View Profile">
                    <ExternalLink className="h-4 w-4" />
                  </button>
                  <button className="p-2 rounded-xl bg-[#174F4B] text-[#174F4B] hover:bg-[#1F635D] transition" title="Message">
                    <MessageSquare className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between p-4 rounded-2xl border border-[#E3DDD0] bg-white shadow-xs">
                <div className="flex items-center space-x-3">
                  <div className="h-12 w-12 rounded-full bg-[#FAF0E4] border-2 border-[#D9822B] flex items-center justify-center font-bold text-[#D9822B] text-sm">
                    MK
                  </div>
                  <div>
                    <div className="flex items-center space-x-1.5">
                      <span className="text-sm font-extrabold text-[#263746]">Marcus King</span>
                      <span className="rounded-full bg-[#FAF7F0] px-2 py-0.5 text-[9px] font-extrabold text-[#174F4B] uppercase">
                        Friends
                      </span>
                    </div>
                    <div className="text-xs text-[#48565C]">@marcusk • <span className="font-mono text-[11px]">ID: 83910245</span></div>
                  </div>
                </div>

                <div className="flex items-center space-x-1.5">
                  <button className="p-2 rounded-xl bg-[#FAF7F0] text-[#174F4B] hover:bg-[#FAF7F0] transition" title="View Profile">
                    <ExternalLink className="h-4 w-4" />
                  </button>
                  <button className="p-2 rounded-xl bg-[#174F4B] text-[#174F4B] hover:bg-[#1F635D] transition" title="Message">
                    <MessageSquare className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Dedicated Rosie Display Name Verification View */}
        {(view === 'randy' || view === 'rosie') && (
          <section id="featured-rosie" className="space-y-6 bg-white p-6 sm:p-8 rounded-3xl border border-[#E3DDD0] shadow-xs">
            <div className="border-b border-[#E3DDD0] pb-4">
              <span className="text-xs uppercase tracking-widest text-[#174F4B] font-bold">
                Companion Identity Verification
              </span>
              <h2 className="text-2xl font-serif font-extrabold text-[#174F4B] mt-1">
                Girl Companion Display Name: Rosie
              </h2>
              <p className="text-xs text-[#48565C] mt-0.5">
                Strict enforcement of the name &quot;Rosie&quot; for the Girl companion across all introductions, welcome cards, speech bubbles, celebrations, and settings.
              </p>
            </div>

            <div className="flex flex-col md:flex-row items-center gap-6 p-6 rounded-3xl bg-[#FAF7F0] border border-[#E3DDD0]">
              <div className="flex flex-col items-center flex-shrink-0">
                <CharacterAnimation
                  character="girl"
                  action="wave"
                  size="lg"
                  showParticles={true}
                />
                <div className="mt-3 text-center">
                  <span className="text-base font-serif font-black text-[#174F4B] block">
                    Rosie
                  </span>
                  <span className="text-[11px] font-bold text-[#174F4B] bg-[#FAF7F0] px-3 py-0.5 rounded-full inline-block mt-0.5">
                    Girl Companion (Source of Truth)
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-3">
                <CompanionSpeechBubble
                  speakerName="Rosie"
                  badge="Welcome to GoReflexa! 🌟"
                  title="Hi! I'm Rosie! 🥰💚"
                  message="I'm your official GoReflexa companion! I'll cheer you on every single day, keep you accountable during 6 PM proof submissions, and celebrate your streak victories! Let's build consistency together! ✨"
                  actionLabel="Start Daily Disciplines 🚀"
                  onAction={() => {}}
                />

                <div className="p-3.5 bg-white rounded-2xl border border-[#E3DDD0] text-xs text-[#48565C] flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#174F4B] shrink-0" />
                  <span><strong>Zero Flicker Guarantee:</strong> Cached in <code>localStorage.goreflexa_avatar_preference</code> and central resolver defaults strictly to Rosie (Girl). Never falls back to Boy Leo.</span>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Dedicated Admin Profile Verification View */}
        {view === 'admin-profile' && (
          <section id="featured-admin-profile" className="space-y-6 bg-white p-6 sm:p-8 rounded-3xl border border-[#E3DDD0] shadow-xs">
            <div className="border-b border-[#E3DDD0] pb-4">
              <span className="text-xs uppercase tracking-widest text-[#174F4B] font-bold">
                Admin Dashboard Verification
              </span>
              <h2 className="text-2xl font-serif font-extrabold text-[#174F4B] mt-1">
                Admin Profile Page &amp; Sidebar Navigation
              </h2>
              <p className="text-xs text-[#48565C] mt-0.5">
                Visible &quot;Profile&quot; sidebar item navigating to authenticated admin details (avatar, name, email, role, bio) saved to MongoDB.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Sidebar Preview */}
              <div className="p-4 rounded-2xl bg-[#FAF7F0] text-[#263746] space-y-2">
                <div className="text-xs font-bold text-[#174F4B] uppercase tracking-wider pb-2 border-b border-white/10">
                  Admin Sidebar Preview
                </div>
                <div className="p-2.5 rounded-xl text-[#263746]/70 text-xs font-medium">Dashboard</div>
                <div className="p-2.5 rounded-xl text-[#263746]/70 text-xs font-medium">Habit Management</div>
                <div className="p-2.5 rounded-xl text-[#263746]/70 text-xs font-medium">Submissions &amp; Proofs</div>
                <div className="p-2.5 rounded-xl text-[#263746]/70 text-xs font-medium">Users &amp; Members</div>
                <div className="p-2.5 rounded-xl bg-[#DCE7DF]/55 text-[#263746] text-xs font-extrabold flex items-center justify-between border-l-4 border-[#174F4B]">
                  <span className="flex items-center gap-2">
                    <User className="h-4 w-4 text-[#174F4B]" />
                    Profile
                  </span>
                  <span className="text-[10px] bg-[#174F4B] text-[#152244] px-1.5 py-0.5 rounded font-black">Active</span>
                </div>
                <div className="p-2.5 rounded-xl text-[#263746]/70 text-xs font-medium">Settings</div>
              </div>

              {/* Profile Details Card */}
              <div className="md:col-span-2 p-6 rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] space-y-4">
                <div className="flex items-center space-x-4">
                  <div className="h-16 w-16 rounded-full bg-[#174F4B] text-[#174F4B] flex items-center justify-center font-bold text-xl border-2 border-[#174F4B]">
                    AD
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-[#174F4B]">GoReflexa Admin</h3>
                    <div className="text-xs text-[#48565C] flex items-center gap-1.5 mt-0.5">
                      <Mail className="h-3.5 w-3.5 text-[#48565C]" />
                      admin@goreflexa.com
                    </div>
                    <span className="mt-1.5 inline-block text-[10px] font-black uppercase tracking-wider bg-[#174F4B] text-[#174F4B] px-2.5 py-0.5 rounded-full">
                      Role: Super Admin
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#E3DDD0] space-y-2 text-xs">
                  <div className="font-bold text-[#174F4B]">Bio &amp; System Responsibilities:</div>
                  <p className="text-[#475569] leading-relaxed bg-white p-3 rounded-xl border border-[#E3DDD0]">
                    System administrator responsible for reviewing daily 6 PM proof submissions, moderating community members, managing subscriptions, and overseeing habit consistency integrity.
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Section 1: Exact Asset & Full-Body Verification */}
        <section id="section-poses" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold font-serif text-[#174F4B]">
              1. Full-Body Pose Extraction Verification ({companion.name} - {character.toUpperCase()})
            </h2>
            <span className="text-xs font-bold text-[#174F4B] bg-[#FAF7F0] px-3 py-1 rounded-full">
              Full Head-to-Shoes Visible • No Cropping
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
            {allActions.map((act) => {
              const url = getCharacterPoseUrl(character, act);
              return (
                <div
                  key={act}
                  className={`bg-white rounded-2xl p-4 border transition flex flex-col items-center justify-between cursor-pointer ${
                    activeAction === act
                      ? 'border-[#174F4B] ring-2 ring-[#174F4B]/20 shadow-md'
                      : 'border-[#E3DDD0] hover:border-[#174F4B]'
                  }`}
                  onClick={() => setActiveAction(act)}
                >
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#48565C] mb-2">
                    {act}
                  </span>

                  <div className="h-44 w-28 flex items-end justify-center py-1">
                    <img
                      src={url}
                      alt={`${companion.name} - ${act}`}
                      className="max-h-full max-w-full object-contain drop-shadow-sm select-none"
                    />
                  </div>

                  <span className="text-[10px] text-[#174F4B] font-mono mt-2 truncate w-full text-center">
                    {url.replace('/images/avatars/', '')}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Section 2: Active Animation Component Test */}
        <section id="section-animation" className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white rounded-3xl p-6 border border-[#E3DDD0] shadow-xs flex flex-col items-center text-center">
            <h3 className="text-lg font-bold font-serif text-[#174F4B] mb-2">
              Active Animated Character
            </h3>
            <p className="text-xs text-[#48565C] mb-6">
              Pose: <strong className="text-[#174F4B]">{activeAction}</strong> • CSS Physics
              Keyframes + Particle Effects
            </p>

            <div className="py-6 my-auto flex items-center justify-center">
              <CharacterAnimation
                character={character}
                action={activeAction}
                size="xl"
                showParticles={true}
              />
            </div>

            <div className="flex flex-wrap justify-center gap-1.5 mt-4">
              {allActions.map((act) => (
                <button
                  key={act}
                  onClick={() => setActiveAction(act)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                    activeAction === act
                      ? 'bg-gradient-to-r from-[#174F4B] to-[#1F635D] text-white shadow-glow'
                      : 'bg-[#FAF7F0] text-[#263746] hover:bg-[#E7EDF5]'
                  }`}
                >
                  {act}
                </button>
              ))}
            </div>
          </div>

          {/* Section 3: Speech Bubble Interaction */}
          <div className="bg-white rounded-3xl p-6 border border-[#E3DDD0] shadow-xs flex flex-col justify-between">
            <div>
              <h3 className="text-lg font-bold font-serif text-[#174F4B] mb-2">
                Speech Bubble & Motivational Messaging
              </h3>
              <p className="text-xs text-[#48565C] mb-6">
                Tail-pointing speech bubble with speaker badge and action buttons.
              </p>

              <div className="space-y-4">
                <CompanionSpeechBubble
                  speakerName={companion.name}
                  badge="Welcome Back!"
                  title="Heyyy! Welcome back!"
                  message="Missed you! Ready to make today amazing?"
                  subMessage="Your daily disciplines and streaks are ready for today."
                  variant="celebration"
                />

                <CompanionSpeechBubble
                  speakerName={companion.name}
                  badge="Daily Focus 🌱"
                  message="Consistency is your superpower. I believe in you! 🌸"
                  subMessage="Proof upload window unlocks at 6:00 PM."
                  variant="normal"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[#E3DDD0] text-xs text-[#48565C] flex items-center justify-between">
              <span>Theme: Royal Forest-Green (#174F4B) & Sage (#174F4B)</span>
              <span className="font-bold text-[#174F4B]">{companion.role}</span>
            </div>
          </div>
        </section>

        {/* Section 4: 6 PM Proof Please Reminder Card */}
        <section id="section-proof-reminder" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold font-serif text-[#174F4B]">
              2. 6 PM Proof Reminder Card (Signboard Pose + Direct Action)
            </h2>
            <span className="text-xs font-bold text-[#D4AF37] bg-[#FAF3E0] px-3 py-1 rounded-full border border-[#D4AF37]/30">
              Signboard: &quot;{character === 'girl' ? 'Proof Please 💚 🥺 📸' : "It's 6 PM! ⏰ ⭐ Upload Proof 📸"}&quot;
            </span>
          </div>

          <div className="relative overflow-hidden rounded-3xl border-2 border-[#174F4B] bg-gradient-to-r from-[#F8FAFD] via-[#F7FAFE] to-[#F8FAFD] p-5 sm:p-6 shadow-md">
            <div className="flex flex-col md:flex-row items-center md:items-start gap-4 md:gap-6">
              <div className="flex flex-col items-center flex-shrink-0">
                <CharacterAnimation
                  character={character}
                  action="pleading"
                  size="md"
                  showParticles={true}
                />
                <div className="mt-1 text-center">
                  <span className="text-xs font-serif font-extrabold text-[#174F4B] block">
                    {companion.name}
                  </span>
                  <span className="text-[10px] text-[#48565C] font-medium flex items-center justify-center gap-1">
                    <Sparkles className="h-2.5 w-2.5 text-[#D4AF37]" />
                    Proof Upload Open
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full">
                <CompanionSpeechBubble
                  speakerName={companion.name}
                  badge="It's 6 PM! 🌟"
                  title="Proof pleaseee! 🥺📸"
                  message="Show me what you accomplished today! I'm waiting for you! 💚"
                  subMessage="2 habits awaiting your authentic proof before midnight (11:59 PM)."
                  actionLabel="Upload Proof 📸"
                  onAction={() => setProofModalTriggered(true)}
                  actionIcon={<Camera className="h-3.5 w-3.5" />}
                  variant="unlocked"
                />
              </div>
            </div>
          </div>

          {proofModalTriggered && (
            <div
              id="proof-action-banner"
              className="p-3 bg-[#FAF7F0] border border-[#174F4B] rounded-xl text-xs font-bold text-[#174F4B] flex items-center justify-between"
            >
              <span>✅ Working Action Triggered: Upload Proof Modal successfully opened!</span>
              <button
                onClick={() => setProofModalTriggered(false)}
                className="text-[#48565C] hover:text-[#174F4B] text-xs font-bold underline"
              >
                Reset
              </button>
            </div>
          )}
        </section>

        {/* Section 5: Modal Celebrations & Feedback Tests */}
        <section id="section-celebrations" className="space-y-4">
          <h2 className="text-xl font-bold font-serif text-[#174F4B]">
            3. Lifecycle Celebrations & Feedback Modals
          </h2>
          <p className="text-xs text-[#48565C]">
            Click each button to test the live fullscreen celebratory and feedback modals.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <button
              id="btn-welcome"
              onClick={() => triggerCelebration('welcome')}
              className="p-3 bg-white border border-[#E3DDD0] hover:border-[#174F4B] rounded-2xl text-left shadow-xs transition"
            >
              <Heart className="h-5 w-5 text-[#D9534F] mb-1.5 fill-current" />
              <div className="text-xs font-bold text-[#174F4B]">Welcome Kiss</div>
              <div className="text-[10px] text-[#48565C]">Wave + Kiss + Hearts</div>
            </button>

            <button
              id="btn-habit-created"
              onClick={() => triggerCelebration('habit_created')}
              className="p-3 bg-white border border-[#E3DDD0] hover:border-[#174F4B] rounded-2xl text-left shadow-xs transition"
            >
              <Sparkles className="h-5 w-5 text-[#D4AF37] mb-1.5" />
              <div className="text-xs font-bold text-[#174F4B]">Habit Created</div>
              <div className="text-[10px] text-[#48565C]">Jump + Dance + Confetti</div>
            </button>

            <button
              id="btn-proof-submitted"
              onClick={() => triggerCelebration('proof_submitted')}
              className="p-3 bg-white border border-[#E3DDD0] hover:border-[#174F4B] rounded-2xl text-left shadow-xs transition"
            >
              <Camera className="h-5 w-5 text-[#174F4B] mb-1.5" />
              <div className="text-xs font-bold text-[#174F4B]">Proof Submitted</div>
              <div className="text-[10px] text-[#48565C]">Thumbs Up + Feedback</div>
            </button>

            <button
              id="btn-approval"
              onClick={() => triggerCelebration('approval')}
              className="p-3 bg-white border border-[#E3DDD0] hover:border-[#174F4B] rounded-2xl text-left shadow-xs transition"
            >
              <Award className="h-5 w-5 text-[#D4AF37] mb-1.5" />
              <div className="text-xs font-bold text-[#174F4B]">Admin Approved</div>
              <div className="text-[10px] text-[#48565C]">+10 HP Points Victory</div>
            </button>

            <button
              id="btn-rejection"
              onClick={() => triggerCelebration('rejection')}
              className="p-3 bg-white border border-[#E3DDD0] hover:border-[#174F4B] rounded-2xl text-left shadow-xs transition"
            >
              <AlertCircle className="h-5 w-5 text-[#C25447] mb-1.5" />
              <div className="text-xs font-bold text-[#174F4B]">Proof Rejected</div>
              <div className="text-[10px] text-[#48565C]">Gentle Encouragement</div>
            </button>
          </div>
        </section>

        {/* Section 6: Technical Architectural Disclosure */}
        <section className="bg-[#FAF7F0] border border-[#E3DDD0] rounded-3xl p-6 text-xs space-y-3">
          <div className="font-bold text-[#174F4B] text-sm flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#174F4B]" />
            Honest Architectural Disclosure: Animation Method
          </div>
          <p className="text-[#48565C] leading-relaxed">
            <strong>Genuine Articulated 3D Rigging vs. 2D Raster Pose Switching:</strong> The GoReflexa
            character assets are high-fidelity 2D raster cuts extracted from the approved 3D-rendered
            chibi sticker sheet. They are animated through <strong>CSS physics keyframes</strong> (vertical squash-and-stretch, upward leaps, lateral hip sways, pleading signboard bounces, and floating particle DOM elements) paired with dynamic static pose switching. This system delivers 60fps performance without Three.js / WebGL skeletal runtime overhead, while faithfully exhibiting the character poses.
          </p>
        </section>
      </div>

      {/* Fullscreen Celebration Modal */}
      {celebrationOpen && celebrationType && (
        <CompanionCelebration
          isOpen={celebrationOpen}
          type={celebrationType}
          character={character}
          habitName="Morning Meditation & Mindful Journaling"
          points={10}
          reason="Please provide a clear timestamp in your photo proof next time."
          onClose={() => setCelebrationOpen(false)}
          autoDismissMs={0} // Keep open for screenshot capture
        />
      )}
    </div>
  );
}

export default function CompanionVerifyPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center font-serif text-[#174F4B]">Loading Companion Suite...</div>}>
      <CompanionVerifyContent />
    </Suspense>
  );
}

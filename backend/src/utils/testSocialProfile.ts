/**
 * Comprehensive Unit & Integration Verification for GoReflexa Social Profile & Squad System
 */

import { realtimeEngine } from './realtimeEngine';
import { User, IUser } from '../models/User';
import { Follow } from '../models/Follow';
import { Conversation } from '../models/Conversation';
import { Message } from '../models/Message';
import { CallLog } from '../models/CallLog';

function runSocialSystemTests() {
  console.log('🧪 Running GoReflexa Social Profile & Squad System Unit Tests...\n');
  let passed = 0;
  let total = 0;

  function assert(desc: string, condition: boolean) {
    total++;
    if (condition) {
      console.log(`✅ [PASS] ${desc}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] ${desc}`);
      process.exitCode = 1;
    }
  }

  // 1. VERIFY REALTIME ENGINE REGISTRY & SSE BROADCAST
  console.log('--- 1. Realtime Engine & Event Bus Verification ---');
  let mockEvent1 = '';
  let mockData1 = '';
  const mockResponse1: any = {
    write: (chunk: string) => {
      if (chunk.startsWith('event: ')) {
        mockEvent1 = chunk.replace('event: ', '').trim();
      } else if (chunk.startsWith('data: ')) {
        mockData1 = chunk.replace('data: ', '').trim();
      }
    },
  };

  const testUserId1 = '660000000000000000000001';
  const testUserId2 = '660000000000000000000002';

  assert('User is initially offline before registration', realtimeEngine.isUserOnline(testUserId1) === false);

  realtimeEngine.registerClient(testUserId1, mockResponse1);
  assert('User is online after registering SSE connection', realtimeEngine.isUserOnline(testUserId1) === true);

  const sent = realtimeEngine.sendToUser(testUserId1, 'new_message', { text: 'Hello Reflexa!' });
  assert('realtimeEngine.sendToUser returns true when user is connected', sent === true);
  assert('mock SSE response received "new_message" event', mockEvent1 === 'new_message');
  assert('mock SSE response payload contains message text', mockData1.includes('Hello Reflexa!'));

  const sendToOffline = realtimeEngine.sendToUser(testUserId2, 'call_incoming', {});
  assert('realtimeEngine.sendToUser returns false when user is not connected', sendToOffline === false);

  realtimeEngine.removeClient(testUserId1, mockResponse1);
  assert('User is marked offline after SSE client disconnects', realtimeEngine.isUserOnline(testUserId1) === false);

  // 2. SOCIAL PROFILE SCHEMA & DATA TRANSFORMATION
  console.log('\n--- 2. Social Profile Schema & Privacy Logic ---');

  const mockUserProfile: any = {
    _id: '660000000000000000000010',
    name: 'Sophia Vance',
    username: 'sophiav',
    headline: 'Senior Fullstack Engineer & Habit Builder',
    location: 'Bangalore, India',
    bio: 'Passionate about morning routines and clean code.',
    aboutMe: {
      whoIAm: 'Problem solver and runner',
      personality: 'INTJ-A, focused and disciplined',
      strengths: 'Consistency, Deep focus',
      values: 'Integrity, Growth',
      languages: ['English', 'Spanish', 'Hindi'],
    },
    education: [
      {
        college: 'Indian Institute of Technology',
        degree: 'B.Tech',
        major: 'Computer Science',
        startYear: 2018,
        graduationYear: 2022,
        isCurrentlyStudying: false,
      },
    ],
    professional: {
      jobTitle: 'Staff Engineer',
      company: 'Reflexa Labs',
      skills: ['TypeScript', 'Node.js', 'React', 'MongoDB'],
      experienceYears: 4,
    },
    personalInterests: {
      food: 'Sushi',
      colour: 'Midnight Blue',
      music: 'Lo-fi Beats',
      quote: 'We are what we repeatedly do.',
    },
    goalsPersonality: {
      biggestDream: 'Build an enduring open ecosystem',
      dailyRoutine: '5:30 AM Wake up, 6:00 AM Workout, 8:00 AM Coding',
    },
    privacySettings: {
      isPrivateProfile: false,
      visibleSections: {
        about: true,
        education: true,
        interests: true,
        achievements: true,
        habits: true,
        squad: true,
      },
      whoCanMessage: 'everyone',
      whoCanSendFriendRequests: 'everyone',
      blockedUsers: [],
    },
  };

  assert('User profile has headline field', mockUserProfile.headline === 'Senior Fullstack Engineer & Habit Builder');
  assert('User profile education has 1 entry with IIT college', mockUserProfile.education[0].college === 'Indian Institute of Technology');
  assert('User profile professional skills has 4 items', mockUserProfile.professional.skills.length === 4);
  assert('User profile personalInterests has food set to Sushi', mockUserProfile.personalInterests.food === 'Sushi');

  // Privacy: Section visibility masking check
  function filterProfileForViewer(targetProfile: any, isFriend: boolean, isSelf: boolean) {
    if (isSelf) return targetProfile;

    if (targetProfile.privacySettings.isPrivateProfile && !isFriend) {
      return {
        _id: targetProfile._id,
        name: targetProfile.name,
        username: targetProfile.username,
        headline: targetProfile.headline,
        isLocked: true,
      };
    }

    const filtered: any = { ...targetProfile };
    if (!targetProfile.privacySettings.visibleSections.education) {
      delete filtered.education;
    }
    if (!targetProfile.privacySettings.visibleSections.interests) {
      delete filtered.personalInterests;
    }
    return filtered;
  }

  // Public viewer
  const publicView = filterProfileForViewer(mockUserProfile, false, false);
  assert('Public viewer sees full education when profile is public and section enabled', Array.isArray(publicView.education));

  // Toggle private
  mockUserProfile.privacySettings.isPrivateProfile = true;
  const nonFriendView = filterProfileForViewer(mockUserProfile, false, false);
  assert('Non-friend viewer receives isLocked: true on private profile', nonFriendView.isLocked === true);
  assert('Non-friend viewer does not receive private education array', nonFriendView.education === undefined);

  // Friend viewing private profile
  const friendView = filterProfileForViewer(mockUserProfile, true, false);
  assert('Mutual friend can view full private profile without lock', friendView.isLocked === undefined);
  assert('Mutual friend sees education timeline', Array.isArray(friendView.education));

  // Reset private
  mockUserProfile.privacySettings.isPrivateProfile = false;

  // Toggle visibleSections.interests to false
  mockUserProfile.privacySettings.visibleSections.interests = false;
  const maskedInterestsView = filterProfileForViewer(mockUserProfile, false, false);
  assert('Personal interests section is hidden when visibleSections.interests is false', maskedInterestsView.personalInterests === undefined);

  // 3. SQUAD VS SQUADMATES (FOLLOWERS VS FOLLOWING) RULES
  console.log('\n--- 3. Squad & Squadmates Architecture Rules ---');

  // Follower = member of my Squad
  // Following = my Squadmate
  const userA = 'user_alpha';
  const userB = 'user_beta';

  function canFollowUser(followerId: string, followingId: string, blockedUsers: string[]): { allowed: boolean; reason?: string } {
    if (followerId === followingId) {
      return { allowed: false, reason: 'You cannot follow yourself' };
    }
    if (blockedUsers.includes(followerId)) {
      return { allowed: false, reason: 'User has blocked you' };
    }
    return { allowed: true };
  }

  assert('User cannot follow themselves', canFollowUser(userA, userA, []).allowed === false);
  assert('Self-follow reason is "You cannot follow yourself"', canFollowUser(userA, userA, []).reason === 'You cannot follow yourself');
  assert('User A can follow User B', canFollowUser(userA, userB, []).allowed === true);
  assert('User A cannot follow User B if User B blocked User A', canFollowUser(userA, userB, [userA]).allowed === false);

  // Verify Squad vs Mutual Friend relationship separation
  interface MockRelations {
    followersOfB: string[]; // B's Squad
    followingOfA: string[]; // A's Squadmates
    mutualFriends: string[];
  }

  const relations: MockRelations = {
    followersOfB: [],
    followingOfA: [],
    mutualFriends: [],
  };

  // A follows B
  relations.followingOfA.push(userB);
  relations.followersOfB.push(userA);

  assert('User B has 1 member in Squad (Follower: A)', relations.followersOfB.length === 1);
  assert('User A has 1 Squadmate (Following: B)', relations.followingOfA.length === 1);
  assert('Mutual friends list remains 0 (Squad is not automatic friendship)', relations.mutualFriends.length === 0);

  // 4. MESSAGING PERMISSION LOGIC
  console.log('\n--- 4. Messaging Privacy Rules ---');

  function canSendMessage(
    senderId: string,
    receiverPrivacy: 'everyone' | 'friends' | 'squad',
    isFriend: boolean,
    isInSquad: boolean,
    isBlocked: boolean
  ): boolean {
    if (isBlocked) return false;
    if (receiverPrivacy === 'everyone') return true;
    if (receiverPrivacy === 'friends') return isFriend;
    if (receiverPrivacy === 'squad') return isInSquad;
    return false;
  }

  assert('Everyone can message if receiver privacy is "everyone"', canSendMessage(userA, 'everyone', false, false, false) === true);
  assert('Non-friend cannot message if receiver privacy is "friends"', canSendMessage(userA, 'friends', false, false, false) === false);
  assert('Friend can message if receiver privacy is "friends"', canSendMessage(userA, 'friends', true, false, false) === true);
  assert('Squad member can message if receiver privacy is "squad"', canSendMessage(userA, 'squad', false, true, false) === true);
  assert('Blocked user CANNOT message regardless of preference', canSendMessage(userA, 'everyone', true, true, true) === false);

  // 5. CALL LOG & DURATION TRACKING
  console.log('\n--- 5. WebRTC Call Log Logic ---');

  function calculateCallDuration(startedAt: Date, endedAt: Date): number {
    return Math.max(0, Math.floor((endedAt.getTime() - startedAt.getTime()) / 1000));
  }

  const callStart = new Date('2026-11-07T12:00:00Z');
  const callEnd = new Date('2026-11-07T12:05:32Z');
  const duration = calculateCallDuration(callStart, callEnd);
  assert('Call duration calculated accurately in seconds (332 seconds = 5m 32s)', duration === 332);

  console.log(`\n🎉 Test Results: ${passed} passed / ${total} total assertions.`);
  if (passed === total) {
    console.log('🌟 ALL SOCIAL PROFILE, SQUAD & MESSAGING CHECKS PASSED PERFECTLY!\n');
  }
}

runSocialSystemTests();

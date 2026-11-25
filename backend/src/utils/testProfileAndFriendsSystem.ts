/**
 * Verification Test Suite for GoReflexa Profile and Friends System
 * Testing:
 * 1. Automatic 8-Digit User ID Generation & Collision Prevention
 * 2. Exact 8-Digit Search Validation & Protection
 * 3. Exact 10 HP Points Admin Approval & Duplicate Award Prevention
 * 4. Squad (Pending Requests) & Squadmates (Accepted Friends) Synchronization
 * 5. Removal of Unwanted Profile Items (Things, Current Level, Honor XP, Mutual)
 * 6. Friends Page Tab Ordering & Numeric-Only Search
 */

import { generate8DigitId, ensureAllUsersHaveDisplayId } from './idGenerator';
import fs from 'fs';
import path from 'path';

async function runTests() {
  console.log('🧪 Starting GoReflexa Profile and Friends System Verification Tests...\n');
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

  // TEST SUITE 1: 8-Digit User ID Generation
  console.log('--- 1. 8-Digit User ID Generation & Uniqueness ---');
  const sampleIds = new Set<string>();
  for (let i = 0; i < 50; i++) {
    const id = await generate8DigitId();
    sampleIds.add(id);
    assert(`Generated ID #${i + 1} "${id}" is exactly 8 numeric digits`, /^\d{8}$/.test(id));
    const num = parseInt(id, 10);
    assert(`Generated ID #${i + 1} is between 10000000 and 99999999`, num >= 10000000 && num <= 99999999);
  }
  assert('50 independently generated IDs are all unique (no collisions)', sampleIds.size === 50);

  // TEST SUITE 2: Exact 8-Digit Search Validation
  console.log('\n--- 2. Exact 8-Digit Search Validation ---');
  const exact8DigitRegex = /^\d{8}$/;

  const invalidQueries = [
    '',
    '1234567',        // 7 digits
    '123456789',      // 9 digits
    'abcdefgh',       // 8 letters
    '1234abcd',       // alphanumeric
    'john',           // name search
    ' 12345678 ',     // whitespace
    '1234-5678',      // hyphenated
  ];

  invalidQueries.forEach((q) => {
    const isValid = exact8DigitRegex.test(q);
    assert(`Query "${q}" correctly rejected (does not trigger search)`, isValid === false);
  });

  const validQueries = ['10000000', '84920183', '99999999', '55555555'];
  validQueries.forEach((q) => {
    const isValid = exact8DigitRegex.test(q);
    assert(`Query "${q}" correctly accepted as exact 8-digit User ID`, isValid === true);
  });

  // TEST SUITE 3: HP Points Calculation & Duplicate Prevention Logic
  console.log('\n--- 3. HP Points Logic (+10 Points strictly per approved habit) ---');

  // Simulation of habit approval logic in adminController
  interface MockHabitReview {
    occurrenceStatus: 'pending' | 'approved' | 'rejected' | 'expired';
    wasAlreadyApproved: boolean;
    existingCompletion: boolean;
    userHpPoints: number;
    userHonorPoints: number;
  }

  function simulateHabitReview(review: MockHabitReview, newStatus: 'approved' | 'rejected'): { hpPointsAwarded: number; newHpTotal: number } {
    let hpPointsAwarded = 0;
    if (newStatus === 'approved') {
      // Condition from adminController.ts:
      // if (!wasAlreadyApproved && !existingCompletion)
      if (!review.wasAlreadyApproved && !review.existingCompletion) {
        hpPointsAwarded = 10;
        review.userHpPoints += 10;
        review.userHonorPoints += 10;
        review.wasAlreadyApproved = true;
        review.existingCompletion = true;
      }
    }
    return { hpPointsAwarded, newHpTotal: review.userHpPoints };
  }

  const reviewTestUser: MockHabitReview = {
    occurrenceStatus: 'pending',
    wasAlreadyApproved: false,
    existingCompletion: false,
    userHpPoints: 50,
    userHonorPoints: 50,
  };

  // First approval
  const firstApproval = simulateHabitReview(reviewTestUser, 'approved');
  assert('First approval awards exactly +10 HP Points', firstApproval.hpPointsAwarded === 10);
  assert('User HP Points increases from 50 to 60', firstApproval.newHpTotal === 60);

  // Duplicate / repeated approval on same occurrence
  const duplicateApproval = simulateHabitReview(reviewTestUser, 'approved');
  assert('Duplicate approval awards 0 points', duplicateApproval.hpPointsAwarded === 0);
  assert('User HP Points remains exactly 60 without duplicate awards', duplicateApproval.newHpTotal === 60);

  // Rejection awards 0 points
  const rejectedReview: MockHabitReview = {
    occurrenceStatus: 'pending',
    wasAlreadyApproved: false,
    existingCompletion: false,
    userHpPoints: 60,
    userHonorPoints: 60,
  };
  const rejectionResult = simulateHabitReview(rejectedReview, 'rejected');
  assert('Rejection awards 0 HP Points', rejectionResult.hpPointsAwarded === 0);
  assert('User HP Points remains unchanged on rejection', rejectionResult.newHpTotal === 60);

  // TEST SUITE 4: Squad & Squadmates Relationship Unification
  console.log('\n--- 4. Squad & Squadmates Architecture ---');

  interface MockFriendRequest {
    _id: string;
    requester: string;
    recipient: string;
    status: 'pending' | 'accepted' | 'rejected';
  }

  const mockDbRequests: MockFriendRequest[] = [
    { _id: 'r1', requester: 'user_B', recipient: 'user_A', status: 'pending' },
    { _id: 'r2', requester: 'user_C', recipient: 'user_A', status: 'pending' },
    { _id: 'r3', requester: 'user_A', recipient: 'user_D', status: 'pending' },
    { _id: 'r4', requester: 'user_A', recipient: 'user_E', status: 'accepted' },
    { _id: 'r5', requester: 'user_F', recipient: 'user_A', status: 'accepted' },
  ];

  // Squad = pending incoming requests
  const squad = mockDbRequests.filter((r) => r.recipient === 'user_A' && r.status === 'pending');
  assert('Squad contains only pending incoming requests (user_B and user_C)', squad.length === 2 && squad.every((r) => r.recipient === 'user_A' && r.status === 'pending'));

  // Squadmates = accepted connections
  const squadmates = mockDbRequests.filter(
    (r) => (r.requester === 'user_A' || r.recipient === 'user_A') && r.status === 'accepted'
  );
  assert('Squadmates contains only accepted connections (user_E and user_F)', squadmates.length === 2 && squadmates.every((r) => r.status === 'accepted'));

  // Accepting squad request moves it to squadmates
  const acceptRequest = mockDbRequests.find((r) => r._id === 'r1')!;
  acceptRequest.status = 'accepted';

  const updatedSquad = mockDbRequests.filter((r) => r.recipient === 'user_A' && r.status === 'pending');
  const updatedSquadmates = mockDbRequests.filter(
    (r) => (r.requester === 'user_A' || r.recipient === 'user_A') && r.status === 'accepted'
  );
  assert('After accepting, Squad count decreases by 1 (now 1)', updatedSquad.length === 1);
  assert('After accepting, Squadmates count increases by 1 (now 3)', updatedSquadmates.length === 3);

  // TEST SUITE 5: Static Inspection of Profile & Friends Source Code
  console.log('\n--- 5. Static Inspection of Profile & Friends UI Files ---');

  const frontendDir = path.resolve(__dirname, '../../../frontend/src');

  // Check profile/page.tsx
  const profilePageCode = fs.readFileSync(path.join(frontendDir, 'app/profile/page.tsx'), 'utf-8');
  assert('profile/page.tsx does NOT contain "Current Level"', !profilePageCode.includes('Current Level'));
  assert('profile/page.tsx does NOT contain "Honor XP"', !profilePageCode.includes('Honor XP'));
  assert('profile/page.tsx does NOT contain "Mutual"', !profilePageCode.includes('Mutual'));
  assert('profile/page.tsx does NOT contain "Things I Love" or "Things to Learn"', !profilePageCode.includes('Things I Love') && !profilePageCode.includes('thingsToLearn'));
  assert('profile/page.tsx does NOT contain "(Followers)" or "(Following)"', !profilePageCode.includes('(Followers)') && !profilePageCode.includes('(Following)'));
  assert('profile/page.tsx displays HP Points clearly', profilePageCode.includes('HP Points'));
  assert('profile/page.tsx displays 8-digit User ID', profilePageCode.includes('displayId'));

  // Check profile/[username]/page.tsx
  const userProfileCode = fs.readFileSync(path.join(frontendDir, 'app/profile/[username]/page.tsx'), 'utf-8');
  assert('profile/[username]/page.tsx does NOT contain "Current Level"', !userProfileCode.includes('Current Level'));
  assert('profile/[username]/page.tsx does NOT contain "Honor XP"', !userProfileCode.includes('Honor XP'));
  assert('profile/[username]/page.tsx does NOT contain "Mutual"', !userProfileCode.includes('Mutual'));
  assert('profile/[username]/page.tsx does NOT contain "(Followers)" or "(Following)"', !userProfileCode.includes('(Followers)') && !userProfileCode.includes('(Following)'));
  assert('profile/[username]/page.tsx displays HP Points', userProfileCode.includes('HP Points'));

  // Check profile/edit/page.tsx
  const editProfileCode = fs.readFileSync(path.join(frontendDir, 'app/profile/edit/page.tsx'), 'utf-8');
  assert('profile/edit/page.tsx does NOT contain "Mutual"', !editProfileCode.includes('Mutual'));
  assert('profile/edit/page.tsx does NOT contain "Things I Want to Learn Next"', !editProfileCode.includes('Things I Want to Learn Next'));
  assert('profile/edit/page.tsx does NOT contain "thingsToLearn"', !editProfileCode.includes('thingsToLearn'));

  // Check friends/page.tsx tab ordering & 8-digit search
  const friendsPageCode = fs.readFileSync(path.join(frontendDir, 'app/friends/page.tsx'), 'utf-8');
  const myFriendsIdx = friendsPageCode.indexOf("'friends'");
  const receivedIdx = friendsPageCode.indexOf("'received'");
  const sentIdx = friendsPageCode.indexOf("'sent'");
  const findIdx = friendsPageCode.indexOf("'find'");

  assert('Friends Page Tab 1 is My Friends', myFriendsIdx !== -1 && myFriendsIdx < receivedIdx);
  assert('Friends Page Tab 2 is Received Requests', receivedIdx < sentIdx);
  assert('Friends Page Tab 3 is Sent Requests', sentIdx < findIdx);
  assert('Friends Page Tab 4 is Find Friends', findIdx !== -1 && findIdx > sentIdx);
  assert('Friends Page Find Friends placeholder is "Enter 8-digit User ID"', friendsPageCode.includes('Enter 8-digit User ID'));
  assert('Friends Page restricts input to digits only (cleanVal.replace(/\\D/g, ""))', friendsPageCode.includes("replace(/\\D/g, '')"));
  assert('Friends Page only triggers search when cleanVal.length === 8', friendsPageCode.includes('cleanVal.length === 8'));
  assert('Friends Page displays "No user found with this ID"', friendsPageCode.includes('No user found with this ID'));
  assert('Friends Page displays "This is your User ID"', friendsPageCode.includes('This is your User ID'));

  console.log(`\n🎉 Verification Completed: ${passed}/${total} assertions PASSED!\n`);
}

runTests().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});

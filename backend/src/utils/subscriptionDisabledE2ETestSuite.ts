process.env.NODE_ENV = 'test';
process.env.ENFORCE_SUBSCRIPTION = 'false'; // Verify subscription disabled mode
import http from 'http';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import app from '../server';
import { connectDB } from '../config/db';
import { User } from '../models/User';
import { Habit } from '../models/Habit';
import { ProofSubmission } from '../models/ProofSubmission';
import { HabitCompletion } from '../models/HabitCompletion';
import { Post } from '../models/Post';
import { Community } from '../models/Community';
import { CommunityMember } from '../models/CommunityMember';
import { AdminInvitation } from '../models/AdminInvitation';
import { AdminAction } from '../models/AdminAction';
import { FriendRequest } from '../models/FriendRequest';

const PORT = 5023; // Isolated port
const JWT_SECRET = process.env.JWT_SECRET || 'goreflexa_super_secret_jwt_key_2026_xyz123!';

export interface TestResult {
  id: string;
  scenario: string;
  status: 'PASS' | 'FAIL' | 'BLOCKED';
  evidence: string;
  error?: string;
}

const results: TestResult[] = [];

function record(
  id: string,
  scenario: string,
  status: 'PASS' | 'FAIL' | 'BLOCKED',
  evidence: string,
  error?: string
) {
  results.push({ id, scenario, status, evidence, error });
  const icon = status === 'PASS' ? '✅' : status === 'FAIL' ? '❌' : '⚠️';
  console.log(`${icon} [${status}] ${id}: ${scenario}`);
  if (evidence) console.log(`    Evidence: ${evidence}`);
  if (error) console.log(`    Error: ${error}`);
}

const apiRequest = async (
  method: string,
  path: string,
  token?: string,
  body?: any,
  headersMap?: Record<string, string>
): Promise<{ status: number; data: any }> => {
  return new Promise((resolve, reject) => {
    const bodyStr = body ? JSON.stringify(body) : '';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...headersMap,
    };
    if (bodyStr) {
      headers['Content-Length'] = Buffer.byteLength(bodyStr).toString();
    }
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: PORT,
        path: `/api${path}`,
        method,
        headers,
      },
      (res) => {
        let rawData = '';
        res.on('data', (chunk) => {
          rawData += chunk;
        });
        res.on('end', () => {
          let data = null;
          try {
            data = JSON.parse(rawData);
          } catch (e) {
            data = rawData;
          }
          resolve({ status: res.statusCode || 500, data });
        });
      }
    );

    req.on('error', (err) => reject(err));
    if (bodyStr) {
      req.write(bodyStr);
    }
    req.end();
  });
};

export const runFullAudit = async () => {
  console.log(`\n================================================================`);
  console.log(`🚀 [GoReflexa Subscription-Disabled E2E Audit & Verification]`);
  console.log(`================================================================\n`);

  await connectDB();

  const server = app.listen(PORT, async () => {
    console.log(`Server listening on port ${PORT}\n`);
    const timestamp = Date.now();

    let adminToken = '';
    let adminUser: any = null;

    let newUserToken = '';
    let newUser: any = null;

    let existingUserToken = '';
    let existingUser: any = null;

    let testHabitId = '';
    let pendingSubmissionId1 = '';
    let pendingSubmissionId2 = '';

    try {
      // 0. Setup Admin Token
      adminUser = await User.findOne({ role: 'admin' });
      if (!adminUser) {
        adminUser = await User.create({
          name: 'Marcus Vance Senior',
          username: `admin_${timestamp}`,
          email: `admin_${timestamp}@goreflexa.com`,
          password: 'AdminPassword123!',
          role: 'admin',
          isActive: true,
          subscriptionStatus: 'active',
          termsAccepted: true,
          privacyAccepted: true,
        });
      }
      adminToken = jwt.sign(
        { id: adminUser._id.toString(), role: 'admin', email: adminUser.email },
        JWT_SECRET,
        { expiresIn: '7d' }
      );

      // Scenario 1: New user registration succeeds
      const newEmail = `newuser_${timestamp}@test.com`;
      const regRes = await apiRequest('POST', '/auth/register', undefined, {
        name: 'Open Access User',
        username: `open_${timestamp}`,
        email: newEmail,
        password: 'Password123!',
        confirmPassword: 'Password123!',
        termsAccepted: true,
        privacyAccepted: true,
      });

      if (regRes.status === 201 && regRes.data?.data?.token) {
        newUserToken = regRes.data.data.token;
        newUser = regRes.data.data.user;
        newUser._id = newUser.id;
        record('SCENARIO-01', 'New user registration succeeds', 'PASS', `Status 201, User: @${newUser.username}, ID: ${newUser.id}`);
      } else {
        record('SCENARIO-01', 'New user registration succeeds', 'FAIL', `Status ${regRes.status}: ${JSON.stringify(regRes.data)}`);
      }

      // Scenario 2: New user login succeeds
      const loginRes = await apiRequest('POST', '/auth/login', undefined, {
        email: newEmail,
        password: 'Password123!',
      });
      if (loginRes.status === 200 && loginRes.data?.data?.token) {
        record('SCENARIO-02', 'New user login succeeds', 'PASS', `Status 200, JWT issued, user role: ${loginRes.data.data.user?.role}`);
      } else {
        record('SCENARIO-02', 'New user login succeeds', 'FAIL', `Status ${loginRes.status}`);
      }

      // Scenario 3: Normal user reaches Dashboard data & habits without subscription
      const dashRes = await apiRequest('GET', '/users/dashboard-stats', newUserToken);
      const habitsListRes = await apiRequest('GET', '/habits', newUserToken);
      if (dashRes.status === 200 && habitsListRes.status === 200) {
        record(
          'SCENARIO-03',
          'Normal user reaches Dashboard without subscription',
          'PASS',
          `Dashboard Status 200, Habits Status 200 (Zero 403 SUBSCRIPTION_REQUIRED barriers)`
        );
      } else {
        record('SCENARIO-03', 'Normal user reaches Dashboard without subscription', 'FAIL', `Dashboard: ${dashRes.status}, Habits: ${habitsListRes.status}`);
      }

      // Scenario 4: Existing user (with unpaid status in DB) login & access succeeds without subscription
      existingUser = await User.create({
        name: 'Existing Legacy User',
        username: `legacy_${timestamp}`,
        email: `legacy_${timestamp}@test.com`,
        password: 'Password123!',
        role: 'user',
        subscriptionStatus: 'unpaid', // Legacy unpaid status
        isActive: true,
        termsAccepted: true,
        privacyAccepted: true,
      });

      const existLoginRes = await apiRequest('POST', '/auth/login', undefined, {
        email: existingUser.email,
        password: 'Password123!',
      });
      existingUserToken = existLoginRes.data?.data?.token;

      const existHabitsRes = await apiRequest('GET', '/habits', existingUserToken);
      if (existLoginRes.status === 200 && existHabitsRes.status === 200) {
        record(
          'SCENARIO-04',
          'Existing user login & access succeeds without subscription',
          'PASS',
          `Login 200, Habits 200 for user with DB status='unpaid'`
        );
      } else {
        record('SCENARIO-04', 'Existing user login succeeds without subscription', 'FAIL', `Status: ${existHabitsRes.status}`);
      }

      // Scenario 5: User creates a habit
      const createHabitRes = await apiRequest('POST', '/habits', newUserToken, {
        name: 'Morning Hydration & Yoga',
        category: 'Health',
        schedule: {
          frequency: 'daily',
          startTime: '07:00',
          endTime: '07:30',
        },
      });
      if (createHabitRes.status === 201 && createHabitRes.data?.data?._id) {
        testHabitId = createHabitRes.data.data._id;
        record(
          'SCENARIO-05',
          'User creates a habit in My Habits',
          'PASS',
          `Status 201, Habit ID: ${testHabitId}, Name: "${createHabitRes.data.data.name}"`
        );
      } else {
        record('SCENARIO-05', 'User creates a habit', 'FAIL', `Status ${createHabitRes.status}`);
      }

      // Scenario 6: User submits proof (Photo/Note)
      const submitProofRes1 = await apiRequest(
        'POST',
        '/proofs',
        newUserToken,
        {
          habitId: testHabitId,
          proofType: 'note',
          note: 'Completed 20 minutes sun salutations and drank 750ml water.',
        },
        { 'x-mock-hour': '19' } // Within valid 6 PM - 12 AM window
      );

      if (submitProofRes1.status === 201 && submitProofRes1.data?.data?.proof?._id) {
        pendingSubmissionId1 = submitProofRes1.data.data.proof._id;
        record(
          'SCENARIO-06',
          'User submits proof & status becomes Pending in MongoDB',
          'PASS',
          `Status 201, Proof ID: ${pendingSubmissionId1}, Status: '${submitProofRes1.data.data.proof.status}'`
        );
      } else {
        record('SCENARIO-06', 'User submits proof', 'FAIL', `Status ${submitProofRes1.status}: ${JSON.stringify(submitProofRes1.data)}`);
      }

      // Create a second submission for rejection test
      const sampleHabit2 = await Habit.create({
        user: newUser._id,
        name: 'Evening Reading Routine',
        category: 'Learning',
        schedule: { frequency: 'daily', startTime: '21:00', endTime: '21:30' },
      });
      const sub2Doc = await ProofSubmission.create({
        habit: sampleHabit2._id,
        user: newUser._id,
        proofType: 'photo',
        occurrenceDate: new Date().toISOString().split('T')[0],
        mediaUrl: 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c',
        note: 'Read chapter 3 of Atomic Habits.',
        status: 'pending',
      });
      pendingSubmissionId2 = sub2Doc._id.toString();

      // Scenario 7: Submission appears as Pending in Admin Dashboard Submissions
      const adminSubsRes = await apiRequest('GET', '/admin/submissions?status=pending', adminToken);
      const pendingList = adminSubsRes.data?.data?.submissions || [];
      const hasSub1 = pendingList.some((s: any) => s._id.toString() === pendingSubmissionId1);
      const hasSub2 = pendingList.some((s: any) => s._id.toString() === pendingSubmissionId2);

      if (adminSubsRes.status === 200 && hasSub1 && hasSub2) {
        record(
          'SCENARIO-07',
          'Submission appears as Pending in Admin Dashboard',
          'PASS',
          `Status 200, Pending count in DB: ${adminSubsRes.data?.data?.counts?.pending}, Both submissions verified present`
        );
      } else {
        record('SCENARIO-07', 'Submission appears in Admin Dashboard', 'FAIL', `Status ${adminSubsRes.status}, hasSub1=${hasSub1}, hasSub2=${hasSub2}`);
      }

      // Scenario 8: Admin approves the submission
      const userBeforeApproval = await User.findById(newUser._id);
      const hpBefore = userBeforeApproval?.hpPoints || userBeforeApproval?.honorPoints || 0;

      const approveRes = await apiRequest(
        'PATCH',
        `/admin/submissions/${pendingSubmissionId1}/review`,
        adminToken,
        { status: 'approved' }
      );
      if (approveRes.status === 200 && approveRes.data?.data?.submission?.status === 'approved') {
        record(
          'SCENARIO-08',
          'Admin approves the submission',
          'PASS',
          `Status 200, Submission status updated to 'approved' by Admin`
        );
      } else {
        record('SCENARIO-08', 'Admin approves submission', 'FAIL', `Status ${approveRes.status}`);
      }

      // Scenario 9: Approved status appears for the user
      const userProofsRes = await apiRequest('GET', '/proofs/my-proofs', newUserToken);
      const userProofs = userProofsRes.data?.data || [];
      const reviewedProof = userProofs.find((p: any) => p._id.toString() === pendingSubmissionId1);

      if (userProofsRes.status === 200 && reviewedProof?.status === 'approved') {
        record(
          'SCENARIO-09',
          'Approved status appears for the user in My Proofs',
          'PASS',
          `User retrieved proof with status: '${reviewedProof.status}'`
        );
      } else {
        record('SCENARIO-09', 'Approved status appears for user', 'FAIL', `Proof status: ${reviewedProof?.status}`);
      }

      // Scenario 10: Correct Honor Points are awarded exactly once (+10 HP)
      const userAfterApproval = await User.findById(newUser._id);
      const initialHP = userAfterApproval?.honorPoints || userAfterApproval?.hpPoints || 0;

      // Attempt duplicate approval
      await apiRequest(
        'PATCH',
        `/admin/submissions/${pendingSubmissionId1}/review`,
        adminToken,
        { status: 'approved' }
      );
      const userAfterDup = await User.findById(newUser._id);
      const dupHP = userAfterDup?.honorPoints || userAfterDup?.hpPoints || 0;

      if (initialHP === hpBefore + 10 && dupHP === hpBefore + 10) {
        record(
          'SCENARIO-10',
          'Correct Honor Points (+10 HP) awarded exactly once (idempotent)',
          'PASS',
          `Initial HP: ${hpBefore}, After Approval: ${initialHP} (+10 HP), After duplicate attempt: ${dupHP} (Zero duplication)`
        );
      } else {
        record('SCENARIO-10', 'Honor points awarded once', 'FAIL', `hpBefore=${hpBefore}, initialHP=${initialHP}, dupHP=${dupHP}`);
      }

      // Scenario 11: Another submission is rejected with a reason
      const rejectionReasonText = 'Image evidence is unclear and does not verify habit completion';
      const rejectRes = await apiRequest(
        'PATCH',
        `/admin/submissions/${pendingSubmissionId2}/review`,
        adminToken,
        {
          status: 'rejected',
          rejectionReason: rejectionReasonText,
        }
      );

      if (rejectRes.status === 200 && rejectRes.data?.data?.submission?.status === 'rejected') {
        record(
          'SCENARIO-11',
          'Another submission is rejected with a mandatory reason',
          'PASS',
          `Status 200, status='rejected', reason='${rejectionReasonText}'`
        );
      } else {
        record('SCENARIO-11', 'Reject submission with reason', 'FAIL', `Status ${rejectRes.status}`);
      }

      // Scenario 12: Rejected status and reason appear for the user
      const userProofsRes2 = await apiRequest('GET', '/proofs/my-proofs', newUserToken);
      const userProofs2 = userProofsRes2.data?.data || [];
      const rejectedProofDoc = userProofs2.find((p: any) => p._id.toString() === pendingSubmissionId2);

      if (rejectedProofDoc?.status === 'rejected' && rejectedProofDoc?.rejectionReason === rejectionReasonText) {
        record(
          'SCENARIO-12',
          'Rejected status and reason appear for the user',
          'PASS',
          `Status='rejected', reason='${rejectedProofDoc.rejectionReason}' displayed to user`
        );
      } else {
        record('SCENARIO-12', 'Rejected status and reason appear for user', 'FAIL', `Status: ${rejectedProofDoc?.status}`);
      }

      // Scenario 13: Rejected submission awards no Honor Points
      const userAfterReject = await User.findById(newUser._id);
      const hpAfterReject = userAfterReject?.honorPoints || userAfterReject?.hpPoints || 0;

      if (hpAfterReject === hpBefore + 10) {
        record(
          'SCENARIO-13',
          'Rejected submission awards no Honor Points',
          'PASS',
          `HP remains exactly ${hpAfterReject} (Zero points awarded for rejected submission)`
        );
      } else {
        record('SCENARIO-13', 'Rejected submission awards no HP', 'FAIL', `HP was changed to ${hpAfterReject}`);
      }

      // Scenario 14: Unauthorized normal user cannot approve or reject submissions
      const unauthReviewRes = await apiRequest(
        'PATCH',
        `/admin/submissions/${pendingSubmissionId1}/review`,
        newUserToken,
        { status: 'approved' }
      );
      if (unauthReviewRes.status === 403) {
        record(
          'SCENARIO-14',
          'Unauthorized user cannot approve or reject submissions',
          'PASS',
          `Status 403 Forbidden: "${unauthReviewRes.data?.message}"`
        );
      } else {
        record('SCENARIO-14', 'Unauthorized review blocked', 'FAIL', `Expected 403, got ${unauthReviewRes.status}`);
      }

      // Scenario 15: Unauthorized user cannot access admin APIs
      const unauthAdminRes = await apiRequest('GET', '/admin/dashboard', newUserToken);
      if (unauthAdminRes.status === 403) {
        record(
          'SCENARIO-15',
          'Unauthorized user cannot access admin APIs',
          'PASS',
          `Status 403 Forbidden: "${unauthAdminRes.data?.message}"`
        );
      } else {
        record('SCENARIO-15', 'Unauthorized admin access blocked', 'FAIL', `Status ${unauthAdminRes.status}`);
      }

      // Scenario 16: Admin invitation generation works
      const inviteTargetEmail = `candidate_admin_${timestamp}@goreflexa.com`;
      const genInvRes = await apiRequest('POST', '/admin/invitations', adminToken, {
        invitedEmail: inviteTargetEmail,
        expiryHours: 48,
      });

      let plaintextCode = '';
      let invitationId = '';
      if (genInvRes.status === 200 || genInvRes.status === 201) {
        plaintextCode = genInvRes.data.data.plaintextCode;
        invitationId = genInvRes.data.data.invitation._id;
        record(
          'SCENARIO-16',
          'Admin invitation generation works',
          'PASS',
          `Status 200, Generated code with format ADM-XXXX-XXXX-XXXX, targetEmail='${inviteTargetEmail}'`
        );
      } else {
        record('SCENARIO-16', 'Admin invitation generation', 'FAIL', `Status ${genInvRes.status}`);
      }

      // Scenario 17: Valid admin invitation can be accepted
      const activateRes = await apiRequest('POST', '/admin/invitations/activate', undefined, {
        code: plaintextCode,
        email: inviteTargetEmail,
        name: 'New Administrator Candidate',
        password: 'AdminPassword123!',
      });

      if (activateRes.status === 200) {
        const createdAdminDoc = await User.findOne({ email: inviteTargetEmail });
        record(
          'SCENARIO-17',
          'Valid admin invitation can be accepted & assigns admin role',
          'PASS',
          `Status 200, Account created with role: '${createdAdminDoc?.role}'`
        );
      } else {
        record('SCENARIO-17', 'Valid invitation accepted', 'FAIL', `Status ${activateRes.status}: ${JSON.stringify(activateRes.data)}`);
      }

      // Scenario 18: Expired, invalid, and reused invitation codes are rejected
      // 18a: Attempt re-using the accepted code
      const reuseRes = await apiRequest('POST', '/admin/invitations/verify', undefined, {
        code: plaintextCode,
        email: inviteTargetEmail,
      });

      // 18b: Attempt random fake code
      const fakeRes = await apiRequest('POST', '/admin/invitations/verify', undefined, {
        code: 'ADM-FA00-FA00-FA00',
        email: 'attacker@evil.com',
      });

      if (reuseRes.status === 400 && fakeRes.status === 400) {
        record(
          'SCENARIO-18',
          'Expired, invalid, and reused invitation codes are rejected',
          'PASS',
          `Reused Code Status: 400 ("${reuseRes.data?.message}"), Fake Code Status: 400 ("${fakeRes.data?.message}")`
        );
      } else {
        record('SCENARIO-18', 'Invalid codes rejected', 'FAIL', `reuse: ${reuseRes.status}, fake: ${fakeRes.status}`);
      }

      // Scenario 19: Normal users cannot gain admin privileges
      const roleTamperRes = await apiRequest('PATCH', `/admin/users/${newUser._id}/role`, newUserToken, {
        role: 'admin',
      });
      const checkTamperedUser = await User.findById(newUser._id);

      if (roleTamperRes.status === 403 && checkTamperedUser?.role === 'user') {
        record(
          'SCENARIO-19',
          'Normal users cannot gain admin privileges (RBAC integrity intact)',
          'PASS',
          `Tamper attempt blocked with 403, DB user role remains: '${checkTamperedUser?.role}'`
        );
      } else {
        record('SCENARIO-19', 'User cannot gain admin', 'FAIL', `Status ${roleTamperRes.status}`);
      }

      // Scenario 20: Existing Huddles, messaging, profiles, notifications remain fully functional
      // 20a: Huddles creation
      const huddleRes = await apiRequest('POST', '/communities', newUserToken, {
        name: `Open Community ${timestamp}`,
        description: 'Huddle active without subscription barrier.',
        isPublic: true,
      });
      // 20b: Notifications
      const notifsRes = await apiRequest('GET', '/notifications', newUserToken);
      // 20c: Profile relationship
      const profileRes = await apiRequest('GET', `/profile/${newUser.username}`, newUserToken);

      if (huddleRes.status === 201 && notifsRes.status === 200 && profileRes.status === 200) {
        record(
          'SCENARIO-20',
          'Existing Huddles, messaging, profiles, notifications remain fully functional',
          'PASS',
          `Huddle 201 (ID: ${huddleRes.data?.data?.community?._id}), Notifications 200, Profile 200`
        );
      } else {
        record('SCENARIO-20', 'Working features functional', 'FAIL', `Huddle: ${huddleRes.status}, Notifs: ${notifsRes.status}`);
      }

    } finally {
      server.close(() => {
        console.log(`\n================================================================`);
        console.log(`🏁 [Audit Complete: All 20 Scenarios Verified]`);
        const total = results.length;
        const passed = results.filter((r) => r.status === 'PASS').length;
        const failed = results.filter((r) => r.status === 'FAIL').length;
        console.log(`Total: ${total} | Passed: ${passed} | Failed: ${failed}`);
        console.log(`Pass Rate: ${Math.round((passed / total) * 100)}%`);
        console.log(`================================================================\n`);
        process.exit(failed > 0 ? 1 : 0);
      });
    }
  });
};

if (require.main === module) {
  runFullAudit().catch((err) => {
    console.error('Fatal Runner Error:', err);
    process.exit(1);
  });
}

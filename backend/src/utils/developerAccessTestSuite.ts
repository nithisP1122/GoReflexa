process.env.NODE_ENV = 'test';
process.env.DEVELOPMENT_TEST_MODE = 'true';
import http from 'http';
import jwt from 'jsonwebtoken';
import app from '../server';
import { connectDB } from '../config/db';
import { User } from '../models/User';
import { AdminAction } from '../models/AdminAction';

const PORT = 5007;
const JWT_SECRET = process.env.JWT_SECRET || 'goreflexa_super_secret_jwt_key_2026_xyz123!';

function createTestToken(user: any): string {
  return jwt.sign({ id: user._id.toString(), role: user.role }, JWT_SECRET, {
    expiresIn: '2h',
  });
}

const runDeveloperAccessTests = async () => {
  await connectDB();
  const server = app.listen(PORT, async () => {
    console.log(`\n================================================================`);
    console.log(`🚀 [Developer Testing Mode & Bypass Test Suite] Active on port ${PORT}`);
    console.log(`================================================================\n`);

    try {
      const timestamp = Date.now();
      let passed = 0;
      let total = 0;

      const assertTest = (name: string, condition: boolean, detail: string = '') => {
        total++;
        if (condition) {
          passed++;
          console.log(`  ✅ [PASS] ${name}`);
        } else {
          console.error(`  ❌ [FAIL] ${name} -> ${detail}`);
        }
      };

      const apiRequest = async (
        method: string,
        path: string,
        token?: string,
        body?: any
      ): Promise<{ status: number; data: any }> => {
        return new Promise((resolve, reject) => {
          const bodyStr = body ? JSON.stringify(body) : '';
          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
          };
          if (token) headers['Authorization'] = `Bearer ${token}`;
          if (bodyStr) headers['Content-Length'] = Buffer.byteLength(bodyStr).toString();

          const req = http.request(
            {
              hostname: 'localhost',
              port: PORT,
              path,
              method,
              headers,
            },
            (res) => {
              let resData = '';
              res.on('data', (chunk) => (resData += chunk));
              res.on('end', () => {
                try {
                  const parsed = resData ? JSON.parse(resData) : {};
                  resolve({ status: res.statusCode || 500, data: parsed });
                } catch (e) {
                  resolve({ status: res.statusCode || 500, data: resData });
                }
              });
            }
          );
          req.on('error', reject);
          if (bodyStr) req.write(bodyStr);
          req.end();
        });
      };

      // -------------------------------------------------------------
      // SCENARIO 1: Developer logs in without payment and accesses application
      // -------------------------------------------------------------
      console.log('📌 [Scenario 1] Developer Account Testing Mode Bypass...');
      const devUser = await User.create({
        name: 'GoReflexa Lead Developer',
        username: `dev${timestamp}`,
        email: `dev-${timestamp}@goreflexa.com`,
        password: 'Password@123',
        role: 'developer',
        isActive: true,
        subscriptionStatus: 'unpaid', // Unpaid in DB
        subscriptionStartDate: null,
        subscriptionEndDate: null,
      });
      const devToken = createTestToken(devUser);

      const devHabitsRes = await apiRequest('GET', '/api/habits', devToken);
      assertTest(
        'Scenario 1.1: Developer accesses /api/habits without payment (200 OK)',
        devHabitsRes.status === 200,
        `Status: ${devHabitsRes.status}`
      );

      const devFeedRes = await apiRequest('GET', '/api/social/feed', devToken);
      assertTest(
        'Scenario 1.2: Developer accesses /api/social/feed without payment (200 OK)',
        devFeedRes.status === 200,
        `Status: ${devFeedRes.status}`
      );

      const devStatusRes = await apiRequest('GET', '/api/payment/status', devToken);
      assertTest(
        'Scenario 1.3: Developer /api/payment/status reports active & bypassed with zero charges',
        devStatusRes.status === 200 &&
          devStatusRes.data.data?.status === 'active' &&
          devStatusRes.data.data?.isBypassed === true &&
          devStatusRes.data.data?.isDeveloper === true &&
          devStatusRes.data.data?.amountPaid === 0 &&
          devStatusRes.data.data?.daysRemaining === 99999,
        `Received: ${JSON.stringify(devStatusRes.data)}`
      );

      const devCreateOrderRes = await apiRequest('POST', '/api/payment/create-order', devToken, {});
      assertTest(
        'Scenario 1.4: Developer cannot be forced or asked to pay (order creation blocked)',
        devCreateOrderRes.status === 400 &&
          devCreateOrderRes.data.message?.includes('Developer and Administrator accounts have permanent full access'),
        `Status: ${devCreateOrderRes.status}, data: ${JSON.stringify(devCreateOrderRes.data)}`
      );

      // 1.5: Developer identified by verified email kumaranjani2003@gmail.com
      const emailDevUser = await User.create({
        name: 'Ranjani Verified Account',
        username: `ranjani_test_${timestamp}`,
        email: `kumaranjani2003test${timestamp}@gmail.com`,
        password: 'Password@123',
        role: 'user', // Starts as normal 'user' in DB
        isActive: true,
        subscriptionStatus: 'unpaid',
      });
      // Add email to DEVELOPER_EMAILS temporarily for testing
      process.env.DEVELOPER_EMAILS = `kumaranjani2003@gmail.com,kumaranjani2003test${timestamp}@gmail.com`;
      const emailDevToken = createTestToken(emailDevUser);
      const emailDevAccessRes = await apiRequest('GET', '/api/habits', emailDevToken);
      assertTest(
        'Scenario 1.5: Developer identified by verified email accesses /api/habits without payment (200 OK)',
        emailDevAccessRes.status === 200,
        `Status: ${emailDevAccessRes.status}`
      );

      // 1.6: Developer identified by verified user ID
      const idDevUser = await User.create({
        name: 'ID Verified Developer',
        username: `id_dev_${timestamp}`,
        email: `iddev-${timestamp}@test.com`,
        password: 'Password@123',
        role: 'user',
        isActive: true,
        subscriptionStatus: 'unpaid',
      });
      process.env.DEVELOPER_USER_IDS = `6afd7bdbe51dc01aa59112d2,${idDevUser._id.toString()}`;
      const idDevToken = createTestToken(idDevUser);
      const idDevAccessRes = await apiRequest('GET', '/api/habits', idDevToken);
      assertTest(
        'Scenario 1.6: Developer identified by verified user ID accesses /api/habits without payment (200 OK)',
        idDevAccessRes.status === 200,
        `Status: ${idDevAccessRes.status}`
      );

      // -------------------------------------------------------------
      // SCENARIO 2: Super Admin logs in without payment and accesses application
      // -------------------------------------------------------------
      console.log('\n📌 [Scenario 2] Super Admin Account Permanent Bypass Testing...');
      const superAdminUser = await User.create({
        name: 'GoReflexa Super Administrator',
        username: `sadmin${timestamp}`,
        email: `superadmin-${timestamp}@goreflexa.com`,
        password: 'Password@123',
        role: 'super_admin',
        isActive: true,
        subscriptionStatus: 'unpaid',
      });
      const superAdminToken = createTestToken(superAdminUser);

      const sAdminHabitsRes = await apiRequest('GET', '/api/habits', superAdminToken);
      assertTest(
        'Scenario 2.1: Super Admin accesses /api/habits without payment (200 OK)',
        sAdminHabitsRes.status === 200,
        `Status: ${sAdminHabitsRes.status}`
      );

      const sAdminDashboardRes = await apiRequest('GET', '/api/admin/dashboard', superAdminToken);
      assertTest(
        'Scenario 2.2: Super Admin accesses admin /api/admin/dashboard (200 OK)',
        sAdminDashboardRes.status === 200,
        `Status: ${sAdminDashboardRes.status}`
      );

      const sAdminStatusRes = await apiRequest('GET', '/api/payment/status', superAdminToken);
      assertTest(
        'Scenario 2.3: Super Admin subscription status reports active & bypassed',
        sAdminStatusRes.status === 200 &&
          sAdminStatusRes.data.data?.status === 'active' &&
          sAdminStatusRes.data.data?.isSuperAdmin === true &&
          sAdminStatusRes.data.data?.isBypassed === true,
        `Received: ${JSON.stringify(sAdminStatusRes.data)}`
      );

      // -------------------------------------------------------------
      // SCENARIO 3: Normal user without payment is blocked (403 SUBSCRIPTION_REQUIRED)
      // -------------------------------------------------------------
      console.log('\n📌 [Scenario 3] Normal User Without Payment Testing...');
      const normalUnpaidUser = await User.create({
        name: 'Normal Unpaid User',
        username: `normunpaid${timestamp}`,
        email: `normunpaid-${timestamp}@test.com`,
        password: 'Password@123',
        role: 'user',
        isActive: true,
        subscriptionStatus: 'unpaid',
      });
      const normalUnpaidToken = createTestToken(normalUnpaidUser);

      const unpaidHabitsRes = await apiRequest('GET', '/api/habits', normalUnpaidToken);
      assertTest(
        'Scenario 3.1: Normal unpaid user blocked from /api/habits with 403 SUBSCRIPTION_REQUIRED',
        unpaidHabitsRes.status === 403 && unpaidHabitsRes.data.code === 'SUBSCRIPTION_REQUIRED',
        `Status: ${unpaidHabitsRes.status}, data: ${JSON.stringify(unpaidHabitsRes.data)}`
      );

      // -------------------------------------------------------------
      // SCENARIO 4: Normal user with active subscription gets full access
      // -------------------------------------------------------------
      console.log('\n📌 [Scenario 4] Normal User With Active Subscription Testing...');
      const normalPaidUser = await User.create({
        name: 'Normal Paid User',
        username: `normpaid${timestamp}`,
        email: `normpaid-${timestamp}@test.com`,
        password: 'Password@123',
        role: 'user',
        isActive: true,
        subscriptionStatus: 'active',
        subscriptionStartDate: new Date(),
        subscriptionEndDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
        introductoryOfferUsed: true,
      });
      const normalPaidToken = createTestToken(normalPaidUser);

      const paidHabitsRes = await apiRequest('GET', '/api/habits', normalPaidToken);
      assertTest(
        'Scenario 4.1: Normal paid subscriber accesses /api/habits (200 OK)',
        paidHabitsRes.status === 200,
        `Status: ${paidHabitsRes.status}`
      );

      // -------------------------------------------------------------
      // SCENARIO 5: Expired normal user is asked to renew (403 SUBSCRIPTION_EXPIRED)
      // -------------------------------------------------------------
      console.log('\n📌 [Scenario 5] Expired Normal User Testing...');
      const normalExpiredUser = await User.create({
        name: 'Normal Expired User',
        username: `normexpired${timestamp}`,
        email: `normexpired-${timestamp}@test.com`,
        password: 'Password@123',
        role: 'user',
        isActive: true,
        subscriptionStatus: 'active',
        subscriptionEndDate: new Date(Date.now() - 24 * 60 * 60 * 1000), // Yesterday
      });
      const normalExpiredToken = createTestToken(normalExpiredUser);

      const expiredHabitsRes = await apiRequest('GET', '/api/habits', normalExpiredToken);
      assertTest(
        'Scenario 5.1: Expired user blocked with 403 SUBSCRIPTION_EXPIRED & asked to renew for ₹199',
        expiredHabitsRes.status === 403 &&
          expiredHabitsRes.data.code === 'SUBSCRIPTION_EXPIRED' &&
          expiredHabitsRes.data.subscription?.renewalPrice === 199,
        `Status: ${expiredHabitsRes.status}, data: ${JSON.stringify(expiredHabitsRes.data)}`
      );

      // -------------------------------------------------------------
      // SCENARIO 6: Normal user cannot change their role to Developer
      // -------------------------------------------------------------
      console.log('\n📌 [Scenario 6] Role Tampering Prevention Testing...');
      const tamperRes = await apiRequest('PUT', '/api/profile', normalUnpaidToken, {
        name: 'Hacker User',
        role: 'developer',
      });
      const checkUser = await User.findById(normalUnpaidUser._id);
      assertTest(
        'Scenario 6.1: Normal user cannot elevate role via /api/profile (role remains "user")',
        checkUser?.role === 'user',
        `User in DB has role: ${checkUser?.role}`
      );

      const unauthAssignRes = await apiRequest(
        'PATCH',
        `/api/admin/users/${normalUnpaidUser._id}/role`,
        normalUnpaidToken,
        { role: 'developer' }
      );
      assertTest(
        'Scenario 6.2: Normal user cannot call /api/admin/users/:id/role (blocked with 403)',
        unauthAssignRes.status === 403,
        `Status: ${unauthAssignRes.status}`
      );

      // -------------------------------------------------------------
      // SCENARIO 7: Direct API Access & Authorized Role Assignment
      // -------------------------------------------------------------
      console.log('\n📌 [Scenario 7] Authorized Admin Role Assignment & Immediate Bypass Verification...');
      const assignRes = await apiRequest(
        'PATCH',
        `/api/admin/users/${normalUnpaidUser._id}/role`,
        superAdminToken,
        { role: 'developer' }
      );
      assertTest(
        'Scenario 7.1: Super Admin assigns "developer" role to user via protected admin endpoint',
        assignRes.status === 200 && assignRes.data.data?.user?.role === 'developer',
        `Status: ${assignRes.status}, data: ${JSON.stringify(assignRes.data)}`
      );

      const promotedToken = createTestToken({ _id: normalUnpaidUser._id, role: 'developer' });
      const promotedAccessRes = await apiRequest('GET', '/api/habits', promotedToken);
      assertTest(
        'Scenario 7.2: Newly promoted developer immediately accesses /api/habits without payment (200 OK)',
        promotedAccessRes.status === 200,
        `Status: ${promotedAccessRes.status}`
      );

      await apiRequest(
        'PATCH',
        `/api/admin/users/${normalUnpaidUser._id}/role`,
        superAdminToken,
        { role: 'user' }
      );
      const demotedToken = createTestToken({ _id: normalUnpaidUser._id, role: 'user' });
      const demotedAccessRes = await apiRequest('GET', '/api/habits', demotedToken);
      assertTest(
        'Scenario 7.3: Demoting back to "user" immediately re-enforces 403 SUBSCRIPTION_REQUIRED',
        demotedAccessRes.status === 403 && demotedAccessRes.data.code === 'SUBSCRIPTION_REQUIRED',
        `Status: ${demotedAccessRes.status}`
      );

      // -------------------------------------------------------------
      // SCENARIO 8: DEVELOPMENT_TEST_MODE Environment Control Toggle
      // -------------------------------------------------------------
      console.log('\n📌 [Scenario 8] Environment-controlled DEVELOPMENT_TEST_MODE Toggle Testing...');
      // 8.1 Turn off DEVELOPMENT_TEST_MODE
      process.env.DEVELOPMENT_TEST_MODE = 'false';
      const offDevRes = await apiRequest('GET', '/api/habits', devToken);
      assertTest(
        'Scenario 8.1: Setting DEVELOPMENT_TEST_MODE=false disables developer testing bypass (403 required)',
        offDevRes.status === 403 && offDevRes.data.code === 'SUBSCRIPTION_REQUIRED',
        `Status: ${offDevRes.status}`
      );

      // 8.2 Turn DEVELOPMENT_TEST_MODE back on
      process.env.DEVELOPMENT_TEST_MODE = 'true';
      const onDevRes = await apiRequest('GET', '/api/habits', devToken);
      assertTest(
        'Scenario 8.2: Setting DEVELOPMENT_TEST_MODE=true re-enables developer testing bypass (200 OK)',
        onDevRes.status === 200,
        `Status: ${onDevRes.status}`
      );

      // Cleanup test accounts
      console.log('\n🧹 Cleaning up test users and audit logs...');
      await User.deleteMany({
        _id: {
          $in: [
            devUser._id,
            emailDevUser._id,
            idDevUser._id,
            superAdminUser._id,
            normalUnpaidUser._id,
            normalPaidUser._id,
            normalExpiredUser._id,
          ],
        },
      });
      await AdminAction.deleteMany({ target: normalUnpaidUser._id.toString() });

      console.log(`\n================================================================`);
      console.log(`🏁 [Developer Testing Mode Results]: ${passed}/${total} Passed`);
      console.log(`================================================================\n`);

      server.close(() => {
        process.exit(passed === total ? 0 : 1);
      });
    } catch (err) {
      console.error('❌ Error during developer access test run:', err);
      server.close(() => {
        process.exit(1);
      });
    }
  });
};

runDeveloperAccessTests();

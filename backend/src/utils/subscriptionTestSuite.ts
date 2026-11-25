process.env.NODE_ENV = 'test';
import http from 'http';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import app from '../server';
import { connectDB } from '../config/db';
import { User } from '../models/User';
import { Payment } from '../models/Payment';

const PORT = 5006;
const JWT_SECRET = process.env.JWT_SECRET || 'goreflexa_super_secret_jwt_key_2026_xyz123!';
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'GoReflexa_Secret_2026_xyz';

function createTestToken(user: any): string {
  return jwt.sign({ id: user._id.toString(), role: user.role || 'user' }, JWT_SECRET, {
    expiresIn: '2h',
  });
}

function generateSignature(orderId: string, paymentId: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

const runSubscriptionTests = async () => {
  await connectDB();
  const server = app.listen(PORT, async () => {
    console.log(`\n================================================================`);
    console.log(`🚀 [Subscription Test Suite] Server active on port ${PORT}`);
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

      // Helper for HTTP requests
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

      console.log('📌 [Step 1] Creating fresh registered user (unpaid status)...');
      const testEmail = `sub-user-${timestamp}@test.com`;
      const testUser = await User.create({
        name: 'Subscription Test User',
        username: `subuser${timestamp}`,
        email: testEmail,
        password: 'Password@123',
        role: 'user',
        isActive: true,
        subscriptionStatus: 'unpaid',
        introductoryOfferUsed: false,
        nextBillingAmount: 199,
        autoRenewalConsent: false,
        renewalMethod: 'manual',
      });
      const token = createTestToken(testUser);

      // TEST 1: Unpaid user blocked from protected routes (Habits)
      console.log('\n🔒 [Test 1] Access control for unpaid user on /api/habits...');
      const habitRes = await apiRequest('GET', '/api/habits', token);
      assertTest(
        'Unpaid user blocked from /api/habits with 403 SUBSCRIPTION_REQUIRED',
        habitRes.status === 403 && habitRes.data.code === 'SUBSCRIPTION_REQUIRED',
        `Received status ${habitRes.status}, data: ${JSON.stringify(habitRes.data)}`
      );

      // TEST 2: Unpaid user blocked from protected routes (Social Feed)
      console.log('\n🔒 [Test 2] Access control for unpaid user on /api/social/feed...');
      const feedRes = await apiRequest('GET', '/api/social/feed', token);
      assertTest(
        'Unpaid user blocked from /api/social/feed with 403 SUBSCRIPTION_REQUIRED',
        feedRes.status === 403 && feedRes.data.code === 'SUBSCRIPTION_REQUIRED',
        `Received status ${feedRes.status}`
      );

      // TEST 3: Payment status endpoint is accessible without active subscription
      console.log('\n💳 [Test 3] Fetching /api/payment/status for new user...');
      const statusRes = await apiRequest('GET', '/api/payment/status', token);
      const statusData = statusRes.data.data;
      assertTest(
        'Subscription status accessible and reports unpaid with ₹99 introductory eligibility',
        statusRes.status === 200 &&
          statusData?.status === 'unpaid' &&
          statusData?.introductoryOfferUsed === false &&
          statusData?.pricing?.introductory?.price === 99 &&
          statusData?.pricing?.introductory?.durationMonths === 2 &&
          statusData?.pricing?.regular?.price === 199,
        `Received: ${JSON.stringify(statusRes.data)}`
      );

      // TEST 4: Create order for ₹99 introductory offer
      console.log('\n📦 [Test 4] Creating payment order for first-time subscriber...');
      const orderRes = await apiRequest('POST', '/api/payment/create-order', token, {});
      const orderData = orderRes.data.data;
      assertTest(
        'Order created for ₹99 (9900 paise) introductory offer',
        orderRes.status === 200 &&
          orderData?.amount === 9900 &&
          orderData?.isIntroductory === true &&
          orderData?.billingPeriod === '2 Months (Introductory Offer)',
        `Received: ${JSON.stringify(orderRes.data)}`
      );

      const orderId = orderData?.orderId;

      // TEST 5: Record payment failure endpoint works
      console.log('\n⚠️ [Test 5] Recording payment failure/cancellation...');
      const failRes = await apiRequest('POST', '/api/payment/fail', token, {
        orderId,
        reason: 'User closed payment window',
      });
      assertTest(
        'Payment failure recorded properly',
        failRes.status === 200 && failRes.data.success === true,
        `Received: ${JSON.stringify(failRes.data)}`
      );

      // TEST 6: Payment verification with HMAC SHA256 signature
      console.log('\n🛡️ [Test 6] Verifying introductory payment with HMAC signature...');
      const paymentId = `pay_mock_${timestamp}`;
      const signature = generateSignature(orderId, paymentId, RAZORPAY_KEY_SECRET);

      const verifyRes = await apiRequest('POST', '/api/payment/verify', token, {
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: signature,
        autoRenewalConsent: true,
      });

      const verifyData = verifyRes.data.data;
      assertTest(
        'Introductory payment verified and account activated',
        verifyRes.status === 200 &&
          verifyRes.data.success === true &&
          verifyData?.subscription?.status === 'active' &&
          verifyData?.subscription?.amountPaid === 99 &&
          verifyData?.subscription?.isIntroductory === true &&
          verifyData?.subscription?.nextBillingAmount === 199,
        `Received: ${JSON.stringify(verifyRes.data)}`
      );

      // TEST 7: User can now access protected routes (Habits)
      console.log('\n🔓 [Test 7] Access control for activated user on /api/habits...');
      const habitsActiveRes = await apiRequest('GET', '/api/habits', token);
      assertTest(
        'Activated user can access /api/habits (200 OK)',
        habitsActiveRes.status === 200,
        `Received status ${habitsActiveRes.status}`
      );

      // TEST 8: Check subscription status post-activation
      console.log('\n📊 [Test 8] Checking subscription status details...');
      const statusActiveRes = await apiRequest('GET', '/api/payment/status', token);
      const activeData = statusActiveRes.data.data;
      assertTest(
        'Subscription status shows active, 60 days validity, introductory period active',
        statusActiveRes.status === 200 &&
          activeData?.status === 'active' &&
          activeData?.isIntroductoryActive === true &&
          activeData?.amountPaid === 99 &&
          activeData?.daysRemaining >= 58 &&
          activeData?.daysRemaining <= 61 &&
          activeData?.nextBillingAmount === 199,
        `Received: ${JSON.stringify(statusActiveRes.data)}`
      );

      // TEST 9: Payment history shows the ₹99 payment
      console.log('\n📜 [Test 9] Checking payment history...');
      const historyRes = await apiRequest('GET', '/api/payment/history', token);
      const paymentsList = historyRes.data.data?.payments;
      assertTest(
        'Payment history contains ₹99 introductory invoice',
        historyRes.status === 200 &&
          Array.isArray(paymentsList) &&
          paymentsList.length >= 1 &&
          paymentsList.some((p: any) => p.amount === 99 && p.status === 'paid' && p.isIntroductory === true),
        `Received: ${JSON.stringify(historyRes.data)}`
      );

      // TEST 10: Update renewal consent toggle
      console.log('\n⚙️ [Test 10] Updating renewal method to manual...');
      const consentRes = await apiRequest('PUT', '/api/payment/renewal-consent', token, {
        autoRenewalConsent: false,
        renewalMethod: 'manual',
      });
      const consentData = consentRes.data.data;
      assertTest(
        'Renewal consent updated to manual without auto-renewal',
        consentRes.status === 200 &&
          consentData?.autoRenewalConsent === false &&
          consentData?.renewalMethod === 'manual',
        `Received: ${JSON.stringify(consentRes.data)}`
      );

      // TEST 11: Simulate subscription expiry and verify access rejection
      console.log('\n⏳ [Test 11] Simulating subscription expiration in database...');
      await User.findByIdAndUpdate(testUser._id, {
        subscriptionEndDate: new Date(Date.now() - 24 * 60 * 60 * 1000), // yesterday
      });

      const habitExpiredRes = await apiRequest('GET', '/api/habits', token);
      assertTest(
        'Expired subscription returns 403 SUBSCRIPTION_EXPIRED on protected route',
        habitExpiredRes.status === 403 &&
          habitExpiredRes.data.code === 'SUBSCRIPTION_EXPIRED' &&
          habitExpiredRes.data.subscription?.renewalPrice === 199,
        `Received: ${JSON.stringify(habitExpiredRes.data)}`
      );

      // TEST 12: Renewal order charges regular price ₹199 (19900 paise) for 30 days
      console.log('\n🔄 [Test 12] Creating renewal order after introductory period...');
      const renewalOrderRes = await apiRequest('POST', '/api/payment/create-order', token, {});
      const renewalOrderData = renewalOrderRes.data.data;
      assertTest(
        'Renewal order correctly charges regular ₹199 (19900 paise) for 1 month',
        renewalOrderRes.status === 200 &&
          renewalOrderData?.amount === 19900 &&
          renewalOrderData?.isIntroductory === false &&
          renewalOrderData?.billingPeriod === '1 Month (Regular Subscription)',
        `Received: ${JSON.stringify(renewalOrderRes.data)}`
      );

      // TEST 13: Verify renewal payment restores active subscription for 30 days
      console.log('\n🛡️ [Test 13] Verifying renewal payment...');
      const renewalOrderId = renewalOrderData?.orderId;
      const renewalPaymentId = `pay_renew_${timestamp}`;
      const renewalSig = generateSignature(renewalOrderId, renewalPaymentId, RAZORPAY_KEY_SECRET);

      const verifyRenewRes = await apiRequest('POST', '/api/payment/verify', token, {
        razorpay_order_id: renewalOrderId,
        razorpay_payment_id: renewalPaymentId,
        razorpay_signature: renewalSig,
      });

      const verifyRenewData = verifyRenewRes.data.data;
      assertTest(
        'Renewal payment verified and subscription restored to active for 30 days',
        verifyRenewRes.status === 200 &&
          verifyRenewRes.data.success === true &&
          verifyRenewData?.subscription?.status === 'active' &&
          verifyRenewData?.subscription?.amountPaid === 199,
        `Received: ${JSON.stringify(verifyRenewRes.data)}`
      );

      // TEST 14: Protected route access works again after renewal
      console.log('\n🔓 [Test 14] Access control for renewed user on /api/habits...');
      const habitPostRenewRes = await apiRequest('GET', '/api/habits', token);
      assertTest(
        'Renewed user can access protected route /api/habits again (200 OK)',
        habitPostRenewRes.status === 200,
        `Received status ${habitPostRenewRes.status}`
      );

      // Clean up test data
      console.log('\n🧹 Cleaning up test artifacts...');
      await User.findByIdAndDelete(testUser._id);
      await Payment.deleteMany({ userId: testUser._id });

      console.log(`\n================================================================`);
      console.log(`🏁 [Subscription Test Suite Results]: ${passed}/${total} Passed`);
      console.log(`================================================================\n`);

      server.close(() => {
        process.exit(passed === total ? 0 : 1);
      });
    } catch (err) {
      console.error('❌ Error during subscription test run:', err);
      server.close(() => {
        process.exit(1);
      });
    }
  });
};

runSubscriptionTests();

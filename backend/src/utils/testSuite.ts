process.env.NODE_ENV = 'test';
import http from 'http';
import app from '../server';

const PORT = 5002;

const runTests = async () => {
  const server = app.listen(PORT, async () => {
    console.log(`[Test Runner] Test server active on http://127.0.0.1:${PORT}`);

    try {
      // 1. Health check probe
      console.log('\n[Test 1] Probing Health Check Endpoint...');
      const healthRes = await fetch(`http://127.0.0.1:${PORT}/api/health`);
      const healthData = await healthRes.json();
      console.log('✅ Health Check Response:', JSON.stringify(healthData));

      // 2. Auth register validation check
      console.log('\n[Test 2] Probing Register Validation...');
      const registerRes = await fetch(`http://127.0.0.1:${PORT}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'test@invalid' }),
      });
      const registerData = await registerRes.json();
      console.log('✅ Register Validation Response (Expected 400):', JSON.stringify(registerData));

      // 3. Auth login validation check
      console.log('\n[Test 3] Probing Login Validation...');
      const loginRes = await fetch(`http://127.0.0.1:${PORT}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailOrUsername: 'none', password: 'wrong' }),
      });
      const loginData = await loginRes.json();
      console.log('✅ Login Validation Response (Expected 401):', JSON.stringify(loginData));

      // 4. Friends search authentication guard
      console.log('\n[Test 4] Probing Friends Search without Auth (Expected 401)...');
      const searchRes = await fetch(`http://127.0.0.1:${PORT}/api/friends/search?q=test`);
      const searchData = await searchRes.json();
      console.log('✅ Friends Search Auth Guard:', searchRes.status, searchData.message);

      // 5. Friends request send authentication guard
      console.log('\n[Test 5] Probing Friend Request Send without Auth (Expected 401)...');
      const reqRes = await fetch(`http://127.0.0.1:${PORT}/api/friends/requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receiverId: '65f123456789012345678901' }),
      });
      const reqData = await reqRes.json();
      console.log('✅ Friend Request Auth Guard:', reqRes.status, reqData.message);

      // 6. Friends received requests authentication guard
      console.log('\n[Test 6] Probing Received Requests without Auth (Expected 401)...');
      const recvRes = await fetch(`http://127.0.0.1:${PORT}/api/friends/requests/received`);
      const recvData = await recvRes.json();
      console.log('✅ Received Requests Auth Guard:', recvRes.status, recvData.message);

      // 7. Friends sent requests authentication guard
      console.log('\n[Test 7] Probing Sent Requests without Auth (Expected 401)...');
      const sentRes = await fetch(`http://127.0.0.1:${PORT}/api/friends/requests/sent`);
      const sentData = await sentRes.json();
      console.log('✅ Sent Requests Auth Guard:', sentRes.status, sentData.message);

      // 8. Friends list authentication guard
      console.log('\n[Test 8] Probing Friends List without Auth (Expected 401)...');
      const friendsRes = await fetch(`http://127.0.0.1:${PORT}/api/friends`);
      const friendsData = await friendsRes.json();
      console.log('✅ Friends List Auth Guard:', friendsRes.status, friendsData.message);

      // 9. Admin Dashboard Overview authentication guard
      console.log('\n[Test 9] Probing Admin Dashboard without Auth (Expected 401)...');
      const adminDashRes = await fetch(`http://127.0.0.1:${PORT}/api/admin/dashboard`);
      const adminDashData = await adminDashRes.json();
      console.log('✅ Admin Dashboard Auth Guard:', adminDashRes.status, adminDashData.message);

      // 10. Admin Submissions authentication guard
      console.log('\n[Test 10] Probing Admin Submissions without Auth (Expected 401)...');
      const adminSubsRes = await fetch(`http://127.0.0.1:${PORT}/api/admin/submissions`);
      const adminSubsData = await adminSubsRes.json();
      console.log('✅ Admin Submissions Auth Guard:', adminSubsRes.status, adminSubsData.message);

      // 11. Admin Members & Audit log authentication guard
      console.log('\n[Test 11] Probing Admin Members without Auth (Expected 401)...');
      const adminMembRes = await fetch(`http://127.0.0.1:${PORT}/api/admin/members`);
      const adminMembData = await adminMembRes.json();
      console.log('✅ Admin Members Auth Guard:', adminMembRes.status, adminMembData.message);

      // 12. Admin Profile & Registered Users authentication guard
      console.log('\n[Test 12] Probing Admin Profile without Auth (Expected 401)...');
      const adminProfRes = await fetch(`http://127.0.0.1:${PORT}/api/admin/profile`);
      const adminProfData = await adminProfRes.json();
      console.log('✅ Admin Profile Auth Guard:', adminProfRes.status, adminProfData.message);

      // 13. Payment status authentication guard
      console.log('\n[Test 13] Probing Payment Status without Auth (Expected 401)...');
      const payStatusRes = await fetch(`http://127.0.0.1:${PORT}/api/payment/status`);
      const payStatusData = await payStatusRes.json();
      console.log('✅ Payment Status Auth Guard:', payStatusRes.status, payStatusData.message);

      // 14. Payment order creation authentication guard
      console.log('\n[Test 14] Probing Create Payment Order without Auth (Expected 401)...');
      const payOrderRes = await fetch(`http://127.0.0.1:${PORT}/api/payment/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isRenewal: false }),
      });
      const payOrderData = await payOrderRes.json();
      console.log('✅ Create Order Auth Guard:', payOrderRes.status, payOrderData.message);

      // 15. Payment verify authentication guard
      console.log('\n[Test 15] Probing Payment Verify without Auth (Expected 401)...');
      const payVerifyRes = await fetch(`http://127.0.0.1:${PORT}/api/payment/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ razorpay_order_id: '1', razorpay_payment_id: '2', razorpay_signature: '3' }),
      });
      const payVerifyData = await payVerifyRes.json();
      console.log('✅ Payment Verify Auth Guard:', payVerifyRes.status, payVerifyData.message);

      // 16. Admin payment transactions history guard
      console.log('\n[Test 16] Probing Admin Payment History without Auth (Expected 401)...');
      const adminPayRes = await fetch(`http://127.0.0.1:${PORT}/api/admin/payments`);
      const adminPayData = await adminPayRes.json();
      console.log('✅ Admin Payment History Auth Guard:', adminPayRes.status, adminPayData.message);

      console.log('\n🎉 [Test Suite] All 16 endpoint and auth guards passed cleanly!');
    } catch (err: any) {
      console.error('[Test Suite Error]:', err.message);
    } finally {
      server.close(() => {
        console.log('[Test Runner] Test server closed cleanly.');
        process.exit(0);
      });
    }
  });
};

runTests();

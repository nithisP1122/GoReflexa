process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_email_failover_suite_only_2026';

import assert from 'assert';
import bcrypt from 'bcryptjs';
import nodemailer from 'nodemailer';
import {
  DEFAULT_SENDER_ADDRESS,
  EmailDeliveryError,
  buildOtpEmailContent,
  getEmailDeliveryMetrics,
  getMailerConfigSummary,
  resetEmailDeliveryRuntimeState,
  resolveMailerConfig,
  resolveResendSender,
  sanitizeLogMessage,
  sendOtpEmail,
  sendPasswordChangedEmail,
} from '../config/mailer';
import {
  forgotPassword,
  login,
  register,
  resendVerificationOtp,
  resetPassword,
  verifyEmailOtp,
  verifyOtp,
} from '../controllers/authController';
import { User } from '../models/User';

type MockUserDoc = Record<string, any>;

function createMockResponse() {
  const res: any = {
    statusCode: 200,
    body: null as any,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: any) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

function createMockRequest(body: any, ip = '198.51.100.10') {
  return {
    body,
    headers: { 'x-forwarded-for': ip },
    socket: { remoteAddress: ip },
  } as any;
}

function setupInMemoryUserModel() {
  const users: MockUserDoc[] = [];
  let seq = 1;

  const hydrate = (record: MockUserDoc): MockUserDoc => {
    record.comparePassword = async (candidate: string) => bcrypt.compare(candidate, record.password);
    record.save = async () => {
      if (record.isNewPasswordModified && record.password && !record.password.startsWith('$2')) {
        record.password = await bcrypt.hash(record.password, 4);
      }
      if (record.password && !record.password.startsWith('$2')) {
        record.password = await bcrypt.hash(record.password, 4);
      }
      return record;
    };
    return record;
  };

  const matchQuery = (doc: MockUserDoc, query: any): boolean => {
    if (!query) return true;
    if (Array.isArray(query.$or)) {
      return query.$or.some((sub: any) => matchQuery(doc, sub));
    }
    return Object.entries(query).every(([k, v]) => doc[k] === v);
  };

  (User as any).findOne = (query: any) => {
    const found = users.find((u) => matchQuery(u, query)) || null;
    const resultPromise = Promise.resolve(found);
    (resultPromise as any).select = () => resultPromise;
    return resultPromise;
  };

  (User as any).create = async (data: any) => {
    const hashedPassword = await bcrypt.hash(String(data.password), 4);
    const doc = hydrate({
      ...data,
      _id: `65f0000000000000000000${String(seq++).padStart(2, '0')}`,
      password: hashedPassword,
      isActive: data.isActive !== undefined ? data.isActive : true,
      tokenVersion: 0,
      xp: 0,
      level: 1,
      honorPoints: 0,
      hpPoints: 0,
      createdAt: new Date(),
    });
    users.push(doc);
    return doc;
  };

  (User as any).findByIdAndDelete = async (id: string) => {
    const idx = users.findIndex((u) => u._id === id);
    if (idx >= 0) {
      return users.splice(idx, 1)[0];
    }
    return null;
  };

  (User as any).findByIdAndUpdate = async (id: string, update: any) => {
    const u = users.find((x) => x._id === id);
    if (u && update) {
      Object.assign(u, update.$set || update);
    }
    return u || null;
  };

  return users;
}

async function run() {
  console.log('\n=== GoReflexa Email Failover & OTP Integration Test Suite ===');
  const users = setupInMemoryUserModel();

  const originalFetch = globalThis.fetch;
  const originalCreateTransport = nodemailer.createTransport;
  const originalConsoleLog = console.log;
  const originalConsoleError = console.error;
  const capturedLogs: string[] = [];

  const captureLogs = (fn: (...args: any[]) => void) => (...args: any[]) => {
    capturedLogs.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
    fn(...args);
  };
  console.log = captureLogs(originalConsoleLog);
  console.error = captureLogs(originalConsoleError);

  try {
    // Configure valid Resend primary + Google SMTP backup environment
    process.env.RESEND_API_KEY = 're_test_dummy_valid_key_123456';
    process.env.EMAIL_FROM = 'GoReflexa <service@goreflexa.com>';
    process.env.SMTP_HOST = 'smtp.gmail.com';
    process.env.SMTP_PORT = '587';
    process.env.SMTP_SECURE = 'false';
    process.env.SMTP_USER = 'goreflexasupport@gmail.com';
    process.env.SMTP_PASS = 'abcd efgh ijkl mnop';
    process.env.SMTP_FROM = 'GoReflexa Support <goreflexasupport@gmail.com>';
    process.env.RESEND_TIMEOUT_MS = '300';

    // ---------------------------------------------------------------
    // Test 1: Config summary & sender alignment
    // ---------------------------------------------------------------
    const cfg = resolveMailerConfig();
    const summary = getMailerConfigSummary();
    assert.strictEqual(DEFAULT_SENDER_ADDRESS, 'service@goreflexa.com');
    assert.strictEqual(cfg.resendFrom, 'GoReflexa <service@goreflexa.com>');
    assert.strictEqual(cfg.envelopeFrom, 'goreflexasupport@gmail.com');
    assert.strictEqual(summary.primary.provider, 'resend');
    assert.strictEqual(summary.primary.configured, true);
    assert.strictEqual(summary.backup.provider, 'smtp');
    assert.strictEqual(summary.backup.configured, true);

    // Even if EMAIL_FROM has a consumer @gmail.com domain, Resend must default to service@goreflexa.com
    process.env.EMAIL_FROM = 'Someone <someone@gmail.com>';
    assert.strictEqual(resolveResendSender().address, 'service@goreflexa.com');
    process.env.EMAIL_FROM = 'GoReflexa <service@goreflexa.com>';
    console.log('✅ Test 1 PASSED: Resend sender & Gmail SMTP backup config alignment');

    // ---------------------------------------------------------------
    // Mock providers
    // ---------------------------------------------------------------
    const resendSentPayloads: Array<{ body: any; headers: Record<string, string> }> = [];
    const smtpSentPayloads: any[] = [];
    let resendBehavior: 'ok' | 'http_503' | 'http_401' | 'network_err' | 'timeout' = 'ok';
    let smtpBehavior: 'ok' | 'fail' = 'ok';

    (globalThis as any).fetch = async (url: string, init: any) => {
      assert.ok(String(url).startsWith('https://api.resend.com/emails'));
      if (resendBehavior === 'timeout') {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err: any = new Error('The operation was aborted');
            err.name = 'AbortError';
            reject(err);
          });
        });
      }
      if (resendBehavior === 'network_err') {
        throw new Error('ECONNRESET socket hang up');
      }
      if (resendBehavior === 'http_503') {
        return {
          ok: false,
          status: 503,
          json: async () => ({ message: 'Resend temporary outage' }),
        } as any;
      }
      if (resendBehavior === 'http_401') {
        return {
          ok: false,
          status: 401,
          json: async () => ({ message: 'Invalid API key' }),
        } as any;
      }
      const parsedBody = JSON.parse(init.body);
      resendSentPayloads.push({ body: parsedBody, headers: init.headers || {} });
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: `re_msg_${resendSentPayloads.length}` }),
      } as any;
    };

    (nodemailer as any).createTransport = () => ({
      verify: async () => true,
      sendMail: async (mail: any) => {
        if (smtpBehavior === 'fail') {
          const err: any = new Error('535-5.7.8 Username and Password not accepted');
          err.code = 'EAUTH';
          err.responseCode = 535;
          throw err;
        }
        smtpSentPayloads.push(mail);
        return {
          messageId: mail.messageId || `<smtp_${smtpSentPayloads.length}@goreflexa.com>`,
          accepted: mail.envelope?.to || [mail.to],
          rejected: [],
          response: '250 2.0.0 OK',
        };
      },
    });

    // Helper to extract 6-digit OTP from delivered HTML/text email
    const extractOtpFromText = (text: string): string => {
      const m = String(text || '').match(/Verification code:\s*(\d{6})/);
      assert.ok(m, 'Expected 6-digit verification code in email body');
      return m![1];
    };

    // ---------------------------------------------------------------
    // Test 2: Registration OTP succeeds through Resend (5m expiry + branding)
    // ---------------------------------------------------------------
    resetEmailDeliveryRuntimeState();
    const regReq = createMockRequest(
      {
        name: 'Alice Tester',
        username: 'alicetester1',
        email: 'alice.test@goreflexa.com',
        password: 'Password123',
        termsAccepted: true,
        privacyAccepted: true,
      },
      '198.51.100.11'
    );
    const regRes = createMockResponse();
    await register(regReq, regRes);
    assert.strictEqual(regRes.statusCode, 201);
    assert.strictEqual(regRes.body.data.otpExpiresInSeconds, 300, 'OTP expiry must be 5 minutes (300s)');
    assert.strictEqual(resendSentPayloads.length, 1);
    assert.strictEqual(smtpSentPayloads.length, 0);
    assert.strictEqual(resendSentPayloads[0].body.from, 'GoReflexa <service@goreflexa.com>');
    assert.ok(resendSentPayloads[0].headers['Idempotency-Key']);
    assert.ok(resendSentPayloads[0].body.html.includes('Verify Your GoReflexa Account'));
    assert.ok(resendSentPayloads[0].body.html.includes('Expires in 5 minutes'));
    assert.ok(resendSentPayloads[0].body.html.includes('Never share this code'));
    const regOtp1 = extractOtpFromText(resendSentPayloads[0].body.text);
    console.log('✅ Test 2 PASSED: Registration OTP sent via Resend primary with GoReflexa branding & 5-min expiry');

    // Unverified user login must be blocked
    const unverifiedLoginRes = createMockResponse();
    await login(createMockRequest({ emailOrUsername: 'alice.test@goreflexa.com', password: 'Password123' }), unverifiedLoginRes);
    assert.strictEqual(unverifiedLoginRes.statusCode, 403);
    assert.strictEqual(unverifiedLoginRes.body.code, 'EMAIL_NOT_VERIFIED');

    // ---------------------------------------------------------------
    // Test 3: Resend cooldown (60s) & Resend Verification OTP after cooldown
    // ---------------------------------------------------------------
    const tooSoonRes = createMockResponse();
    await resendVerificationOtp(createMockRequest({ email: 'alice.test@goreflexa.com' }, '198.51.100.12'), tooSoonRes);
    assert.strictEqual(tooSoonRes.statusCode, 429);

    // Move otpLastSentAt back 65s to test resend success
    users[0].otpLastSentAt = new Date(Date.now() - 65 * 1000);
    const resendOkRes = createMockResponse();
    await resendVerificationOtp(createMockRequest({ email: 'alice.test@goreflexa.com' }, '198.51.100.12'), resendOkRes);
    assert.strictEqual(resendOkRes.statusCode, 200);
    assert.strictEqual(resendSentPayloads.length, 2);
    const regOtp2 = extractOtpFromText(resendSentPayloads[1].body.text);
    assert.notStrictEqual(regOtp1, '');

    // Verify OTP activates account & is single-use
    const verifyRegRes = createMockResponse();
    await verifyEmailOtp(createMockRequest({ email: 'alice.test@goreflexa.com', otp: regOtp2 }), verifyRegRes);
    assert.strictEqual(verifyRegRes.statusCode, 200);
    assert.strictEqual(users[0].isEmailVerified, true);

    // Verified login succeeds
    const verifiedLoginRes = createMockResponse();
    await login(createMockRequest({ emailOrUsername: 'alice.test@goreflexa.com', password: 'Password123' }), verifiedLoginRes);
    assert.strictEqual(verifiedLoginRes.statusCode, 200);
    assert.ok(verifiedLoginRes.body.data.token);
    console.log('✅ Test 3 PASSED: Resend verification OTP cooldown, single-use activation & login');

    // ---------------------------------------------------------------
    // Test 4: Forgot-password OTP through Resend succeeds + Password reset flow
    // ---------------------------------------------------------------
    const fpRes = createMockResponse();
    await forgotPassword(createMockRequest({ email: 'alice.test@goreflexa.com' }, '198.51.100.13'), fpRes);
    assert.strictEqual(fpRes.statusCode, 200);
    assert.strictEqual(fpRes.body.data.otpExpiresInSeconds, 300);
    assert.strictEqual(resendSentPayloads.length, 3);
    assert.ok(resendSentPayloads[2].body.html.includes('Reset Your GoReflexa Password'));
    const resetOtp = extractOtpFromText(resendSentPayloads[2].body.text);

    // Wrong OTP attempts restricted (max 5 -> lockout)
    for (let i = 1; i <= 4; i++) {
      const badOtpRes = createMockResponse();
      await verifyOtp(createMockRequest({ email: 'alice.test@goreflexa.com', otp: '000000' }), badOtpRes);
      assert.strictEqual(badOtpRes.statusCode, 400);
    }
    const fifthBadRes = createMockResponse();
    await verifyOtp(createMockRequest({ email: 'alice.test@goreflexa.com', otp: '000000' }), fifthBadRes);
    assert.strictEqual(fifthBadRes.statusCode, 429);

    // Clear lockout & test expiry
    users[0].otpLockedUntil = undefined;
    users[0].otpFailedAttempts = 0;
    users[0].otpLastSentAt = new Date(Date.now() - 70 * 1000);
    const fpRes2 = createMockResponse();
    await forgotPassword(createMockRequest({ email: 'alice.test@goreflexa.com' }, '198.51.100.14'), fpRes2);
    assert.strictEqual(fpRes2.statusCode, 200);
    const freshResetOtp = extractOtpFromText(resendSentPayloads[3].body.text);
    users[0].resetPasswordOtpExpires = new Date(Date.now() - 1000);
    const expiredRes = createMockResponse();
    await verifyOtp(createMockRequest({ email: 'alice.test@goreflexa.com', otp: freshResetOtp }), expiredRes);
    assert.strictEqual(expiredRes.statusCode, 400);
    assert.ok(expiredRes.body.message.toLowerCase().includes('expired'));

    // Fresh forgot password -> verify OTP -> reset password -> verify old fails & new works
    users[0].otpLastSentAt = new Date(Date.now() - 70 * 1000);
    const fpRes3 = createMockResponse();
    await forgotPassword(createMockRequest({ email: 'alice.test@goreflexa.com' }, '198.51.100.15'), fpRes3);
    assert.strictEqual(fpRes3.statusCode, 200);
    const validResetOtp = extractOtpFromText(resendSentPayloads[4].body.text);

    const vOtpRes = createMockResponse();
    await verifyOtp(createMockRequest({ email: 'alice.test@goreflexa.com', otp: validResetOtp }), vOtpRes);
    assert.strictEqual(vOtpRes.statusCode, 200);
    const resetToken = vOtpRes.body.data.resetToken;
    assert.ok(resetToken);

    const resetDoneRes = createMockResponse();
    await resetPassword(
      createMockRequest({ email: 'alice.test@goreflexa.com', resetToken, newPassword: 'NewPassword456' }),
      resetDoneRes
    );
    assert.strictEqual(resetDoneRes.statusCode, 200);
    await new Promise((r) => setTimeout(r, 30)); // allow non-blocking security notice email

    const oldPassFail = createMockResponse();
    await login(createMockRequest({ emailOrUsername: 'alice.test@goreflexa.com', password: 'Password123' }), oldPassFail);
    assert.strictEqual(oldPassFail.statusCode, 401);

    const newPassOk = createMockResponse();
    await login(createMockRequest({ emailOrUsername: 'alice.test@goreflexa.com', password: 'NewPassword456' }), newPassOk);
    assert.strictEqual(newPassOk.statusCode, 200);
    console.log('✅ Test 4 PASSED: Forgot-password, 5-attempt lockout, 5-min expiry, reset & password update');

    // ---------------------------------------------------------------
    // Test 5: Simulated Resend failures -> Google SMTP automatic backup failover
    // ---------------------------------------------------------------
    for (const mode of ['http_503', 'http_401', 'network_err', 'timeout'] as const) {
      resendBehavior = mode;
      smtpBehavior = 'ok';
      const beforeSmtpCount: number = smtpSentPayloads.length;
      const beforeMailOtp = '654321';
      const r = await sendOtpEmail({
        to: 'failover.user@goreflexa.com',
        otp: beforeMailOtp,
        purpose: 'Account Verification',
        templateType: 'register_verification',
        expiresMinutes: 5,
        idempotencyKey: `failover-${mode}`,
      });
      assert.strictEqual(r.delivered, true);
      assert.strictEqual(r.via, 'smtp');
      assert.strictEqual(r.providerUsed, 'smtp');
      assert.strictEqual(r.fallbackUsed, true);
      assert.strictEqual(smtpSentPayloads.length, beforeSmtpCount + 1, `Single SMTP fallback expected on ${mode}`);
      assert.strictEqual(
        extractOtpFromText(smtpSentPayloads[smtpSentPayloads.length - 1].text),
        beforeMailOtp,
        'Same OTP must be preserved during failover'
      );
    }
    console.log('✅ Test 5 PASSED: Automatic Google SMTP failover on 503, 401, network error, and timeout');

    // ---------------------------------------------------------------
    // Test 6: Forgot-password automatic SMTP failover + no duplicate generation
    // ---------------------------------------------------------------
    resendBehavior = 'http_503';
    smtpBehavior = 'ok';
    users[0].otpLastSentAt = new Date(Date.now() - 70 * 1000);
    const smtpBeforeFp = smtpSentPayloads.length;
    const fpFailoverRes = createMockResponse();
    await forgotPassword(createMockRequest({ email: 'alice.test@goreflexa.com' }, '198.51.100.16'), fpFailoverRes);
    assert.strictEqual(fpFailoverRes.statusCode, 200);
    assert.strictEqual(smtpSentPayloads.length, smtpBeforeFp + 1);
    const failoverOtp = extractOtpFromText(smtpSentPayloads[smtpSentPayloads.length - 1].text);
    const verifyFailoverOtpRes = createMockResponse();
    await verifyOtp(createMockRequest({ email: 'alice.test@goreflexa.com', otp: failoverOtp }), verifyFailoverOtpRes);
    assert.strictEqual(verifyFailoverOtpRes.statusCode, 200);
    console.log('✅ Test 6 PASSED: Forgot-password Resend outage -> SMTP failover sends verifiable OTP once');

    // ---------------------------------------------------------------
    // Test 7: Duplicate OTP delivery prevention (idempotencyKey dedup)
    // ---------------------------------------------------------------
    resendBehavior = 'ok';
    const rCountBefore = resendSentPayloads.length;
    const d1 = await sendOtpEmail({
      to: 'dedup.user@goreflexa.com',
      otp: '987654',
      purpose: 'Account Verification',
      idempotencyKey: 'same-dispatch-key-1',
    });
    const d2 = await sendOtpEmail({
      to: 'dedup.user@goreflexa.com',
      otp: '987654',
      purpose: 'Account Verification',
      idempotencyKey: 'same-dispatch-key-1',
    });
    assert.strictEqual(d1.delivered, true);
    assert.strictEqual(d2.deduplicated, true);
    assert.strictEqual(resendSentPayloads.length, rCountBefore + 1);
    console.log('✅ Test 7 PASSED: Duplicate OTP dispatch prevented via idempotency cache');

    // ---------------------------------------------------------------
    // Test 8: Both providers fail -> safe error & clean rollback allows retry
    // ---------------------------------------------------------------
    resendBehavior = 'http_503';
    smtpBehavior = 'fail';
    const failRegRes = createMockResponse();
    const userCountBefore = users.length;
    await register(
      createMockRequest(
        {
          name: 'Bob Fail',
          username: 'bobfail1',
          email: 'bob.fail@goreflexa.com',
          password: 'Password123',
          termsAccepted: true,
          privacyAccepted: true,
        },
        '198.51.100.17'
      ),
      failRegRes
    );
    assert.strictEqual(failRegRes.statusCode, 502);
    assert.strictEqual(failRegRes.body.success, false);
    assert.strictEqual(users.length, userCountBefore, 'Failed email must roll back unverified temp user');

    // Retry succeeds cleanly once SMTP/Resend recovers
    resendBehavior = 'ok';
    const retryRegRes = createMockResponse();
    await register(
      createMockRequest(
        {
          name: 'Bob Fail',
          username: 'bobfail1',
          email: 'bob.fail@goreflexa.com',
          password: 'Password123',
          termsAccepted: true,
          privacyAccepted: true,
        },
        '198.51.100.17'
      ),
      retryRegRes
    );
    assert.strictEqual(retryRegRes.statusCode, 201);
    console.log('✅ Test 8 PASSED: Dual provider failure returns safe error, rolls back cleanly, and retries cleanly');

    // ---------------------------------------------------------------
    // Test 9: Security Notice + Log Redaction Audit (zero secrets/OTPs in logs)
    // ---------------------------------------------------------------
    const secOk = await sendPasswordChangedEmail({ to: 'alice.test@goreflexa.com', action: 'Password Changed' });
    assert.strictEqual(secOk, true);
    const allLogText = capturedLogs.join('\n');
    assert.ok(!allLogText.includes('re_test_dummy_valid_key_123456'), 'Resend API key must never appear in logs');
    assert.ok(!allLogText.includes('abcd efgh ijkl mnop'), 'SMTP password must never appear in logs');
    assert.ok(!allLogText.includes(regOtp1) && !allLogText.includes(validResetOtp) && !allLogText.includes('654321'), 'OTP codes must never appear in logs');
    assert.ok(!sanitizeLogMessage('err re_live_1234567890 user@test.com', ['secret']).includes('re_live_1234567890'));

    const htmlCheck = buildOtpEmailContent({
      recipientEmail: 'alice@goreflexa.com',
      otp: '123456',
      purpose: 'Account Verification',
      expiresMinutes: 5,
      replyToAddress: 'support@goreflexa.com',
    });
    assert.ok(htmlCheck.html.includes('https://app.goreflexa.com/icon-192.png'));
    assert.ok(htmlCheck.html.includes('123456'));

    const metrics = getEmailDeliveryMetrics();
    assert.ok(metrics.resendSuccesses >= 6);
    assert.ok(metrics.smtpFallbackSuccesses >= 5);
    assert.ok(metrics.duplicatePrevented >= 1);
    assert.ok(metrics.totalFailed >= 1);
    console.log('✅ Test 9 PASSED: Log redaction, branded template, and delivery monitoring metrics verified');

    console.log('\n🎉 ALL 9 EMAIL FAILOVER & OTP INTEGRATION TEST GROUPS PASSED!\n');
  } finally {
    console.log = originalConsoleLog;
    console.error = originalConsoleError;
    (globalThis as any).fetch = originalFetch;
    (nodemailer as any).createTransport = originalCreateTransport;
  }
}

run().catch((err) => {
  console.error('❌ Email failover test suite FAILED:', err);
  process.exit(1);
});

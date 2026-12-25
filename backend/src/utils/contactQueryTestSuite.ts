process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-contact-queries-123456';

import assert from 'assert';
import mongoose from 'mongoose';
import app from '../server';
import { ContactQuery } from '../models/ContactQuery';
import { AdminAction } from '../models/AdminAction';
import { requireAdmin } from '../middleware/adminMiddleware';
import {
  validateContactPayload,
  resetContactRateLimitForTests,
  getContactQueries,
  updateContactQuery,
  replyToContactQuery,
  deleteContactQuery,
} from '../controllers/contactController';

async function runContactQueryTests() {
  console.log('=== GoReflexa Contact Queries Automated Test Suite ===');

  // 1. Payload validation & sanitization tests
  {
    const badEmail = validateContactPayload({
      name: 'Test User',
      email: 'not-an-email',
      subject: 'General Inquiry',
      message: 'This is a valid message body.',
    });
    assert.strictEqual(badEmail.valid, false, 'Invalid email must be rejected');

    const badPhone = validateContactPayload({
      name: 'Test User',
      email: 'user@gmail.com',
      phone: 'abc-invalid<script>',
      subject: 'General Inquiry',
      message: 'This is a valid message body.',
    });
    assert.strictEqual(badPhone.valid, false, 'Invalid phone characters must be rejected');

    const validOptionalPhone = validateContactPayload({
      name: '  Test\u0000 User  ',
      email: '  User@Gmail.com ',
      phone: '+91 98765 43210',
      subject: 'Account Activation & Billing',
      message: 'Line 1\nLine 2\u0000 message content.',
    });
    assert.strictEqual(validOptionalPhone.valid, true, 'Valid payload with phone must pass');
    assert.strictEqual(validOptionalPhone.data?.email, 'user@gmail.com');
    assert.strictEqual(validOptionalPhone.data?.name, 'Test User');
    assert.strictEqual(validOptionalPhone.data?.phone, '+91 98765 43210');
    console.log('✅ Test 1 PASS: Payload validation & sanitization');
  }

  // 2. Non-admin (403) middleware enforcement
  {
    let statusCode = 0;
    let body: any = null;
    const fakeRes: any = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: any) {
        body = payload;
        return this;
      },
    };

    let nextCalled = false;
    requireAdmin({ user: { _id: '1', role: 'user' } } as any, fakeRes, () => {
      nextCalled = true;
    });
    assert.strictEqual(nextCalled, false, 'Regular user must NOT pass requireAdmin');
    assert.strictEqual(statusCode, 403, 'Regular user must receive 403');
    assert.strictEqual(body?.success, false);

    let adminNextCalled = false;
    requireAdmin({ user: { _id: '2', role: 'admin' } } as any, fakeRes, () => {
      adminNextCalled = true;
    });
    assert.strictEqual(adminNextCalled, true, 'Admin user must pass requireAdmin');
    console.log('✅ Test 2 PASS: Admin role enforcement (403 for non-admin, allow admin)');
  }

  // 3. Unauthenticated HTTP 401 checks on all admin endpoints
  const PORT = 5097;
  const server = app.listen(PORT);
  try {
    const base = `http://127.0.0.1:${PORT}`;
    const endpoints: Array<{ method: string; path: string; body?: any }> = [
      { method: 'GET', path: '/api/admin/contact-queries' },
      { method: 'GET', path: '/api/admin/contact-queries/65f123456789012345678901' },
      {
        method: 'PATCH',
        path: '/api/admin/contact-queries/65f123456789012345678901',
        body: { status: 'resolved' },
      },
      {
        method: 'POST',
        path: '/api/admin/contact-queries/65f123456789012345678901/reply',
        body: { subject: 'Re: Hi', message: 'Hello back' },
      },
      { method: 'DELETE', path: '/api/admin/contact-queries/65f123456789012345678901' },
    ];

    for (const ep of endpoints) {
      const res = await fetch(`${base}${ep.path}`, {
        method: ep.method,
        headers: { 'Content-Type': 'application/json' },
        ...(ep.body ? { body: JSON.stringify(ep.body) } : {}),
      });
      assert.strictEqual(res.status, 401, `${ep.method} ${ep.path} must return 401 without token`);
    }
    console.log('✅ Test 3 PASS: Unauthenticated HTTP 401 guards verified on all admin routes');

    // 4. End-to-end mocked DB + Resend primary email submission, deduplication, rate limiting, and admin CRUD
    resetContactRateLimitForTests();
    const store: any[] = [];
    const auditLogs: any[] = [];
    const sentEmails: any[] = [];

    const origCreate = ContactQuery.create;
    const origFindByIdAndUpdate = ContactQuery.findByIdAndUpdate;
    const origFind = ContactQuery.find;
    const origCountDocuments = ContactQuery.countDocuments;
    const origAggregate = ContactQuery.aggregate;
    const origFindById = ContactQuery.findById;
    const origFindByIdAndDelete = ContactQuery.findByIdAndDelete;
    const origAdminActionCreate = AdminAction.create;
    const origFetch = global.fetch;
    const origResendKey = process.env.RESEND_API_KEY;
    const origEmailFrom = process.env.EMAIL_FROM;

    process.env.RESEND_API_KEY = 're_test_mock_key_for_suite';
    process.env.EMAIL_FROM = 'GoReflexa <service@goreflexa.com>';

    try {
      (ContactQuery as any).create = async (doc: any) => {
        const now = new Date();
        const saved = {
          _id: new mongoose.Types.ObjectId(),
          status: 'new',
          adminNotes: '',
          source: 'Website Contact Form',
          notificationSent: false,
          notificationSentAt: null,
          notificationProvider: null,
          notificationMessageId: null,
          createdAt: now,
          updatedAt: now,
          ...doc,
        };
        store.push(saved);
        return saved;
      };

      (ContactQuery as any).findByIdAndUpdate = (id: string, update: any) => {
        const found = store.find((item) => item._id.toString() === id.toString()) || null;
        if (found) {
          Object.assign(found, update, { updatedAt: new Date() });
        }
        return {
          ...(found || {}),
          lean: async () => (found ? { ...found } : null),
          then: (resolve: any) => resolve(found),
        };
      };

      (ContactQuery as any).findById = (id: string) => {
        const found = store.find((item) => item._id.toString() === id.toString()) || null;
        return {
          ...found,
          lean: async () => (found ? { ...found } : null),
          then: (resolve: any) => resolve(found),
        };
      };

      (ContactQuery as any).findByIdAndDelete = async (id: string) => {
        const idx = store.findIndex((item) => item._id.toString() === id.toString());
        if (idx === -1) return null;
        const [removed] = store.splice(idx, 1);
        return removed;
      };

      (ContactQuery as any).find = (filter: any) => {
        let matched = [...store];
        if (filter?.status) {
          matched = matched.filter((q) => q.status === filter.status);
        }
        if (filter?.$or && Array.isArray(filter.$or)) {
          const regex = filter.$or[0]?.name;
          if (regex instanceof RegExp) {
            matched = matched.filter(
              (q) => regex.test(q.name) || regex.test(q.email) || regex.test(q.subject)
            );
          }
        }
        return {
          sort(sortSpec: any) {
            const dir = sortSpec?.createdAt === 1 ? 1 : -1;
            matched.sort(
              (a, b) => (a.createdAt.getTime() - b.createdAt.getTime()) * dir
            );
            return this;
          },
          skip(n: number) {
            matched = matched.slice(n);
            return this;
          },
          limit(n: number) {
            matched = matched.slice(0, n);
            return this;
          },
          lean: async () => matched.map((m) => ({ ...m })),
        };
      };

      (ContactQuery as any).countDocuments = async (filter: any) => {
        let matched = [...store];
        if (filter?.status) {
          matched = matched.filter((q) => q.status === filter.status);
        }
        return matched.length;
      };

      (ContactQuery as any).aggregate = async () => {
        const counts = new Map<string, number>();
        for (const q of store) {
          counts.set(q.status, (counts.get(q.status) || 0) + 1);
        }
        return Array.from(counts.entries()).map(([_id, count]) => ({ _id, count }));
      };

      (AdminAction as any).create = async (doc: any) => {
        auditLogs.push(doc);
        return doc;
      };

      (global as any).fetch = async (url: string, init?: any) => {
        if (String(url) === 'https://api.resend.com/emails') {
          const parsedBody = JSON.parse(init?.body || '{}');
          sentEmails.push({
            headers: init?.headers,
            body: parsedBody,
          });
          return {
            ok: true,
            status: 200,
            json: async () => ({ id: `re_msg_${sentEmails.length}` }),
          };
        }
        return origFetch(url as any, init);
      };

      // Honeypot check (should not store or send email)
      const honeypotRes = await fetch(`${base}/api/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.10' },
        body: JSON.stringify({
          name: 'Bot',
          email: 'bot@spam.example',
          subject: 'Spam',
          message: 'Ignore bots completely.',
          companyWebsite: 'http://spam.example',
        }),
      });
      assert.strictEqual(honeypotRes.status, 200);
      assert.strictEqual(store.length, 0, 'Honeypot trap must not store DB query');
      assert.strictEqual(sentEmails.length, 0, 'Honeypot trap must not send email');

      // Real contact query submission
      const submitRes = await fetch(`${base}/api/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.11' },
        body: JSON.stringify({
          name: 'Test Customer',
          email: 'customer@gmail.com',
          phone: '+91 98765 00001',
          subject: 'General Inquiry',
          message: 'Hello GoReflexa team, testing the end-to-end contact query flow.',
        }),
      });
      const submitData: any = await submitRes.json();
      assert.strictEqual(submitRes.status, 201, 'Valid submission should return 201');
      assert.strictEqual(submitData.success, true);
      assert.strictEqual(store.length, 1, 'Exactly 1 query must be stored');
      assert.strictEqual(sentEmails.length, 1, 'Exactly 1 support email must be dispatched');
      assert.strictEqual(
        sentEmails[0].body.reply_to,
        'customer@gmail.com',
        'Support alert Reply-To must point to customer email'
      );
      assert.strictEqual(store[0].notificationProvider, 'resend');
      assert.strictEqual(store[0].notificationSent, true);

      // Duplicate submission protection within 60s
      const dupRes = await fetch(`${base}/api/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.11' },
        body: JSON.stringify({
          name: 'Test Customer',
          email: 'customer@gmail.com',
          phone: '+91 98765 00001',
          subject: 'General Inquiry',
          message: 'Hello GoReflexa team, testing the end-to-end contact query flow.',
        }),
      });
      const dupData: any = await dupRes.json();
      assert.strictEqual(dupRes.status, 200);
      assert.strictEqual(dupData.data?.deduplicated, true);
      assert.strictEqual(store.length, 1, 'Duplicate click must not create a second query');
      assert.strictEqual(sentEmails.length, 1, 'Duplicate click must not send a second email');
      console.log('✅ Test 4 PASS: Public contact save, Resend dispatch, honeypot & dedup verified');

      // Rate-limit test (5 allowed per IP in window; 6th returns 429)
      for (let i = 0; i < 4; i++) {
        const okRes = await fetch(`${base}/api/contact`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.99' },
          body: JSON.stringify({
            name: `Rate User ${i}`,
            email: `rate${i}@gmail.com`,
            subject: `Subject ${i}`,
            message: `Unique contact query message number ${i} for rate testing.`,
          }),
        });
        assert.strictEqual(okRes.status, 201);
      }
      const fifthRes = await fetch(`${base}/api/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.99' },
        body: JSON.stringify({
          name: 'Rate User 4',
          email: 'rate4@gmail.com',
          subject: 'Subject 4',
          message: 'Unique contact query message number 4 for rate testing.',
        }),
      });
      assert.strictEqual(fifthRes.status, 201);
      const sixthBlocked = await fetch(`${base}/api/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.99' },
        body: JSON.stringify({
          name: 'Rate User 5',
          email: 'rate5@gmail.com',
          subject: 'Subject 5',
          message: 'Sixth submission should hit IP rate limiter cleanly.',
        }),
      });
      assert.strictEqual(sixthBlocked.status, 429, '6th request from same IP must return 429');
      console.log('✅ Test 5 PASS: Per-IP rate limiting returns 429 safely');

      // Admin CRUD: list, update status + notes, send reply, delete
      const adminUser: any = {
        _id: new mongoose.Types.ObjectId(),
        name: 'Admin Tester',
        email: 'admin@goreflexa.com',
        role: 'admin',
      };

      const makeMockRes = () => {
        const out: { statusCode: number; payload: any } = { statusCode: 200, payload: null };
        const resObj: any = {
          status(c: number) {
            out.statusCode = c;
            return this;
          },
          json(p: any) {
            out.payload = p;
            return this;
          },
        };
        return { out, resObj };
      };

      const listCtx = makeMockRes();
      await getContactQueries(
        { query: { status: 'new', search: 'Test Customer', sort: 'newest', page: '1' } } as any,
        listCtx.resObj
      );
      assert.strictEqual(listCtx.out.statusCode, 200);
      assert.strictEqual(listCtx.out.payload.data.queries.length, 1);
      assert.strictEqual(listCtx.out.payload.data.summary.newCount, 6);

      const targetId = store[0]._id.toString();

      const updateCtx = makeMockRes();
      await updateContactQuery(
        {
          params: { id: targetId },
          body: { status: 'in_progress', adminNotes: 'Investigating billing inquiry.' },
          user: adminUser,
        } as any,
        updateCtx.resObj
      );
      assert.strictEqual(updateCtx.out.statusCode, 200);
      assert.strictEqual(store[0].status, 'in_progress');
      assert.strictEqual(store[0].adminNotes, 'Investigating billing inquiry.');

      const emailsBeforeReply = sentEmails.length;
      const replyCtx = makeMockRes();
      await replyToContactQuery(
        {
          params: { id: targetId },
          body: {
            subject: 'Re: General Inquiry',
            message: 'We have reviewed your request and resolved the question.',
            markResolved: true,
          },
          user: adminUser,
        } as any,
        replyCtx.resObj
      );
      assert.strictEqual(replyCtx.out.statusCode, 200);
      assert.strictEqual(sentEmails.length, emailsBeforeReply + 1);
      assert.strictEqual(sentEmails[sentEmails.length - 1].body.to[0], 'customer@gmail.com');
      assert.strictEqual(store[0].status, 'resolved');

      const delCtx = makeMockRes();
      await deleteContactQuery(
        { params: { id: targetId }, user: adminUser } as any,
        delCtx.resObj
      );
      assert.strictEqual(delCtx.out.statusCode, 200);
      assert.strictEqual(store.some((q) => q._id.toString() === targetId), false);
      assert.strictEqual(auditLogs.length, 3, 'Update, reply, delete must create 3 AdminAction audit entries');
      console.log('✅ Test 6 PASS: Admin CRUD, search/filter/summary, email reply, audit log, delete verified');
    } finally {
      (ContactQuery as any).create = origCreate;
      (ContactQuery as any).findByIdAndUpdate = origFindByIdAndUpdate;
      (ContactQuery as any).findById = origFindById;
      (ContactQuery as any).findByIdAndDelete = origFindByIdAndDelete;
      (ContactQuery as any).find = origFind;
      (ContactQuery as any).countDocuments = origCountDocuments;
      (ContactQuery as any).aggregate = origAggregate;
      (AdminAction as any).create = origAdminActionCreate;
      global.fetch = origFetch;
      if (origResendKey === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = origResendKey;
      if (origEmailFrom === undefined) delete process.env.EMAIL_FROM;
      else process.env.EMAIL_FROM = origEmailFrom;
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  console.log('\n🎉 All GoReflexa Contact Queries automated tests PASSED!');
  await mongoose.disconnect().catch(() => {});
  process.exit(0);
}

runContactQueryTests().catch((err) => {
  console.error('❌ Contact Queries Test Suite FAILED:', err);
  process.exit(1);
});

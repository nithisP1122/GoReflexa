/**
 * Automated Local API & Database Latency Benchmark Suite (Priority 5)
 * Runs multi-iteration p50 / p95 / p99 benchmarks against the local running backend
 * using the isolated preview@goreflexa.local account. Cleans up synthetic test messages.
 */
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { connectDB } from '../config/db';
import { getJwtSecret } from '../config/jwtConfig';
import { User } from '../models/User';
import { Conversation } from '../models/Conversation';
import { Message } from '../models/Message';
import { CallLog } from '../models/CallLog';

const BASE_URL = process.env.LOCAL_API_URL || 'http://127.0.0.1:5001';

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

function summarize(name: string, samples: number[]) {
  const sorted = [...samples].sort((a, b) => a - b);
  const avg = samples.reduce((acc, v) => acc + v, 0) / Math.max(1, samples.length);
  return {
    name,
    n: samples.length,
    minMs: Number((sorted[0] || 0).toFixed(2)),
    p50Ms: percentile(sorted, 50),
    p95Ms: percentile(sorted, 95),
    p99Ms: percentile(sorted, 99),
    avgMs: Number(avg.toFixed(2)),
  };
}

async function timedRequest(path: string, method: string, token?: string, body?: any): Promise<{ ms: number; status: number; data: any }> {
  const t0 = performance.now();
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  const ms = performance.now() - t0;
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {}
  return { ms, status: res.status, data };
}

async function run() {
  await connectDB();

  const user = await User.findOne({ email: 'preview@goreflexa.local' }).lean();
  if (!user) {
    throw new Error('Local preview@goreflexa.local user not found');
  }
  const token = jwt.sign({ id: user._id.toString() }, getJwtSecret(), { expiresIn: '1h' });

  // Warmup
  await timedRequest('/api/health', 'GET');
  await timedRequest('/api/social/feed?limit=10&tab=friends', 'GET', token);

  const ITERS = 15;
  const targets: Array<{ name: string; path: string; method: string; auth: boolean }> = [
    { name: 'GET /api/health', path: '/api/health', method: 'GET', auth: false },
    { name: 'GET /api/app-version/latest', path: '/api/app-version/latest', method: 'GET', auth: false },
    { name: 'GET /api/users/dashboard-stats', path: '/api/users/dashboard-stats', method: 'GET', auth: true },
    { name: 'GET /api/habits', path: '/api/habits', method: 'GET', auth: true },
    { name: 'GET /api/social/feed?limit=10', path: '/api/social/feed?limit=10&tab=friends', method: 'GET', auth: true },
    { name: 'GET /api/messages/conversations', path: '/api/messages/conversations', method: 'GET', auth: true },
    { name: 'GET /api/notifications?limit=20', path: '/api/notifications?limit=20', method: 'GET', auth: true },
    { name: 'GET /api/calls/incoming-sync', path: '/api/calls/incoming-sync', method: 'GET', auth: true },
  ];

  const rows = [];
  for (const t of targets) {
    const samples: number[] = [];
    for (let i = 0; i < ITERS; i++) {
      const r = await timedRequest(t.path, t.method, t.auth ? token : undefined);
      if (r.status >= 400) {
        throw new Error(`Endpoint ${t.path} returned ${r.status}`);
      }
      samples.push(r.ms);
    }
    rows.push(summarize(t.name, samples));
  }

  // Cursor page-2 check if available
  const firstFeed = await timedRequest('/api/social/feed?limit=10&tab=friends', 'GET', token);
  const nextCur = firstFeed.data?.data?.nextCursor;
  if (nextCur) {
    const p2Samples: number[] = [];
    for (let i = 0; i < 10; i++) {
      const r = await timedRequest(`/api/social/feed?limit=10&tab=friends&cursor=${encodeURIComponent(nextCur)}`, 'GET', token);
      p2Samples.push(r.ms);
    }
    rows.push(summarize('GET /api/social/feed (cursor p2)', p2Samples));
  }

  // Print clean markdown table
  console.log('\n=== LOCAL BACKEND API LATENCY BENCHMARKS ===');
  console.log('| Endpoint | N | Min (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Avg (ms) |');
  console.log('|---|---:|---:|---:|---:|---:|---:|');
  for (const r of rows) {
    console.log(
      `| ${r.name} | ${r.n} | ${r.minMs} | ${r.p50Ms} | ${r.p95Ms} | ${r.p99Ms} | ${r.avgMs} |`
    );
  }

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('❌ Benchmark suite failed:', err);
  process.exit(1);
});

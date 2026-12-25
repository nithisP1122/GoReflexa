process.env.NODE_ENV = 'test';
import dotenv from 'dotenv';
dotenv.config();
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { connectDB } from '../config/db';
import { User } from '../models/User';
import { Habit } from '../models/Habit';
import { FriendRequest } from '../models/FriendRequest';
import { Post } from '../models/Post';
import { Story } from '../models/Story';
import { Notification } from '../models/Notification';
import { ActivityLog } from '../models/ActivityLog';

const BASE = 'http://127.0.0.1:5001/api';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

const FAKE_AUDIO = Buffer.from('RIFF$\x00\x00\x00WAVEfmt \x10\x00\x00\x00\x01\x00\x01\x00\x40\x1f\x00\x00\x80\x3e\x00\x00\x02\x00\x10\x00data\x00\x00\x00\x00', 'binary');

async function req(path: string, token: string, options: RequestInit = {}) {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    ...(options.headers as Record<string, string> || {}),
  };
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${BASE}${path}`, { ...options, headers });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

async function run() {
  await connectDB();
  const ts = Date.now();
  const userIds: mongoose.Types.ObjectId[] = [];
  const postIds: string[] = [];
  const storyIds: string[] = [];
  let habitId = '';

  try {
    const [uA, uB, uC] = await User.create([
      {
        name: 'Creator A',
        username: `creator_a_${ts}`,
        email: `creator-a-${ts}@example.com`,
        password: 'Password@123!',
        isActive: true,
        isEmailVerified: true,
        termsAccepted: true,
        privacyAccepted: true,
        displayId: String(ts).slice(-8),
        subscriptionStatus: 'active',
        subscriptionEndDate: new Date(Date.now() + 30 * 86400000),
      },
      {
        name: 'Friend Allowed B',
        username: `creator_b_${ts}`,
        email: `creator-b-${ts}@example.com`,
        password: 'Password@123!',
        isActive: true,
        isEmailVerified: true,
        termsAccepted: true,
        privacyAccepted: true,
        displayId: String(ts + 1).slice(-8),
        subscriptionStatus: 'active',
        subscriptionEndDate: new Date(Date.now() + 30 * 86400000),
      },
      {
        name: 'Friend Excluded C',
        username: `creator_c_${ts}`,
        email: `creator-c-${ts}@example.com`,
        password: 'Password@123!',
        isActive: true,
        isEmailVerified: true,
        termsAccepted: true,
        privacyAccepted: true,
        displayId: String(ts + 2).slice(-8),
        subscriptionStatus: 'active',
        subscriptionEndDate: new Date(Date.now() + 30 * 86400000),
      },
    ]);
    userIds.push(uA._id, uB._id, uC._id);

    await FriendRequest.create([
      { sender: uA._id, receiver: uB._id, status: 'accepted' },
      { sender: uA._id, receiver: uC._id, status: 'accepted' },
    ]);

    const sign = (u: any) =>
      jwt.sign({ id: u._id.toString(), role: 'user', tokenVersion: 0 }, process.env.JWT_SECRET!, {
        expiresIn: '1h',
      });

    const tokenA = sign(uA);
    const tokenB = sign(uB);
    const tokenC = sign(uC);

    const h = await Habit.create({
      user: uA._id,
      name: 'Morning Run',
      category: 'Fitness',
      schedule: { frequency: 'daily' },
    });
    habitId = h._id.toString();

    // 1. Public visibility strictly blocked (400)
    const pubAttempt = await req('/social/posts', tokenA, {
      method: 'POST',
      body: JSON.stringify({ caption: 'Should fail public', visibility: 'public' }),
    });
    assert.equal(pubAttempt.status, 400);
    console.log('✅ Test 1 PASS: Public post rejected (400)');

    // 2. Multi-photo + Habit + Location + Tagged friend + Custom audience
    const formCustom = new FormData();
    formCustom.append('postType', 'photo');
    formCustom.append('caption', 'Custom audience workout milestone #fitness');
    formCustom.append('habitRef', habitId);
    formCustom.append('location', 'Hyderabad, India');
    formCustom.append('visibility', 'custom');
    formCustom.append('customAudience', JSON.stringify([uB._id.toString()]));
    formCustom.append('taggedUsers', JSON.stringify([uB._id.toString()]));
    formCustom.append('media', new Blob([TINY_PNG], { type: 'image/png' }), 'edit1.png');
    formCustom.append('media', new Blob([TINY_PNG], { type: 'image/png' }), 'edit2.png');

    const resCustom = await req('/social/posts', tokenA, { method: 'POST', body: formCustom });
    assert.equal(resCustom.status, 201);
    const customPost = resCustom.json.data.post;
    postIds.push(customPost._id);
    assert.equal(customPost.media.length, 2);
    assert.equal(customPost.visibility, 'custom');
    assert.equal(customPost.location, 'Hyderabad, India');
    assert.equal(customPost.habitRef._id, habitId);
    assert.equal(customPost.taggedUsers.length, 1);
    assert.equal(customPost.taggedUsers[0]._id, uB._id.toString());

    const feedB = await req('/social/feed?limit=10', tokenB);
    assert.ok(feedB.json.data.posts.some((p: any) => p._id === customPost._id));
    const feedC = await req('/social/feed?limit=10', tokenC);
    assert.equal(
      feedC.json.data.posts.some((p: any) => p._id === customPost._id),
      false,
      'Custom audience post must be hidden from excluded friend C'
    );
    const directC = await req(`/social/posts/${customPost._id}`, tokenC);
    assert.equal(directC.status, 404);
    console.log('✅ Test 2 PASS: Multi-photo, habitRef, location, taggedUsers & custom privacy enforced');

    // 3. Just Me (private) post hidden from all friends
    const resPriv = await req('/social/posts', tokenA, {
      method: 'POST',
      body: JSON.stringify({ postType: 'note', caption: 'Private journal thought', visibility: 'private' }),
    });
    assert.equal(resPriv.status, 201);
    postIds.push(resPriv.json.data.post._id);
    const feedBPriv = await req('/social/feed?limit=10', tokenB);
    assert.equal(feedBPriv.json.data.posts.some((p: any) => p._id === resPriv.json.data.post._id), false);
    console.log('✅ Test 3 PASS: Just Me (private) visibility strictly owner-only');

    // 4. Voice post with trim metadata
    const formVoice = new FormData();
    formVoice.append('postType', 'voice');
    formVoice.append('caption', 'Voice reflection');
    formVoice.append('mediaMeta', JSON.stringify([{ trimStartSec: 1.5, trimEndSec: 8.5 }]));
    formVoice.append('media', new Blob([FAKE_AUDIO], { type: 'audio/wav' }), 'voice.wav');
    const resVoice = await req('/social/posts', tokenA, { method: 'POST', body: formVoice });
    assert.equal(resVoice.status, 201);
    const voicePost = resVoice.json.data.post;
    postIds.push(voicePost._id);
    assert.equal(voicePost.postType, 'voice');
    assert.equal(voicePost.media[0].type, 'audio');
    assert.equal(voicePost.media[0].trimStartSec, 1.5);
    assert.equal(voicePost.media[0].trimEndSec, 8.5);
    console.log('✅ Test 4 PASS: Voice upload + trim metadata persisted cleanly');

    // 5. Scheduled post stays hidden until scheduledAt arrives, then auto-publishes
    const futureIso = new Date(Date.now() + 10 * 60_000).toISOString();
    const resSched = await req('/social/posts', tokenA, {
      method: 'POST',
      body: JSON.stringify({ caption: 'Scheduled future post', visibility: 'friends', scheduledAt: futureIso }),
    });
    assert.equal(resSched.status, 201);
    const schedPost = resSched.json.data.post;
    postIds.push(schedPost._id);
    assert.equal(schedPost.status, 'scheduled');

    const feedBBefore = await req('/social/feed?limit=10', tokenB);
    assert.equal(feedBBefore.json.data.posts.some((p: any) => p._id === schedPost._id), false);

    // Move scheduledAt to past and verify feed promotes and shows it
    await Post.updateOne({ _id: schedPost._id }, { $set: { scheduledAt: new Date(Date.now() - 1000) } });
    const feedBAfter = await req('/social/feed?limit=10', tokenB);
    assert.ok(feedBAfter.json.data.posts.some((p: any) => p._id === schedPost._id));
    console.log('✅ Test 5 PASS: Scheduled post hidden pre-schedule and auto-promoted when due');

    // 6. Share to Story flow (/api/stories + /api/stories/mine)
    const storyForm = new FormData();
    storyForm.append('media', new Blob([TINY_PNG], { type: 'image/png' }), 'story.png');
    storyForm.append('caption', 'Shared from Post Creator');
    const storyRes = await req('/stories', tokenA, { method: 'POST', body: storyForm });
    assert.equal(storyRes.status, 201);
    storyIds.push(storyRes.json.data.story._id);
    const mineStories = await req('/stories/mine', tokenA);
    assert.equal(mineStories.status, 200);
    assert.ok((mineStories.json.data.stories || []).some((s: any) => s._id === storyRes.json.data.story._id));
    console.log('✅ Test 6 PASS: Share to Story uploads and retrieves cleanly');

    console.log('\nALL 6 POST CREATOR 4-STAGE INTEGRATION TESTS PASSED!');
  } finally {
    await Promise.all([
      Story.deleteMany({ _id: { $in: storyIds } }),
      Post.deleteMany({ _id: { $in: postIds } }),
      Habit.deleteMany({ user: { $in: userIds } }),
      FriendRequest.deleteMany({ $or: [{ sender: { $in: userIds } }, { receiver: { $in: userIds } }] }),
      Notification.deleteMany({ user: { $in: userIds } }),
      ActivityLog.deleteMany({ user: { $in: userIds } }),
      User.deleteMany({ _id: { $in: userIds } }),
    ]).catch(() => {});
    await mongoose.disconnect().catch(() => {});
  }
}

run().catch((err) => {
  console.error('POST CREATOR TEST FAILED:', err);
  process.exit(1);
});

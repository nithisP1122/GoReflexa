process.env.NODE_ENV = 'test';
import http from 'http';
import jwt from 'jsonwebtoken';
import app from '../server';
import { connectDB } from '../config/db';
import { User } from '../models/User';
import { Community } from '../models/Community';
import { CommunityMember } from '../models/CommunityMember';
import { FriendRequest } from '../models/FriendRequest';

const PORT = 5004;
const JWT_SECRET = process.env.JWT_SECRET || 'goreflexa_super_secret_jwt_key_2026_xyz123!';

function createTestToken(user: any): string {
  return jwt.sign({ id: user._id.toString(), role: user.role || 'user' }, JWT_SECRET, {
    expiresIn: '2h',
  });
}

const runCommunityPrivacyTests = async () => {
  await connectDB();
  const server = app.listen(PORT, async () => {
    console.log(`\n================================================================`);
    console.log(`🚀 [Community Privacy Test Suite] Server active on port ${PORT}`);
    console.log(`================================================================\n`);

    try {
      const timestamp = Date.now();

      // 1. Create 3 isolated test users
      console.log('📌 [Step 1] Creating 3 Test Accounts: Owner, Friend, Stranger...');
      const ownerUser = await User.findOneAndUpdate(
        { email: `owner-${timestamp}@test.com` },
        {
          name: 'Owner User',
          username: `owner${timestamp}`,
          email: `owner-${timestamp}@test.com`,
          password: 'Password@123',
          role: 'user',
          isActive: true,
        },
        { upsert: true, new: true }
      );

      const friendUser = await User.findOneAndUpdate(
        { email: `friend-${timestamp}@test.com` },
        {
          name: 'Friend User',
          username: `friend${timestamp}`,
          email: `friend-${timestamp}@test.com`,
          password: 'Password@123',
          role: 'user',
          isActive: true,
        },
        { upsert: true, new: true }
      );

      const strangerUser = await User.findOneAndUpdate(
        { email: `stranger-${timestamp}@test.com` },
        {
          name: 'Stranger User',
          username: `stranger${timestamp}`,
          email: `stranger-${timestamp}@test.com`,
          password: 'Password@123',
          role: 'user',
          isActive: true,
        },
        { upsert: true, new: true }
      );

      const ownerToken = createTestToken(ownerUser);
      const friendToken = createTestToken(friendUser);
      const strangerToken = createTestToken(strangerUser);

      // Establish accepted friendship between owner and friend
      await FriendRequest.create({
        sender: ownerUser._id,
        receiver: friendUser._id,
        status: 'accepted',
      });
      console.log('  ✅ Established accepted friendship between Owner and Friend.');
      console.log('  ✅ Stranger has no friendship connection with Owner.');

      // 2. Owner creates Community A (Public: OFF - default) and Community B (Public: ON)
      console.log('\n📌 [Step 2] Owner creates Community A (Public OFF) and Community B (Public ON)...');
      
      // Community A: Public OFF (friends-only discovery)
      const resCommA = await fetch(`http://127.0.0.1:${PORT}/api/communities`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({
          name: `Private Squad ${timestamp}`,
          description: 'A private circle for friends only.',
          category: 'Mindfulness',
          isPublic: false,
        }),
      });
      const dataCommA = await resCommA.json();
      if (!resCommA.ok || !dataCommA.data) {
        throw new Error(`Failed to create Community A: ${JSON.stringify(dataCommA)}`);
      }
      const commA = dataCommA.data?.community || dataCommA.data;
      console.log(`  ✅ Community A created: "${commA.name}" (slug: ${commA.slug}, isPublic: ${commA.isPublic}, isPrivate: ${commA.isPrivate})`);
      if (commA.isPublic !== false || commA.isPrivate !== true) {
        throw new Error('Community A did not have isPublic=false and isPrivate=true');
      }

      // Community B: Public ON (everyone can discover)
      const resCommB = await fetch(`http://127.0.0.1:${PORT}/api/communities`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({
          name: `Public Arena ${timestamp}`,
          description: 'An open circle for everyone on GoReflexa.',
          category: 'Fitness',
          isPublic: true,
        }),
      });
      const dataCommB = await resCommB.json();
      if (!resCommB.ok || !dataCommB.data) {
        throw new Error(`Failed to create Community B: ${JSON.stringify(dataCommB)}`);
      }
      const commB = dataCommB.data?.community || dataCommB.data;
      console.log(`  ✅ Community B created: "${commB.name}" (slug: ${commB.slug}, isPublic: ${commB.isPublic}, isPrivate: ${commB.isPrivate})`);
      if (commB.isPublic !== true || commB.isPrivate !== false) {
        throw new Error('Community B did not have isPublic=true and isPrivate=false');
      }

      // 3. Test Discovery via GET /api/communities (tab=other)
      console.log('\n📌 [Step 3] Testing Community Discovery across the 3 Accounts...');
      
      // Friend User discovery (tab=other)
      const resFriendList = await fetch(`http://127.0.0.1:${PORT}/api/communities?tab=other`, {
        headers: { Authorization: `Bearer ${friendToken}` },
      });
      const dataFriendList = await resFriendList.json();
      const friendCommunityIds = (dataFriendList.data?.communities || []).map((c: any) => c._id);
      console.log(`  Friend sees ${friendCommunityIds.length} communities in other tab.`);
      
      const friendSeesA = friendCommunityIds.includes(commA._id);
      const friendSeesB = friendCommunityIds.includes(commB._id);
      console.log(`  Friend sees Community A (Public OFF, friend-owned): ${friendSeesA ? '✅ YES' : '❌ NO'}`);
      console.log(`  Friend sees Community B (Public ON): ${friendSeesB ? '✅ YES' : '❌ NO'}`);
      if (!friendSeesA || !friendSeesB) {
        throw new Error('FriendUser should be able to discover both Community A (friends-only) and Community B (public)');
      }

      // Stranger User discovery (tab=other)
      const resStrangerList = await fetch(`http://127.0.0.1:${PORT}/api/communities?tab=other`, {
        headers: { Authorization: `Bearer ${strangerToken}` },
      });
      const dataStrangerList = await resStrangerList.json();
      const strangerCommunityIds = (dataStrangerList.data?.communities || []).map((c: any) => c._id);
      console.log(`  Stranger sees ${strangerCommunityIds.length} communities in other tab.`);

      const strangerSeesA = strangerCommunityIds.includes(commA._id);
      const strangerSeesB = strangerCommunityIds.includes(commB._id);
      console.log(`  Stranger sees Community A (Public OFF, stranger-owned): ${strangerSeesA ? '❌ YES (FAILURE!)' : '✅ NO (BLOCKED AS EXPECTED)'}`);
      console.log(`  Stranger sees Community B (Public ON): ${strangerSeesB ? '✅ YES' : '❌ NO'}`);
      if (strangerSeesA) {
        throw new Error('StrangerUser must NOT see Community A in discovery listings!');
      }
      if (!strangerSeesB) {
        throw new Error('StrangerUser should see Community B (Public ON)');
      }

      // 4. Test Direct Slug Access via GET /api/communities/:slug
      console.log('\n📌 [Step 4] Testing Direct Slug Access Protection (403 Forbidden)...');
      
      // Friend queries Community A slug
      const resFriendSlugA = await fetch(`http://127.0.0.1:${PORT}/api/communities/${commA.slug}`, {
        headers: { Authorization: `Bearer ${friendToken}` },
      });
      console.log(`  Friend accesses Community A slug: status ${resFriendSlugA.status} (expected 200)`);
      if (resFriendSlugA.status !== 200) {
        throw new Error(`Friend should have access to Community A slug, received status ${resFriendSlugA.status}`);
      }

      // Stranger queries Community A slug
      const resStrangerSlugA = await fetch(`http://127.0.0.1:${PORT}/api/communities/${commA.slug}`, {
        headers: { Authorization: `Bearer ${strangerToken}` },
      });
      console.log(`  Stranger accesses Community A slug: status ${resStrangerSlugA.status} (expected 403 Forbidden)`);
      if (resStrangerSlugA.status !== 403) {
        throw new Error(`Stranger should receive 403 Forbidden on Community A slug, received status ${resStrangerSlugA.status}`);
      }

      // Stranger queries Community B slug
      const resStrangerSlugB = await fetch(`http://127.0.0.1:${PORT}/api/communities/${commB.slug}`, {
        headers: { Authorization: `Bearer ${strangerToken}` },
      });
      console.log(`  Stranger accesses Community B slug: status ${resStrangerSlugB.status} (expected 200)`);
      if (resStrangerSlugB.status !== 200) {
        throw new Error(`Stranger should have access to Community B slug, received status ${resStrangerSlugB.status}`);
      }

      // 5. Test Join Attempt Protection via POST /api/communities/:id/join
      console.log('\n📌 [Step 5] Testing Join Attempt Protection...');
      
      // Stranger attempts to join Community A
      const resStrangerJoinA = await fetch(`http://127.0.0.1:${PORT}/api/communities/${commA._id}/join`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${strangerToken}` },
      });
      console.log(`  Stranger joins Community A: status ${resStrangerJoinA.status} (expected 403 Forbidden)`);
      if (resStrangerJoinA.status !== 403) {
        throw new Error(`Stranger should receive 403 Forbidden when attempting to join Community A, received status ${resStrangerJoinA.status}`);
      }

      // Friend joins Community A
      const resFriendJoinA = await fetch(`http://127.0.0.1:${PORT}/api/communities/${commA._id}/join`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${friendToken}` },
      });
      console.log(`  Friend joins Community A: status ${resFriendJoinA.status} (expected 200 OK)`);
      if (resFriendJoinA.status !== 200) {
        throw new Error(`Friend should be able to join Community A, received status ${resFriendJoinA.status}`);
      }

      // 6. Test Discussion Access via GET /api/communities/:id/posts
      console.log('\n📌 [Step 6] Testing Discussion Access Protection...');
      
      // Stranger attempts to read discussion of Community A
      const resStrangerPostsA = await fetch(`http://127.0.0.1:${PORT}/api/communities/${commA._id}/posts`, {
        headers: { Authorization: `Bearer ${strangerToken}` },
      });
      console.log(`  Stranger reads Community A discussion: status ${resStrangerPostsA.status} (expected 403 Forbidden)`);
      if (resStrangerPostsA.status !== 403) {
        throw new Error(`Stranger should receive 403 Forbidden when accessing Community A discussion, received status ${resStrangerPostsA.status}`);
      }

      // Friend (now member) reads discussion of Community A
      const resFriendPostsA = await fetch(`http://127.0.0.1:${PORT}/api/communities/${commA._id}/posts`, {
        headers: { Authorization: `Bearer ${friendToken}` },
      });
      console.log(`  Friend (member) reads Community A discussion: status ${resFriendPostsA.status} (expected 200 OK)`);
      if (resFriendPostsA.status !== 200) {
        throw new Error(`Friend member should be able to read Community A discussion, received status ${resFriendPostsA.status}`);
      }

      // 7. Owner updates Community A privacy to Public ON via PUT /api/communities/:id
      console.log('\n📌 [Step 7] Testing Privacy Toggle: Owner changes Community A to Public ON...');
      const resUpdateAtoPublic = await fetch(`http://127.0.0.1:${PORT}/api/communities/${commA._id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({
          isPublic: true,
        }),
      });
      const dataUpdateA = await resUpdateAtoPublic.json();
      const updatedCommA = dataUpdateA.data?.community || dataUpdateA.data;
      console.log(`  Update response status: ${resUpdateAtoPublic.status}, isPublic: ${updatedCommA?.isPublic}`);
      if (resUpdateAtoPublic.status !== 200 || updatedCommA?.isPublic !== true) {
        throw new Error('Failed to update Community A to isPublic: true');
      }

      // Stranger can now discover Community A in GET /api/communities?tab=other
      const resStrangerListAfterPublic = await fetch(`http://127.0.0.1:${PORT}/api/communities?tab=other`, {
        headers: { Authorization: `Bearer ${strangerToken}` },
      });
      const dataStrangerAfter = await resStrangerListAfterPublic.json();
      const strangerAfterIds = (dataStrangerAfter.data?.communities || []).map((c: any) => c._id);
      const strangerNowSeesA = strangerAfterIds.includes(commA._id);
      console.log(`  Stranger now sees Community A in discovery: ${strangerNowSeesA ? '✅ YES' : '❌ NO'}`);
      if (!strangerNowSeesA) {
        throw new Error('Stranger should now discover Community A after it was made Public ON');
      }

      // Stranger direct slug access now succeeds (200 OK)
      const resStrangerSlugAAfter = await fetch(`http://127.0.0.1:${PORT}/api/communities/${commA.slug}`, {
        headers: { Authorization: `Bearer ${strangerToken}` },
      });
      console.log(`  Stranger accesses Community A slug after Public ON: status ${resStrangerSlugAAfter.status} (expected 200 OK)`);
      if (resStrangerSlugAAfter.status !== 200) {
        throw new Error(`Stranger should now access Community A slug after Public ON, received status ${resStrangerSlugAAfter.status}`);
      }

      // 8. Owner toggles Community A back to Public OFF
      console.log('\n📌 [Step 8] Testing Privacy Toggle: Owner changes Community A back to Public OFF...');
      const resUpdateAtoPrivate = await fetch(`http://127.0.0.1:${PORT}/api/communities/${commA._id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({
          isPublic: false,
        }),
      });
      const dataUpdateBack = await resUpdateAtoPrivate.json();
      const updatedCommBack = dataUpdateBack.data?.community || dataUpdateBack.data;
      console.log(`  Update response status: ${resUpdateAtoPrivate.status}, isPublic: ${updatedCommBack?.isPublic}`);
      if (resUpdateAtoPrivate.status !== 200 || updatedCommBack?.isPublic !== false) {
        throw new Error('Failed to update Community A back to isPublic: false');
      }

      // Stranger direct slug access is blocked again with 403 Forbidden
      const resStrangerSlugBlockedAgain = await fetch(`http://127.0.0.1:${PORT}/api/communities/${commA.slug}`, {
        headers: { Authorization: `Bearer ${strangerToken}` },
      });
      console.log(`  Stranger accesses Community A slug after Public OFF: status ${resStrangerSlugBlockedAgain.status} (expected 403 Forbidden)`);
      if (resStrangerSlugBlockedAgain.status !== 403) {
        throw new Error(`Stranger should be blocked with 403 Forbidden after Community A was switched back to Public OFF`);
      }

      console.log('\n================================================================');
      console.log('🎉 ALL 8 COMMUNITY PRIVACY TEST CASES PASSED SUCCESSFULLY!');
      console.log('================================================================\n');

      // Cleanup fixtures
      await CommunityMember.deleteMany({ community: { $in: [commA._id, commB._id] } });
      await Community.deleteMany({ _id: { $in: [commA._id, commB._id] } });
      await FriendRequest.deleteMany({
        $or: [
          { sender: ownerUser._id, receiver: friendUser._id },
          { sender: friendUser._id, receiver: ownerUser._id },
        ],
      });
      await User.deleteMany({
        _id: { $in: [ownerUser._id, friendUser._id, strangerUser._id] },
      });

      server.close(() => {
        process.exit(0);
      });
    } catch (err) {
      console.error('\n❌ [Test Suite Failure]:', err);
      server.close(() => {
        process.exit(1);
      });
    }
  });
};

runCommunityPrivacyTests();

process.env.NODE_ENV = 'test';
import http from 'http';
import jwt from 'jsonwebtoken';
import app from '../server';
import { connectDB } from '../config/db';
import { User } from '../models/User';
import { Community } from '../models/Community';
import { CommunityMember } from '../models/CommunityMember';
import { CommunityPost } from '../models/CommunityPost';
import { FriendRequest } from '../models/FriendRequest';

const PORT = 5005;
const JWT_SECRET = process.env.JWT_SECRET || 'goreflexa_super_secret_jwt_key_2026_xyz123!';

function createTestToken(user: any): string {
  return jwt.sign({ id: user._id.toString(), role: user.role || 'user' }, JWT_SECRET, {
    expiresIn: '2h',
  });
}

const runCommunityMessagingTests = async () => {
  await connectDB();
  const server = app.listen(PORT, async () => {
    console.log(`\n================================================================`);
    console.log(`🚀 [Community Messaging Test Suite] Server active on port ${PORT}`);
    console.log(`================================================================\n`);

    try {
      const timestamp = Date.now();

      // 1. Setup 3 Isolated Accounts: Owner, Friend, Stranger
      console.log('📌 [Step 1] Initializing isolated accounts...');
      const ownerUser = await User.findOneAndUpdate(
        { email: `msg-owner-${timestamp}@test.com` },
        {
          name: 'Circle Owner',
          username: `msgowner${timestamp}`,
          email: `msg-owner-${timestamp}@test.com`,
          password: 'Password@123',
          role: 'user',
          isActive: true,
          subscriptionStatus: 'active',
          subscriptionEndDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
        },
        { upsert: true, new: true }
      );

      const friendUser = await User.findOneAndUpdate(
        { email: `msg-friend-${timestamp}@test.com` },
        {
          name: 'Circle Friend',
          username: `msgfriend${timestamp}`,
          email: `msg-friend-${timestamp}@test.com`,
          password: 'Password@123',
          role: 'user',
          isActive: true,
          subscriptionStatus: 'active',
          subscriptionEndDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
        },
        { upsert: true, new: true }
      );

      const strangerUser = await User.findOneAndUpdate(
        { email: `msg-stranger-${timestamp}@test.com` },
        {
          name: 'Circle Stranger',
          username: `msgstranger${timestamp}`,
          email: `msg-stranger-${timestamp}@test.com`,
          password: 'Password@123',
          role: 'user',
          isActive: true,
          subscriptionStatus: 'active',
          subscriptionEndDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
        },
        { upsert: true, new: true }
      );

      const secondFriendUser = await User.findOneAndUpdate(
        { email: `msg-friend2-${timestamp}@test.com` },
        {
          name: 'Second Friend',
          username: `msgfriend2${timestamp}`,
          email: `msg-friend2-${timestamp}@test.com`,
          password: 'Password@123',
          role: 'user',
          isActive: true,
          subscriptionStatus: 'active',
          subscriptionEndDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
        },
        { upsert: true, new: true }
      );

      const ownerToken = createTestToken(ownerUser);
      const friendToken = createTestToken(friendUser);
      const strangerToken = createTestToken(strangerUser);
      const secondFriendToken = createTestToken(secondFriendUser);

      // Establish accepted friendships between owner and both friend accounts
      await FriendRequest.create([
        { sender: ownerUser._id, receiver: friendUser._id, status: 'accepted' },
        { sender: ownerUser._id, receiver: secondFriendUser._id, status: 'accepted' },
      ]);
      console.log('  ✅ Accepted friendships established between Owner and Friend accounts.');

      // 2. Owner creates Community with invite code and Public OFF
      console.log('\n📌 [Step 2] Owner creates Community with auto-generated inviteCode & Public OFF...');
      const resCreate = await fetch(`http://127.0.0.1:${PORT}/api/communities`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({
          name: `Mindful Circle ${timestamp}`,
          description: 'A private circle for mindful habit development.',
          category: 'Mindfulness',
          isPublic: false,
        }),
      });
      const dataCreate = await resCreate.json();
      const community = dataCreate.data?.community || dataCreate.data;
      console.log(`  ✅ Circle created: "${community.name}" (inviteCode: ${community.inviteCode}, isPublic: ${community.isPublic})`);
      if (!community.inviteCode || !/^HUD-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(community.inviteCode)) {
        throw new Error(`Community inviteCode did not match HUD-XXXX-XXXX-XXXX format: ${community.inviteCode}`);
      }

      // 3. Privacy Enforcement: Friend can discover, Stranger blocked with 403
      console.log('\n📌 [Step 3] Testing Privacy: Discovery and Direct URL Access...');
      const resFriendDisc = await fetch(`http://127.0.0.1:${PORT}/api/communities/${community.slug}`, {
        headers: { Authorization: `Bearer ${friendToken}` },
      });
      console.log(`  Friend accesses private slug: status ${resFriendDisc.status} (expected 200)`);
      if (resFriendDisc.status !== 200) {
        throw new Error(`Friend should be able to access private slug, received ${resFriendDisc.status}`);
      }

      const resStrangerDisc = await fetch(`http://127.0.0.1:${PORT}/api/communities/${community.slug}`, {
        headers: { Authorization: `Bearer ${strangerToken}` },
      });
      console.log(`  Stranger accesses private slug: status ${resStrangerDisc.status} (expected 403 Forbidden)`);
      if (resStrangerDisc.status !== 403) {
        throw new Error(`Stranger should receive 403 Forbidden on private slug, received ${resStrangerDisc.status}`);
      }

      // 4. Friend joins community
      console.log('\n📌 [Step 4] Friend joins community...');
      const resFriendJoin = await fetch(`http://127.0.0.1:${PORT}/api/communities/${community._id}/join`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${friendToken}` },
      });
      console.log(`  Friend join status: ${resFriendJoin.status} (expected 200)`);
      if (resFriendJoin.status !== 200) {
        throw new Error(`Friend failed to join community: status ${resFriendJoin.status}`);
      }

      // 5. Announcements Group: Regular member is blocked from posting (403)
      console.log('\n📌 [Step 5] Announcements Group: Member posting blocked with 403...');
      const resMemberAnn = await fetch(`http://127.0.0.1:${PORT}/api/communities/${community._id}/posts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${friendToken}`,
        },
        body: JSON.stringify({
          groupType: 'announcement',
          content: 'I want to make an announcement!',
        }),
      });
      console.log(`  Member posting announcement: status ${resMemberAnn.status} (expected 403 Forbidden)`);
      if (resMemberAnn.status !== 403) {
        throw new Error(`Regular member should receive 403 Forbidden when posting announcement, received ${resMemberAnn.status}`);
      }

      // 6. Announcements Group: Admin posts announcement successfully
      console.log('\n📌 [Step 6] Announcements Group: Admin posts announcement...');
      const resAdminAnn = await fetch(`http://127.0.0.1:${PORT}/api/communities/${community._id}/posts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({
          groupType: 'announcement',
          content: '📢 Welcome all members to our weekly mindfulness announcement!',
        }),
      });
      const dataAdminAnn = await resAdminAnn.json();
      const announcementPost = dataAdminAnn.data?.post || dataAdminAnn.data;
      console.log(`  Admin announcement posted: status ${resAdminAnn.status}, id: ${announcementPost._id}`);
      if (resAdminAnn.status !== 201 || announcementPost.groupType !== 'announcement') {
        throw new Error('Admin failed to post announcement');
      }

      // 7. Member reacts to announcement with emoji
      console.log('\n📌 [Step 7] Member reacts to announcement with emoji (❤️)...');
      const resReact = await fetch(`http://127.0.0.1:${PORT}/api/communities/${community._id}/posts/${announcementPost._id}/react`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${friendToken}`,
        },
        body: JSON.stringify({ emoji: '❤️' }),
      });
      const dataReact = await resReact.json();
      console.log(`  Member reaction response: status ${resReact.status}, reactions: ${JSON.stringify(dataReact.data?.reactions)}`);
      if (resReact.status !== 200 || !dataReact.data?.reactions?.length) {
        throw new Error('Failed to react to announcement');
      }

      // 8. Discussion Group: Member posts message
      console.log('\n📌 [Step 8] Discussion Group: Member posts message...');
      const resMemberDisc = await fetch(`http://127.0.0.1:${PORT}/api/communities/${community._id}/posts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${friendToken}`,
        },
        body: JSON.stringify({
          groupType: 'discussion',
          content: 'Hello everyone! Excited to be part of this circle.',
        }),
      });
      const dataMemberDisc = await resMemberDisc.json();
      const discPost = dataMemberDisc.data?.post || dataMemberDisc.data;
      console.log(`  Discussion message posted: status ${resMemberDisc.status}, id: ${discPost._id}`);
      if (resMemberDisc.status !== 201 || discPost.groupType !== 'discussion') {
        throw new Error('Member failed to post in discussion');
      }

      // 9. Member replies to discussion message
      console.log('\n📌 [Step 9] Member replies to message (replyTo)...');
      const resReply = await fetch(`http://127.0.0.1:${PORT}/api/communities/${community._id}/posts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({
          groupType: 'discussion',
          content: 'Welcome aboard! Glad to have you here.',
          replyTo: discPost._id,
        }),
      });
      const dataReply = await resReply.json();
      const replyPost = dataReply.data?.post || dataReply.data;
      console.log(`  Reply posted: status ${resReply.status}, replyTo: ${replyPost.replyTo?._id || replyPost.replyTo}`);
      if (resReply.status !== 201) {
        throw new Error('Failed to post reply');
      }

      // 10. Admin pins discussion message
      console.log('\n📌 [Step 10] Admin pins discussion message...');
      const resPin = await fetch(`http://127.0.0.1:${PORT}/api/communities/${community._id}/posts/${discPost._id}/pin`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerToken}` },
      });
      const dataPin = await resPin.json();
      console.log(`  Pin status: ${resPin.status}, isPinned: ${dataPin.data?.isPinned}`);
      if (resPin.status !== 200 || !dataPin.data?.isPinned) {
        throw new Error('Admin failed to pin message');
      }

      // 11. Member Management: Admin promotes Friend to Moderator
      console.log('\n📌 [Step 11] Member Management: Admin promotes Friend to Moderator...');
      const resPromote = await fetch(`http://127.0.0.1:${PORT}/api/communities/${community._id}/members/${friendUser._id}/role`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ role: 'moderator' }),
      });
      const dataPromote = await resPromote.json();
      console.log(`  Promote status: ${resPromote.status}, role: ${dataPromote.data?.member?.role}`);
      if (resPromote.status !== 200 || dataPromote.data?.member?.role !== 'moderator') {
        throw new Error('Failed to promote member to moderator');
      }

      // 12. Admin grants Moderator permission to post announcements
      console.log('\n📌 [Step 12] Admin grants Moderator permission to post announcements...');
      const resPerm = await fetch(`http://127.0.0.1:${PORT}/api/communities/${community._id}/members/${friendUser._id}/permissions`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ canPostAnnouncements: true }),
      });
      const dataPerm = await resPerm.json();
      console.log(`  Permission update status: ${resPerm.status}, canPostAnnouncements: ${dataPerm.data?.member?.canPostAnnouncements}`);
      if (resPerm.status !== 200 || dataPerm.data?.member?.canPostAnnouncements !== true) {
        throw new Error('Failed to grant announcement permissions to moderator');
      }

      // 13. Authorized Moderator now posts in Announcements group
      console.log('\n📌 [Step 13] Authorized Moderator posts in Announcements group...');
      const resModAnn = await fetch(`http://127.0.0.1:${PORT}/api/communities/${community._id}/posts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${friendToken}`,
        },
        body: JSON.stringify({
          groupType: 'announcement',
          content: '📢 Moderator announcement: Tomorrow morning meditation at 7 AM.',
        }),
      });
      const dataModAnn = await resModAnn.json();
      console.log(`  Moderator announcement status: ${resModAnn.status} (expected 201)`);
      if (resModAnn.status !== 201) {
        throw new Error(`Authorized moderator failed to post announcement: status ${resModAnn.status}`);
      }

      // 14. Invitations: Stranger is blocked (403), while accepted friend joins via HUD-XXXX-XXXX-XXXX invite code
      console.log('\n📌 [Step 14] Testing invite code access: Stranger blocked (403), accepted Friend joins...');
      const resStrangerInviteJoin = await fetch(`http://127.0.0.1:${PORT}/api/communities/invite/${community.inviteCode}/join`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${strangerToken}` },
      });
      console.log(`  Stranger join via invite status: ${resStrangerInviteJoin.status} (expected 403)`);
      if (resStrangerInviteJoin.status !== 403) {
        throw new Error(`Expected 403 blocking Stranger from joining via invite code, received ${resStrangerInviteJoin.status}`);
      }

      const resInviteJoin = await fetch(`http://127.0.0.1:${PORT}/api/communities/invite/${community.inviteCode}/join`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${secondFriendToken}` },
      });
      console.log(`  Accepted Friend join via invite status: ${resInviteJoin.status} (expected 200)`);
      if (resInviteJoin.status !== 200) {
        throw new Error(`Accepted Friend failed to join via invite code: status ${resInviteJoin.status}`);
      }

      // 15. Admin revokes invitation link and generates new code
      console.log('\n📌 [Step 15] Admin revokes invitation link...');
      const resRevoke = await fetch(`http://127.0.0.1:${PORT}/api/communities/${community._id}/invite-link/revoke`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerToken}` },
      });
      const dataRevoke = await resRevoke.json();
      const newCode = dataRevoke.data?.inviteCode;
      console.log(`  Revoke status: ${resRevoke.status}, old: ${community.inviteCode}, new: ${newCode}`);
      if (
        resRevoke.status !== 200 ||
        !newCode ||
        newCode === community.inviteCode ||
        !/^HUD-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(newCode)
      ) {
        throw new Error('Failed to revoke and regenerate HUD-XXXX-XXXX-XXXX invite code');
      }

      // 16. Discussions Permission Toggle: Admin pauses member discussions
      console.log('\n📌 [Step 16] Admin pauses member discussions (allowMemberDiscussions: false)...');
      await fetch(`http://127.0.0.1:${PORT}/api/communities/${community._id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ allowMemberDiscussions: false }),
      });

      // Regular member (secondFriendUser) tries to post in discussion while paused
      const resMemberPausedBlocked = await fetch(`http://127.0.0.1:${PORT}/api/communities/${community._id}/posts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${secondFriendToken}`,
        },
        body: JSON.stringify({
          groupType: 'discussion',
          content: 'Can I speak while discussions are paused?',
        }),
      });
      console.log(`  Regular member post while paused: status ${resMemberPausedBlocked.status} (expected 403 Forbidden)`);
      if (resMemberPausedBlocked.status !== 403) {
        throw new Error(`Regular member should receive 403 Forbidden when discussions are paused, received ${resMemberPausedBlocked.status}`);
      }

      // 17. Member mutes notifications for community
      console.log('\n📌 [Step 17] Member mutes notifications for community...');
      const resMute = await fetch(`http://127.0.0.1:${PORT}/api/communities/${community._id}/notifications`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${friendToken}`,
        },
        body: JSON.stringify({ isMuted: true }),
      });
      const dataMute = await resMute.json();
      console.log(`  Mute status: ${resMute.status}, isMuted: ${dataMute.data?.isMuted}`);
      if (resMute.status !== 200 || dataMute.data?.isMuted !== true) {
        throw new Error('Failed to toggle notifications mute');
      }

      console.log('\n================================================================');
      console.log('🎉 ALL 17 COMMUNITY MESSAGING TEST SCENARIOS PASSED CLEANLY!');
      console.log('================================================================\n');

      // Cleanup
      await CommunityPost.deleteMany({ community: community._id });
      await CommunityMember.deleteMany({ community: community._id });
      await Community.deleteOne({ _id: community._id });
      await FriendRequest.deleteMany({
        $or: [
          { sender: ownerUser._id },
          { receiver: ownerUser._id },
        ],
      });
      await User.deleteMany({
        _id: { $in: [ownerUser._id, friendUser._id, strangerUser._id, secondFriendUser._id] },
      });

      server.close(() => {
        process.exit(0);
      });
    } catch (err) {
      console.error('\n❌ [Community Messaging Test Suite Failure]:', err);
      server.close(() => {
        process.exit(1);
      });
    }
  });
};

runCommunityMessagingTests();

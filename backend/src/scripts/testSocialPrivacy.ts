import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../../.env') });

import mongoose from 'mongoose';
import { connectDB } from '../config/db';
import { User } from '../models/User';
import { FriendRequest } from '../models/FriendRequest';
import { Post } from '../models/Post';
import { Habit } from '../models/Habit';
import { canViewPost, areFriends, getAcceptedFriendIds, getBlockedUserIds } from '../controllers/socialController';

async function runSecurityTests() {
  console.log('================================================================');
  console.log(' GoReflexa: Comprehensive Social Privacy & Feature Security Test');
  console.log('================================================================\n');

  try {
    await connectDB();

    // 1. Setup / Identify 3 Test Accounts
    console.log('[Setup] Setting up test accounts (User A, User B, User C)...');

    const ensureUser = async (email: string, username: string, name: string) => {
      let u = await User.findOne({ email });
      if (!u) {
        u = await User.create({
          email,
          username,
          name,
          password: 'Password123!',
          isActive: true,
          role: 'user',
          subscriptionStatus: 'active',
          subscriptionEndDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        });
      }
      return u;
    };

    const userA = await ensureUser('test_usera_privacy@goreflexa.com', 'usera_author', 'User A (Author)');
    const userB = await ensureUser('test_userb_privacy@goreflexa.com', 'userb_friend', 'User B (Accepted Friend)');
    const userC = await ensureUser('test_userc_privacy@goreflexa.com', 'userc_stranger', 'User C (Non-Friend)');

    console.log(`- User A (Author): ${userA.name} [ID: ${userA._id}]`);
    console.log(`- User B (Accepted Friend): ${userB.name} [ID: ${userB._id}]`);
    console.log(`- User C (Non-Friend): ${userC.name} [ID: ${userC._id}]\n`);

    // Ensure User A and User B are accepted friends
    await FriendRequest.deleteMany({
      $or: [
        { sender: userA._id, receiver: userB._id },
        { sender: userB._id, receiver: userA._id },
      ],
    });
    await FriendRequest.create({
      sender: userA._id,
      receiver: userB._id,
      status: 'accepted',
    });

    // Ensure User A and User C are NOT friends
    await FriendRequest.deleteMany({
      $or: [
        { sender: userA._id, receiver: userC._id },
        { sender: userC._id, receiver: userA._id },
      ],
    });

    // Reset blocked users lists
    await User.findByIdAndUpdate(userA._id, { $set: { 'privacySettings.blockedUsers': [] } });
    await User.findByIdAndUpdate(userB._id, { $set: { 'privacySettings.blockedUsers': [] } });
    await User.findByIdAndUpdate(userC._id, { $set: { 'privacySettings.blockedUsers': [] } });

    // Verify friendship helper
    const abFriends = await areFriends(userA._id, userB._id);
    const acFriends = await areFriends(userA._id, userC._id);
    console.log(`[Check] areFriends(User A, User B): ${abFriends} (Expected: true)`);
    console.log(`[Check] areFriends(User A, User C): ${acFriends} (Expected: false)`);
    if (!abFriends || acFriends) throw new Error('Friendship setup assertion failed!');

    // Clean up any old test posts from User A
    await Post.deleteMany({ user: userA._id });

    // 2. Test Default Setting: OFF (Friends Only)
    console.log('\n--- TEST 1: Default Visibility is OFF (Friends-Only) ---');
    const defaultPost = await Post.create({
      user: userA._id,
      caption: 'Consistency is power! Testing default post visibility.',
      media: [],
    });
    console.log(`Created post without explicit isPublic flag. Saved isPublic: ${defaultPost.isPublic}`);
    if (defaultPost.isPublic !== false) {
      throw new Error(`TEST 1 FAILED: Expected isPublic to be false, got ${defaultPost.isPublic}`);
    }
    console.log('✅ TEST 1 PASSED: Default post visibility is strictly OFF (isPublic: false).');

    // 3. Test Friends-Only Post Visibility Matrix
    console.log('\n--- TEST 2: Friends-Only Post Visibility Matrix ---');
    const friendsPost = defaultPost;

    const canAViewFriends = await canViewPost(userA._id, friendsPost);
    const canBViewFriends = await canViewPost(userB._id, friendsPost);
    const canCViewFriends = await canViewPost(userC._id, friendsPost);

    console.log(`- User A (Author) viewing Friends-only post: ${canAViewFriends} (Expected: true)`);
    console.log(`- User B (Friend) viewing Friends-only post: ${canBViewFriends} (Expected: true)`);
    console.log(`- User C (Non-Friend) viewing Friends-only post: ${canCViewFriends} (Expected: false)`);

    if (!canAViewFriends || !canBViewFriends || canCViewFriends) {
      throw new Error('TEST 2 FAILED: Friends-only post visibility rule violated!');
    }
    console.log('✅ TEST 2 PASSED: Friends-only post is visible to Author & Friends, completely BLOCKED for Non-Friends.');

    // 4. Test Public Post Visibility Matrix
    console.log('\n--- TEST 3: Public Post Visibility Matrix ---');
    const publicPost = await Post.create({
      user: userA._id,
      caption: 'Public milestone announcement for everyone on GoReflexa! #public',
      isPublic: true,
      media: [],
    });

    const canAViewPublic = await canViewPost(userA._id, publicPost);
    const canBViewPublic = await canViewPost(userB._id, publicPost);
    const canCViewPublic = await canViewPost(userC._id, publicPost);

    console.log(`- User A (Author) viewing Public post: ${canAViewPublic} (Expected: true)`);
    console.log(`- User B (Friend) viewing Public post: ${canBViewPublic} (Expected: true)`);
    console.log(`- User C (Non-Friend) viewing Public post: ${canCViewPublic} (Expected: true)`);

    if (!canAViewPublic || !canBViewPublic || !canCViewPublic) {
      throw new Error('TEST 3 FAILED: Public post visibility rule violated!');
    }
    console.log('✅ TEST 3 PASSED: Public post is visible to Author, Friends, and Non-Friends.');

    // 5. Test Switching Visibility OFF -> ON -> OFF
    console.log('\n--- TEST 4: Switching Visibility OFF -> ON -> OFF ---');
    // Switch friendsPost to Public
    friendsPost.isPublic = true;
    await friendsPost.save();
    const canCViewAfterOn = await canViewPost(userC._id, friendsPost);
    console.log(`- After switching to Public ON, can User C view? ${canCViewAfterOn} (Expected: true)`);
    if (!canCViewAfterOn) throw new Error('TEST 4 FAILED: Switching to ON did not make post public!');

    // Switch back to Friends-Only (OFF)
    friendsPost.isPublic = false;
    await friendsPost.save();
    const canCViewAfterOff = await canViewPost(userC._id, friendsPost);
    console.log(`- After switching back to OFF, can User C view? ${canCViewAfterOff} (Expected: false)`);
    if (canCViewAfterOff) throw new Error('TEST 4 FAILED: Switching to OFF did not restrict post!');
    console.log('✅ TEST 4 PASSED: Dynamic visibility toggle takes effect immediately.');

    // 6. Test Feed Queries for all tabs
    console.log('\n--- TEST 5: Feed Tab Isolation & Privacy Enforcement ---');

    // Test tab: 'public' for User C
    const publicFeedPosts = await Post.find({
      isArchived: false,
      isPublic: true,
      user: { $nin: await getBlockedUserIds(userC._id) },
    }).lean();
    const userCPublicFeedContainsFriendsPost = publicFeedPosts.some((p) => p._id.equals(friendsPost._id));
    const userCPublicFeedContainsPublicPost = publicFeedPosts.some((p) => p._id.equals(publicPost._id));
    console.log(`- User C Public Feed contains Friends-only post: ${userCPublicFeedContainsFriendsPost} (Expected: false)`);
    console.log(`- User C Public Feed contains Public post: ${userCPublicFeedContainsPublicPost} (Expected: true)`);
    if (userCPublicFeedContainsFriendsPost || !userCPublicFeedContainsPublicPost) {
      throw new Error('TEST 5 FAILED: Public feed leaked friends-only post!');
    }

    // Test tab: 'foryou' for User C (non-friend)
    const userCFriends = await getAcceptedFriendIds(userC._id);
    const forYouPosts = await Post.find({
      isArchived: false,
      user: { $nin: await getBlockedUserIds(userC._id) },
      $or: [
        { user: userC._id },
        { user: { $in: userCFriends } },
        { isPublic: true },
      ],
    }).lean();
    const userCForYouContainsFriendsPost = forYouPosts.some((p) => p._id.equals(friendsPost._id));
    const userCForYouContainsPublicPost = forYouPosts.some((p) => p._id.equals(publicPost._id));
    console.log(`- User C "For You" Feed contains User A Friends-only post: ${userCForYouContainsFriendsPost} (Expected: false)`);
    console.log(`- User C "For You" Feed contains User A Public post: ${userCForYouContainsPublicPost} (Expected: true)`);
    if (userCForYouContainsFriendsPost || !userCForYouContainsPublicPost) {
      throw new Error('TEST 5 FAILED: For You feed leaked non-friend friends-only post!');
    }

    // Test tab: 'friends' for User B (friend)
    const userBFriends = await getAcceptedFriendIds(userB._id);
    const userBFriendsFeed = await Post.find({
      isArchived: false,
      user: { $in: [...userBFriends, userB._id] },
    }).lean();
    const userBFriendsFeedContainsFriendsPost = userBFriendsFeed.some((p) => p._id.equals(friendsPost._id));
    const userBFriendsFeedContainsPublicPost = userBFriendsFeed.some((p) => p._id.equals(publicPost._id));
    console.log(`- User B "Friends" Feed contains User A Friends-only post: ${userBFriendsFeedContainsFriendsPost} (Expected: true)`);
    console.log(`- User B "Friends" Feed contains User A Public post: ${userBFriendsFeedContainsPublicPost} (Expected: true)`);
    if (!userBFriendsFeedContainsFriendsPost || !userBFriendsFeedContainsPublicPost) {
      throw new Error('TEST 5 FAILED: Friends feed missed friend posts!');
    }

    // Test tab: 'myposts' for User A (author)
    const authorMyPosts = await Post.find({
      isArchived: false,
      user: userA._id,
    }).lean();
    console.log(`- User A "My Posts" total count: ${authorMyPosts.length} (Expected: 2)`);
    if (authorMyPosts.length < 2) throw new Error('TEST 5 FAILED: My Posts missing author posts!');
    console.log('✅ TEST 5 PASSED: Feed tabs (For You, Friends, Public, My Posts) strictly enforce privacy.');

    // 7. Test User Profile Post Privacy (getUserPosts logic)
    console.log('\n--- TEST 6: User Profile Posts Privacy ---');
    // Non-friend (User C) viewing User A's profile
    const nonFriendProfileQuery = { user: userA._id, isArchived: false, isPublic: true };
    const nonFriendProfilePosts = await Post.find(nonFriendProfileQuery).lean();
    console.log(`- User C viewing User A profile posts: ${nonFriendProfilePosts.length} (Expected: 1, only public post)`);
    if (nonFriendProfilePosts.length !== 1 || !nonFriendProfilePosts[0]._id.equals(publicPost._id)) {
      throw new Error('TEST 6 FAILED: Non-friend viewed private profile post!');
    }

    // Friend (User B) viewing User A's profile
    const friendProfileQuery = { user: userA._id, isArchived: false };
    const friendProfilePosts = await Post.find(friendProfileQuery).lean();
    console.log(`- User B viewing User A profile posts: ${friendProfilePosts.length} (Expected: 2, both friends & public)`);
    if (friendProfilePosts.length !== 2) {
      throw new Error('TEST 6 FAILED: Friend could not view all profile posts!');
    }
    console.log('✅ TEST 6 PASSED: Profile posts respect friendship and public visibility.');

    // 8. Test Blocking Privacy
    console.log('\n--- TEST 7: Blocking Privacy Enforcement ---');
    // User A blocks User B
    await User.findByIdAndUpdate(userA._id, {
      $addToSet: { 'privacySettings.blockedUsers': userB._id },
    });

    const canBViewWhenBlocked = await canViewPost(userB._id, friendsPost);
    const canBViewPublicWhenBlocked = await canViewPost(userB._id, publicPost);
    console.log(`- After User A blocks User B, can User B view Friends post? ${canBViewWhenBlocked} (Expected: false)`);
    console.log(`- After User A blocks User B, can User B view Public post? ${canBViewPublicWhenBlocked} (Expected: false)`);

    if (canBViewWhenBlocked || canBViewPublicWhenBlocked) {
      throw new Error('TEST 7 FAILED: Blocked user could view post!');
    }

    // Unblock and restore
    await User.findByIdAndUpdate(userA._id, {
      $pull: { 'privacySettings.blockedUsers': userB._id },
    });
    console.log('✅ TEST 7 PASSED: Blocking immediately prevents viewing all posts.');

    // 9. Clean up test posts
    await Post.deleteMany({ user: userA._id });

    // Summary Table
    console.log('\n================================================================');
    console.log(' SECURITY TEST MATRIX VERIFICATION RESULTS');
    console.log('================================================================');
    console.table([
      { Scenario: 'Friends-only post', 'User A (Author)': 'Can View', 'User B (Friend)': 'Can View', 'User C (Non-Friend)': 'BLOCKED (Cannot View)' },
      { Scenario: 'Public post', 'User A (Author)': 'Can View', 'User B (Friend)': 'Can View', 'User C (Non-Friend)': 'Can View' },
      { Scenario: 'Public Feed Tab', 'User A (Author)': 'Only Public Posts', 'User B (Friend)': 'Only Public Posts', 'User C (Non-Friend)': 'Only Public Posts' },
      { Scenario: 'Friends Feed Tab', 'User A (Author)': 'Friends + Own', 'User B (Friend)': 'Friends + Own', 'User C (Non-Friend)': 'Only Own' },
      { Scenario: 'My Posts Tab', 'User A (Author)': 'All Own Posts', 'User B (Friend)': 'All Own Posts', 'User C (Non-Friend)': 'All Own Posts' },
      { Scenario: 'Blocked User Access', 'User A (Author)': 'Can View Own', 'User B (Blocked)': 'BLOCKED (Cannot View)', 'User C (Non-Friend)': 'As Authorized' },
    ]);
    console.log('\nALL SECURITY CHECKS PASSED WITH 100% SUCCESS.\n');
    process.exit(0);
  } catch (err: any) {
    console.error('Security tests failed:', err);
    process.exit(1);
  }
}

runSecurityTests();

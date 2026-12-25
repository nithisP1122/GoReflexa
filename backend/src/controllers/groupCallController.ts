import crypto from 'crypto';
import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { GroupCall } from '../models/GroupCall';
import { User } from '../models/User';
import { FriendRequest } from '../models/FriendRequest';
import { CommunityMember } from '../models/CommunityMember';
import { Community } from '../models/Community';
import { realtimeEngine } from '../utils/realtimeEngine';
import { sendPushToUser } from '../utils/pushService';
import { dispatchNotification } from '../utils/notificationDispatcher';
import { sendSuccess, sendError } from '../utils/responseHandler';

const STALE_GROUP_CALL_MS = 4 * 60 * 60 * 1000; // 4 hours max active room
const MAX_SIGNALS_STORED = 400;

const getAcceptedFriendIdSet = async (userId: string | mongoose.Types.ObjectId): Promise<Set<string>> => {
  const rows = await FriendRequest.find({
    status: 'accepted',
    $or: [{ sender: userId }, { receiver: userId }],
  })
    .select('sender receiver')
    .lean();
  const set = new Set<string>();
  for (const r of rows) {
    const other = r.sender.toString() === userId.toString() ? r.receiver.toString() : r.sender.toString();
    set.add(other);
  }
  return set;
};

const serializeParticipants = (participants: any[]) =>
  (participants || []).map((p) => ({
    userId: p.user?.toString ? p.user.toString() : String(p.user),
    name: p.name || 'GoReflexa User',
    username: p.username || '',
    avatar: p.avatar || '',
    status: p.status,
    isMuted: Boolean(p.isMuted),
    isVideoOff: Boolean(p.isVideoOff),
    joinedAt: p.joinedAt || null,
    leftAt: p.leftAt || null,
  }));

// POST /api/calls/group/start - Start a multi-participant (3+) audio or video group call
export const startGroupCall = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const host = req.user!;
    const hostIdStr = host._id.toString();
    const {
      participantIds = [],
      communityId,
      callType = 'video',
      title,
    } = req.body || {};

    if (!['voice', 'video'].includes(callType)) {
      sendError(res, 'Call type must be voice or video', 400);
      return;
    }

    let resolvedTitle = typeof title === 'string' && title.trim() ? title.trim().slice(0, 120) : '';
    let resolvedCommunityId: mongoose.Types.ObjectId | null = null;
    const candidateIdSet = new Set<string>();

    if (communityId && mongoose.Types.ObjectId.isValid(communityId)) {
      const community = await Community.findById(communityId).select('_id name').lean();
      if (!community) {
        sendError(res, 'Huddle not found', 404);
        return;
      }
      const isMember = await CommunityMember.exists({
        community: community._id,
        user: host._id,
        status: 'active',
      });
      if (!isMember) {
        sendError(res, 'Only Huddle members can start a Huddle group call', 403);
        return;
      }
      resolvedCommunityId = community._id as mongoose.Types.ObjectId;
      if (!resolvedTitle) {
        resolvedTitle = `${community.name} Group ${callType === 'video' ? 'Video' : 'Audio'} Call`;
      }

      const members = await CommunityMember.find({
        community: community._id,
        status: 'active',
      })
        .select('user')
        .lean();
      for (const m of members) {
        const uid = m.user.toString();
        if (uid !== hostIdStr) candidateIdSet.add(uid);
      }
    }

    if (Array.isArray(participantIds) && participantIds.length > 0) {
      const acceptedFriends = await getAcceptedFriendIdSet(host._id);
      for (const rawId of participantIds) {
        const idStr = String(rawId || '').trim();
        if (!idStr || idStr === hostIdStr || !mongoose.Types.ObjectId.isValid(idStr)) continue;
        if (acceptedFriends.has(idStr) || candidateIdSet.has(idStr)) {
          candidateIdSet.add(idStr);
        }
      }
    }

    const inviteeIds = Array.from(candidateIdSet);
    if (inviteeIds.length === 0) {
      sendError(res, 'Select at least one accepted friend or Huddle member to start a group call', 400);
      return;
    }

    const inviteeUsers = await User.find({
      _id: { $in: inviteeIds },
      isActive: true,
    })
      .select('_id name username avatar notificationSettings privacySettings')
      .lean();

    const blockedByHost = new Set(
      (host.privacySettings?.blockedUsers || []).map((id: any) => id.toString())
    );
    const eligibleInvitees = inviteeUsers.filter((u: any) => {
      const uid = u._id.toString();
      if (blockedByHost.has(uid)) return false;
      const blockedHost = (u.privacySettings?.blockedUsers || []).some(
        (id: any) => id.toString() === hostIdStr
      );
      return !blockedHost;
    });

    if (eligibleInvitees.length === 0) {
      sendError(res, 'No eligible participants available for this group call', 400);
      return;
    }

    if (!resolvedTitle) {
      const names = [host.name, ...eligibleInvitees.slice(0, 2).map((u: any) => u.name)].join(', ');
      resolvedTitle = eligibleInvitees.length > 2 ? `${names} +${eligibleInvitees.length - 2}` : names;
    }

    const roomId = `grp_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date();

    const participants = [
      {
        user: host._id,
        name: host.name,
        username: host.username,
        avatar: host.avatar || '',
        status: 'joined' as const,
        isMuted: false,
        isVideoOff: callType !== 'video',
        joinedAt: now,
        lastSeenAt: now,
      },
      ...eligibleInvitees.map((u: any) => ({
        user: u._id,
        name: u.name,
        username: u.username,
        avatar: u.avatar || '',
        status: 'invited' as const,
        isMuted: false,
        isVideoOff: callType !== 'video',
        lastSeenAt: now,
      })),
    ];

    const allInvitedObjectIds = [host._id, ...eligibleInvitees.map((u: any) => u._id)];

    const groupCall = await GroupCall.create({
      roomId,
      title: resolvedTitle,
      community: resolvedCommunityId,
      host: host._id,
      callType,
      status: 'active',
      invitedUsers: allInvitedObjectIds,
      participants,
      signals: [],
      startedAt: now,
    });

    const payload = {
      roomId: groupCall.roomId,
      title: groupCall.title,
      callType: groupCall.callType,
      communityId: resolvedCommunityId ? resolvedCommunityId.toString() : null,
      host: {
        _id: hostIdStr,
        name: host.name,
        username: host.username,
        avatar: host.avatar || '',
      },
      participants: serializeParticipants(groupCall.participants),
    };

    const callPrefKey = callType === 'video' ? 'videoCalls' : 'voiceCalls';
    const notifTitle = `Incoming Group ${callType === 'video' ? 'Video' : 'Audio'} Call`;
    const notifBody = `${host.name} invited you to ${groupCall.title}`;

    await Promise.all(
      eligibleInvitees.map(async (u: any) => {
        const uid = u._id.toString();
        realtimeEngine.sendToUser(uid, 'group_call_incoming', payload);

        await dispatchNotification({
          userId: u._id,
          senderId: host._id,
          title: notifTitle,
          message: notifBody,
          type: callType === 'video' ? 'video_call' : 'voice_call',
          url: `/messages?groupRoomId=${groupCall.roomId}&action=join`,
          metadata: {
            roomId: groupCall.roomId,
            callType,
            callerId: hostIdStr,
            callerName: host.name,
            callerAvatar: host.avatar || '',
            isGroupCall: true,
          },
          dedupeKey: `grp-call-in-${groupCall.roomId}-${uid}`,
          skipPush: true,
        }).catch(() => {});

        const allowPush = u.notificationSettings ? u.notificationSettings[callPrefKey] !== false : true;
        if (allowPush) {
          const inviteeRingtoneId =
            callType === 'video'
              ? u.notificationSettings?.videoCallRingtone || 'cherry_bloom'
              : u.notificationSettings?.audioCallRingtone || 'reflexa_pulse';
          const inviteeRingtoneVol =
            typeof u.notificationSettings?.ringtoneVolume === 'number'
              ? u.notificationSettings.ringtoneVolume
              : 0.85;
          const inviteeRingtoneVibrate = u.notificationSettings?.ringtoneVibrate !== false;

          await sendPushToUser(uid, {
            title: notifTitle,
            body: notifBody,
            icon: host.avatar || '/icon-192.png',
            image: host.avatar || undefined,
            tag: `group-call-${groupCall.roomId}`,
            requireInteraction: true,
            channelId: callType === 'video' ? 'goreflexa_video_calls_v3' : 'goreflexa_voice_calls_v3',
            sound: inviteeRingtoneId,
            actions: [
              { action: 'answer', title: 'Join' },
              { action: 'reject', title: 'Decline' },
            ],
            data: {
              url: `/messages?groupRoomId=${groupCall.roomId}&action=join`,
              roomId: groupCall.roomId,
              callId: groupCall.roomId,
              callType,
              type: 'incoming_call',
              notificationType: 'incoming_call',
              ringtoneId: inviteeRingtoneId,
              ringtoneVolume: String(inviteeRingtoneVol),
              ringtoneVibrate: String(inviteeRingtoneVibrate),
              isGroupCall: 'true',
              callerId: hostIdStr,
              callerName: host.name,
              callerAvatar: host.avatar || '',
              recipientId: uid,
            },
          }).catch(() => {});
        }
      })
    );

    sendSuccess(res, 'Group call started', payload, 201);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to start group call', 500);
  }
};

// GET /api/calls/group/active - Active or ringing group calls for current user
export const getActiveGroupCalls = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const cutoff = new Date(Date.now() - STALE_GROUP_CALL_MS);

    const calls = await GroupCall.find({
      status: 'active',
      invitedUsers: userId,
      startedAt: { $gte: cutoff },
    })
      .populate('host', 'name username avatar')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean();

    const active = calls
      .filter((c: any) => {
        const me = (c.participants || []).find((p: any) => p.user.toString() === userId.toString());
        return me && (me.status === 'invited' || me.status === 'joined');
      })
      .map((c: any) => ({
        roomId: c.roomId,
        title: c.title,
        callType: c.callType,
        communityId: c.community ? c.community.toString() : null,
        host: c.host
          ? {
              _id: c.host._id.toString(),
              name: c.host.name,
              username: c.host.username,
              avatar: c.host.avatar || '',
            }
          : null,
        participants: serializeParticipants(c.participants),
        startedAt: c.startedAt,
      }));

    sendSuccess(res, 'Active group calls retrieved', { groupCalls: active });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch active group calls', 500);
  }
};

// POST /api/calls/group/:roomId/join - Join an active group call
export const joinGroupCall = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    const userIdStr = user._id.toString();
    const roomId = String(req.params.roomId || '').trim();

    const groupCall = await GroupCall.findOne({ roomId });
    if (!groupCall) {
      sendError(res, 'Group call not found', 404);
      return;
    }
    if (groupCall.status !== 'active') {
      sendError(res, 'This group call has already ended', 409);
      return;
    }

    const isInvited = groupCall.invitedUsers.some((id) => id.toString() === userIdStr);
    let isAuthorized = isInvited;

    if (!isAuthorized && groupCall.community) {
      const member = await CommunityMember.exists({
        community: groupCall.community,
        user: user._id,
        status: 'active',
      });
      if (member) {
        isAuthorized = true;
        groupCall.invitedUsers.push(user._id);
      }
    }

    if (!isAuthorized) {
      sendError(res, 'You are not invited to this group call', 403);
      return;
    }

    const now = new Date();
    const existing = groupCall.participants.find((p) => p.user.toString() === userIdStr);
    if (existing) {
      existing.status = 'joined';
      existing.joinedAt = now;
      existing.leftAt = undefined;
      existing.lastSeenAt = now;
      existing.isVideoOff = groupCall.callType !== 'video';
    } else {
      groupCall.participants.push({
        user: user._id,
        name: user.name,
        username: user.username,
        avatar: user.avatar || '',
        status: 'joined',
        isMuted: false,
        isVideoOff: groupCall.callType !== 'video',
        joinedAt: now,
        lastSeenAt: now,
      });
    }

    await groupCall.save();

    const serialized = serializeParticipants(groupCall.participants);
    for (const p of groupCall.participants) {
      const pid = p.user.toString();
      if (pid !== userIdStr && p.status === 'joined') {
        realtimeEngine.sendToUser(pid, 'group_call_participant_joined', {
          roomId: groupCall.roomId,
          userId: userIdStr,
          participants: serialized,
        });
      }
    }

    const hostUser = await User.findById(groupCall.host).select('_id name username avatar').lean();

    sendSuccess(res, 'Joined group call', {
      roomId: groupCall.roomId,
      title: groupCall.title,
      callType: groupCall.callType,
      status: groupCall.status,
      host: hostUser
        ? {
            _id: hostUser._id.toString(),
            name: hostUser.name,
            username: hostUser.username,
            avatar: hostUser.avatar || '',
          }
        : { _id: groupCall.host.toString(), name: 'Host', username: '', avatar: '' },
      participants: serialized,
      serverTime: now.toISOString(),
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to join group call', 500);
  }
};

// POST /api/calls/group/:roomId/decline - Decline an incoming group call invite
export const declineGroupCall = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userIdStr = req.user!._id.toString();
    const roomId = String(req.params.roomId || '').trim();
    const groupCall = await GroupCall.findOne({ roomId });
    if (!groupCall) {
      sendError(res, 'Group call not found', 404);
      return;
    }

    const participant = groupCall.participants.find((p) => p.user.toString() === userIdStr);
    if (participant && participant.status === 'invited') {
      participant.status = 'declined';
      participant.leftAt = new Date();
      await groupCall.save();
    }

    const serialized = serializeParticipants(groupCall.participants);
    for (const p of groupCall.participants) {
      const pid = p.user.toString();
      if (pid !== userIdStr && p.status === 'joined') {
        realtimeEngine.sendToUser(pid, 'group_call_updated', {
          roomId: groupCall.roomId,
          participants: serialized,
        });
      }
    }

    sendSuccess(res, 'Group call declined', { roomId: groupCall.roomId });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to decline group call', 500);
  }
};

// POST /api/calls/group/:roomId/signal - Store & forward peer-to-peer WebRTC mesh signal (offer/answer/ice)
export const sendGroupCallSignal = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const userIdStr = userId.toString();
    const roomId = String(req.params.roomId || '').trim();
    const { targetUserId, type, payload } = req.body || {};

    if (!targetUserId || !mongoose.Types.ObjectId.isValid(targetUserId)) {
      sendError(res, 'Valid targetUserId is required', 400);
      return;
    }
    if (!['offer', 'answer', 'ice'].includes(type) || !payload) {
      sendError(res, 'Valid signal type (offer|answer|ice) and payload are required', 400);
      return;
    }

    const groupCall = await GroupCall.findOne({ roomId, status: 'active' });
    if (!groupCall) {
      sendError(res, 'Active group call not found', 404);
      return;
    }

    const isJoined = groupCall.participants.some(
      (p) => p.user.toString() === userIdStr && p.status === 'joined'
    );
    if (!isJoined) {
      sendError(res, 'You must join the group call before signaling', 403);
      return;
    }

    const signalDoc = {
      from: userId,
      to: new mongoose.Types.ObjectId(targetUserId),
      type,
      payload,
      createdAt: new Date(),
    };

    const updated = await GroupCall.findOneAndUpdate(
      { roomId, status: 'active' },
      {
        $push: {
          signals: {
            $each: [signalDoc],
            $slice: -MAX_SIGNALS_STORED,
          },
        },
      },
      { new: true }
    ).select('signals');

    const savedSignal = updated?.signals?.[updated.signals.length - 1];
    const signalId = savedSignal?._id?.toString() || `${Date.now()}`;

    realtimeEngine.sendToUser(targetUserId, 'group_call_signal', {
      roomId,
      signalId,
      from: userIdStr,
      to: targetUserId,
      type,
      payload,
      createdAt: signalDoc.createdAt.toISOString(),
    });

    sendSuccess(res, 'Group call signal dispatched', { signalId });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to send group call signal', 500);
  }
};

// GET /api/calls/group/:roomId/state - Poll room state, participant statuses & pending WebRTC signals for current user
export const getGroupCallState = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userIdStr = req.user!._id.toString();
    const roomId = String(req.params.roomId || '').trim();
    const sinceRaw = typeof req.query.since === 'string' ? req.query.since.trim() : '';
    const sinceDate = sinceRaw ? new Date(sinceRaw) : null;
    const validSince = sinceDate && !isNaN(sinceDate.getTime()) ? sinceDate : null;

    const groupCall = await GroupCall.findOne({ roomId }).lean();
    if (!groupCall) {
      sendError(res, 'Group call not found', 404);
      return;
    }

    const isInvited = (groupCall.invitedUsers || []).some((id: any) => id.toString() === userIdStr);
    if (!isInvited) {
      sendError(res, 'Unauthorized to inspect this group call', 403);
      return;
    }

    // Update lastSeenAt asynchronously for joined participant
    GroupCall.updateOne(
      { roomId, 'participants.user': req.user!._id },
      { $set: { 'participants.$.lastSeenAt': new Date() } }
    ).catch(() => {});

    const mySignals = (groupCall.signals || [])
      .filter((s: any) => {
        if (s.to.toString() !== userIdStr) return false;
        if (validSince && new Date(s.createdAt).getTime() < validSince.getTime() - 3000) return false;
        return true;
      })
      .map((s: any) => ({
        signalId: s._id?.toString() || '',
        from: s.from.toString(),
        to: s.to.toString(),
        type: s.type,
        payload: s.payload,
        createdAt: new Date(s.createdAt).toISOString(),
      }));

    sendSuccess(res, 'Group call state retrieved', {
      roomId: groupCall.roomId,
      title: groupCall.title,
      callType: groupCall.callType,
      status: groupCall.status,
      hostId: groupCall.host.toString(),
      participants: serializeParticipants(groupCall.participants),
      signals: mySignals,
      serverTime: new Date().toISOString(),
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to get group call state', 500);
  }
};

// PATCH /api/calls/group/:roomId/media-state - Sync participant mute/camera state
export const updateGroupCallMediaState = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const userIdStr = req.user!._id.toString();
    const roomId = String(req.params.roomId || '').trim();
    const { isMuted, isVideoOff } = req.body || {};

    const updateFields: Record<string, any> = {
      'participants.$.lastSeenAt': new Date(),
    };
    if (typeof isMuted === 'boolean') updateFields['participants.$.isMuted'] = isMuted;
    if (typeof isVideoOff === 'boolean') updateFields['participants.$.isVideoOff'] = isVideoOff;

    const groupCall = await GroupCall.findOneAndUpdate(
      { roomId, status: 'active', 'participants.user': req.user!._id },
      { $set: updateFields },
      { new: true }
    );

    if (!groupCall) {
      sendError(res, 'Active group call not found', 404);
      return;
    }

    const serialized = serializeParticipants(groupCall.participants);
    for (const p of groupCall.participants) {
      const pid = p.user.toString();
      if (pid !== userIdStr && p.status === 'joined') {
        realtimeEngine.sendToUser(pid, 'group_call_updated', {
          roomId,
          participants: serialized,
        });
      }
    }

    sendSuccess(res, 'Media state updated', { participants: serialized });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update media state', 500);
  }
};

// POST /api/calls/group/:roomId/leave - Leave or end group call
export const leaveGroupCall = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userIdStr = req.user!._id.toString();
    const roomId = String(req.params.roomId || '').trim();
    const { endForAll = false } = req.body || {};

    const groupCall = await GroupCall.findOne({ roomId });
    if (!groupCall) {
      sendError(res, 'Group call not found', 404);
      return;
    }

    const now = new Date();
    const isHost = groupCall.host.toString() === userIdStr;

    if (endForAll && isHost) {
      groupCall.status = 'ended';
      groupCall.endedAt = now;
      for (const p of groupCall.participants) {
        if (p.status === 'joined' || p.status === 'invited') {
          p.status = 'left';
          p.leftAt = now;
        }
      }
    } else {
      const me = groupCall.participants.find((p) => p.user.toString() === userIdStr);
      if (me) {
        me.status = 'left';
        me.leftAt = now;
      }
      const remainingJoined = groupCall.participants.filter((p) => p.status === 'joined').length;
      if (remainingJoined === 0) {
        groupCall.status = 'ended';
        groupCall.endedAt = now;
      }
    }

    await groupCall.save();

    const serialized = serializeParticipants(groupCall.participants);
    for (const p of groupCall.participants) {
      const pid = p.user.toString();
      if (pid === userIdStr) continue;
      if (groupCall.status === 'ended') {
        realtimeEngine.sendToUser(pid, 'group_call_ended', {
          roomId,
          endedBy: userIdStr,
        });
        // Dismiss any active native Android ringing notification immediately
        sendPushToUser(pid, {
          title: 'Group Call Ended',
          body: 'The group call has ended.',
          tag: `group-call-${roomId}`,
          channelId: 'goreflexa_missed_calls_v2',
          data: {
            roomId,
            callId: roomId,
            type: 'call_cancelled',
            notificationType: 'call_cancelled',
            isGroupCall: 'true',
          },
        }).catch(() => {});
      } else {
        realtimeEngine.sendToUser(pid, 'group_call_participant_left', {
          roomId,
          userId: userIdStr,
          participants: serialized,
        });
      }
    }

    sendSuccess(res, groupCall.status === 'ended' ? 'Group call ended' : 'Left group call', {
      roomId,
      status: groupCall.status,
      participants: serialized,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to leave group call', 500);
  }
};

// POST /api/calls/group/:roomId/invite - Invite an accepted friend into an active group call
export const inviteToGroupCall = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const inviter = req.user!;
    const inviterIdStr = inviter._id.toString();
    const roomId = String(req.params.roomId || '').trim();
    const { targetUserId } = req.body || {};

    if (!targetUserId || !mongoose.Types.ObjectId.isValid(targetUserId)) {
      sendError(res, 'Valid targetUserId is required', 400);
      return;
    }

    const groupCall = await GroupCall.findOne({ roomId, status: 'active' });
    if (!groupCall) {
      sendError(res, 'Active group call not found', 404);
      return;
    }

    const inviterJoined = groupCall.participants.some(
      (p) => p.user.toString() === inviterIdStr && p.status === 'joined'
    );
    if (!inviterJoined) {
      sendError(res, 'Only active participants can invite others', 403);
      return;
    }

    // Strictly enforce accepted friendship
    const acceptedFriends = await getAcceptedFriendIdSet(inviter._id);
    if (!acceptedFriends.has(String(targetUserId))) {
      sendError(res, 'You can only invite accepted friends to a call', 403);
      return;
    }

    const targetUser = await User.findOne({ _id: targetUserId, isActive: true })
      .select('_id name username avatar notificationSettings privacySettings')
      .lean();
    if (!targetUser) {
      sendError(res, 'User not found or unavailable', 404);
      return;
    }

    const inviterBlocked = (inviter.privacySettings?.blockedUsers || []).some(
      (b: any) => b.toString() === String(targetUserId)
    );
    const targetBlocked = (targetUser.privacySettings?.blockedUsers || []).some(
      (b: any) => b.toString() === inviterIdStr
    );
    if (inviterBlocked || targetBlocked) {
      sendError(res, 'Cannot invite this user', 403);
      return;
    }

    if (!groupCall.invitedUsers.some((id) => id.toString() === String(targetUserId))) {
      groupCall.invitedUsers.push(new mongoose.Types.ObjectId(targetUserId));
    }

    const existingParticipant = groupCall.participants.find(
      (p) => p.user.toString() === String(targetUserId)
    );
    if (existingParticipant) {
      if (existingParticipant.status !== 'joined') {
        existingParticipant.status = 'invited';
        existingParticipant.leftAt = undefined;
      }
    } else {
      groupCall.participants.push({
        user: new mongoose.Types.ObjectId(targetUserId),
        name: targetUser.name,
        username: targetUser.username,
        avatar: targetUser.avatar || '',
        status: 'invited',
        isMuted: false,
        isVideoOff: groupCall.callType !== 'video',
        lastSeenAt: new Date(),
      });
    }

    await groupCall.save();

    const serialized = serializeParticipants(groupCall.participants);
    const payload = {
      roomId: groupCall.roomId,
      title: groupCall.title,
      callType: groupCall.callType,
      communityId: groupCall.community ? groupCall.community.toString() : null,
      host: {
        _id: inviterIdStr,
        name: inviter.name,
        username: inviter.username,
        avatar: inviter.avatar || '',
      },
      participants: serialized,
    };

    realtimeEngine.sendToUser(String(targetUserId), 'group_call_incoming', payload);
    for (const p of groupCall.participants) {
      const pid = p.user.toString();
      if (pid !== String(targetUserId) && p.status === 'joined') {
        realtimeEngine.sendToUser(pid, 'group_call_updated', {
          roomId: groupCall.roomId,
          participants: serialized,
        });
      }
    }

    const callPrefKey = groupCall.callType === 'video' ? 'videoCalls' : 'voiceCalls';
    const allowPush = targetUser.notificationSettings
      ? (targetUser.notificationSettings as any)[callPrefKey] !== false
      : true;
    if (allowPush) {
      const ringtoneId =
        groupCall.callType === 'video'
          ? (targetUser.notificationSettings as any)?.videoCallRingtone || 'cherry_bloom'
          : (targetUser.notificationSettings as any)?.audioCallRingtone || 'reflexa_pulse';
      const ringtoneVolume =
        typeof (targetUser.notificationSettings as any)?.ringtoneVolume === 'number'
          ? (targetUser.notificationSettings as any).ringtoneVolume
          : 0.85;
      const ringtoneVibrate = (targetUser.notificationSettings as any)?.ringtoneVibrate !== false;

      sendPushToUser(String(targetUserId), {
        title: `Incoming Group ${groupCall.callType === 'video' ? 'Video' : 'Audio'} Call`,
        body: `${inviter.name} added you to ${groupCall.title}`,
        icon: inviter.avatar || '/icon-192.png',
        image: inviter.avatar || undefined,
        tag: `group-call-${groupCall.roomId}`,
        requireInteraction: true,
        channelId:
          groupCall.callType === 'video' ? 'goreflexa_video_calls_v3' : 'goreflexa_voice_calls_v3',
        sound: ringtoneId,
        actions: [
          { action: 'answer', title: 'Join' },
          { action: 'reject', title: 'Decline' },
        ],
        data: {
          url: `/messages?groupRoomId=${groupCall.roomId}&action=join`,
          roomId: groupCall.roomId,
          callId: groupCall.roomId,
          callType: groupCall.callType,
          type: 'incoming_call',
          notificationType: 'incoming_call',
          callerId: inviterIdStr,
          callerName: inviter.name,
          callerAvatar: inviter.avatar || '',
          ringtoneId,
          ringtoneVolume: String(ringtoneVolume),
          ringtoneVibrate: String(ringtoneVibrate),
          isGroupCall: 'true',
          fullScreenIntent: 'true',
          recipientId: String(targetUserId),
        },
      }).catch(() => {});
    }

    sendSuccess(res, 'Friend invited to group call', {
      roomId: groupCall.roomId,
      participants: serialized,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to invite participant', 500);
  }
};

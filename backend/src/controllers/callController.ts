import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { CallLog } from '../models/CallLog';
import { GroupCall } from '../models/GroupCall';
import { User } from '../models/User';
import { FriendRequest } from '../models/FriendRequest';
import { realtimeEngine } from '../utils/realtimeEngine';
import { sendSuccess, sendError } from '../utils/responseHandler';
import { sendPushToUser } from '../utils/pushService';
import { dispatchNotification } from '../utils/notificationDispatcher';

const STALE_RINGING_MS = 90 * 1000; // Auto-expire unanswered ringing calls after 90s
const STALE_ACTIVE_MS = 3 * 60 * 60 * 1000; // 3 hours max call lock
const STALE_GROUP_CALL_MS = 4 * 60 * 60 * 1000; // 4 hours max active group room

const areAcceptedFriends = async (
  userA: string | mongoose.Types.ObjectId,
  userB: string | mongoose.Types.ObjectId
): Promise<boolean> => {
  const match = await FriendRequest.exists({
    status: 'accepted',
    $or: [
      { sender: userA, receiver: userB },
      { sender: userB, receiver: userA },
    ],
  });
  return !!match;
};

// GET /api/calls/ice-config - Securely provide STUN & TURN ICE servers from backend env (never expose secrets in frontend source)
export const getIceConfig = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' },
    ];

    // Optional server-configured TURN server(s) via env vars
    const turnUrlsRaw = process.env.TURN_URLS || process.env.TURN_URL;
    const turnUsername = process.env.TURN_USERNAME;
    const turnCredential = process.env.TURN_CREDENTIAL || process.env.TURN_PASSWORD;

    if (turnUrlsRaw && !turnUrlsRaw.toLowerCase().startsWith('your_')) {
      const urls = turnUrlsRaw
        .split(',')
        .map((u) => u.trim())
        .filter(Boolean);
      if (urls.length > 0) {
        const entry: any = { urls: urls.length === 1 ? urls[0] : urls };
        if (turnUsername && turnCredential) {
          entry.username = turnUsername;
          entry.credential = turnCredential;
        }
        iceServers.push(entry);
      }
    }

    sendSuccess(res, 'ICE configuration retrieved', { iceServers });
  } catch (error: any) {
    sendError(res, error.message || 'Error retrieving ICE configuration', 500);
  }
};

// POST /api/calls/initiate - Initiate an audio or video call
export const initiateCall = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const caller = req.user!;
    const { receiverId, callType, offer } = req.body;

    if (!receiverId || !mongoose.Types.ObjectId.isValid(receiverId)) {
      sendError(res, 'Invalid receiver ID', 400);
      return;
    }

    if (caller._id.toString() === receiverId) {
      sendError(res, 'Cannot call yourself', 400);
      return;
    }

    if (!['voice', 'video'].includes(callType)) {
      sendError(res, 'Call type must be voice or video', 400);
      return;
    }

    if (!offer || !offer.sdp || !offer.type) {
      sendError(res, 'Valid WebRTC SDP offer is required', 400);
      return;
    }

    const receiver = await User.findById(receiverId);
    if (!receiver || !receiver.isActive) {
      sendError(res, 'User is unavailable', 404);
      return;
    }

    // Check blocking in either direction
    const receiverBlockedCaller = (receiver.privacySettings?.blockedUsers || []).some(
      (bId) => bId.toString() === caller._id.toString()
    );
    const callerBlockedReceiver = (caller.privacySettings?.blockedUsers || []).some(
      (bId) => bId.toString() === receiver._id.toString()
    );
    if (receiverBlockedCaller || callerBlockedReceiver) {
      sendError(res, 'User cannot be reached', 403);
      return;
    }

    // Strictly require accepted friendship to initiate audio/video calls
    const friends = await areAcceptedFriends(caller._id, receiver._id);
    if (!friends) {
      sendError(res, 'You can only call accepted friends', 403);
      return;
    }

    // Expire any stale ringing calls older than 90s
    await CallLog.updateMany(
      {
        status: 'ringing',
        createdAt: { $lt: new Date(Date.now() - STALE_RINGING_MS) },
      },
      { $set: { status: 'missed', endedAt: new Date() } }
    );

    // Check if receiver is already on another active call (busy)
    const activeReceiverCall = await CallLog.findOne({
      $or: [{ caller: receiver._id }, { receiver: receiver._id }],
      status: { $in: ['ringing', 'connected'] },
      createdAt: { $gte: new Date(Date.now() - STALE_ACTIVE_MS) },
    });

    if (activeReceiverCall) {
      const busyLog = await CallLog.create({
        caller: caller._id,
        receiver: receiver._id,
        callType,
        status: 'busy',
        startedAt: new Date(),
        endedAt: new Date(),
      });
      sendSuccess(res, 'User is currently busy on another call', {
        callId: busyLog._id,
        isBusy: true,
        isReceiverOnline: realtimeEngine.isUserOnline(receiverId),
      });
      return;
    }

    // Create call record in ringing state with SDP offer stored for reliability
    const callLog = await CallLog.create({
      caller: caller._id,
      receiver: receiver._id,
      callType,
      status: 'ringing',
      offer,
      iceCandidates: [],
      startedAt: new Date(),
    });

    // Send real-time incoming call event to receiver
    const dispatched = realtimeEngine.sendToUser(receiverId, 'call_incoming', {
      callId: callLog._id.toString(),
      callType,
      offer,
      caller: {
        _id: caller._id.toString(),
        name: caller.name,
        username: caller.username,
        avatar: caller.avatar || '',
      },
    });

    // Persistent + realtime in-app notification for incoming call
    const notifTitle = callType === 'video' ? 'Incoming Video Call' : 'Incoming Voice Call';
    const notifMsg =
      callType === 'video'
        ? `${caller.name} is starting a video call.`
        : `${caller.name} is calling you.`;
    await dispatchNotification({
      userId: receiver._id,
      senderId: caller._id,
      title: notifTitle,
      message: notifMsg,
      type: callType === 'video' ? 'video_call' : 'voice_call',
      url: `/messages?user=${caller._id.toString()}`,
      metadata: {
        callId: callLog._id.toString(),
        callType,
        callerId: caller._id.toString(),
        callerName: caller.name,
        callerAvatar: caller.avatar || '',
      },
      dedupeKey: `call-in-${callLog._id.toString()}`,
    });

    // High-priority Push Notification
    const callPrefKey = callType === 'video' ? 'videoCalls' : 'voiceCalls';
    const allowCallPush = receiver.notificationSettings
      ? receiver.notificationSettings[callPrefKey] !== false
      : true;

    if (allowCallPush) {
      const receiverRingtoneId =
        callType === 'video'
          ? receiver.notificationSettings?.videoCallRingtone || 'cherry_bloom'
          : receiver.notificationSettings?.audioCallRingtone || 'reflexa_pulse';
      const receiverRingtoneVol =
        typeof receiver.notificationSettings?.ringtoneVolume === 'number'
          ? receiver.notificationSettings.ringtoneVolume
          : 0.85;
      const receiverRingtoneVibrate =
        receiver.notificationSettings?.ringtoneVibrate !== false;

      await sendPushToUser(receiverId.toString(), {
        title: notifTitle,
        body: notifMsg,
        icon: caller.avatar || '/icon-192.png',
        image: caller.avatar || undefined,
        tag: `call-${callLog._id}`,
        requireInteraction: true,
        channelId: callType === 'video' ? 'goreflexa_video_calls_v3' : 'goreflexa_voice_calls_v3',
        sound: receiverRingtoneId,
        actions: [
          { action: 'answer', title: 'Answer' },
          { action: 'reject', title: 'Decline' },
        ],
        data: {
          url: `/messages?callId=${callLog._id}&action=answer`,
          callId: callLog._id.toString(),
          callType,
          type: 'incoming_call',
          notificationType: 'incoming_call',
          callerId: caller._id.toString(),
          callerName: caller.name,
          callerAvatar: caller.avatar || '',
          ringtoneId: receiverRingtoneId,
          ringtoneVolume: String(receiverRingtoneVol),
          ringtoneVibrate: String(receiverRingtoneVibrate),
          fullScreenIntent: 'true',
          recipientId: receiverId.toString(),
        },
      }).catch((err) => console.warn('[CallController] Call push error:', err.message));
    }

    sendSuccess(res, 'Call initiated', {
      callId: callLog._id.toString(),
      status: 'ringing',
      isBusy: false,
      isReceiverOnline: dispatched,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error initiating call', 500);
  }
};

// GET /api/calls/incoming - Poll active ringing incoming call (guarantees delivery on Vercel Serverless without Pusher)
export const getIncomingCalls = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const cutoff = new Date(Date.now() - STALE_RINGING_MS);

    const incoming = await CallLog.findOne({
      receiver: userId,
      status: 'ringing',
      createdAt: { $gte: cutoff },
    })
      .populate('caller', 'name username avatar')
      .sort({ createdAt: -1 })
      .lean();

    if (!incoming) {
      sendSuccess(res, 'No active incoming calls', { incomingCall: null });
      return;
    }

    const caller: any = incoming.caller;
    const callerCandidates = (incoming.iceCandidates || [])
      .filter((c: any) => c.senderId === caller?._id?.toString())
      .map((c: any) => c.candidate);

    sendSuccess(res, 'Incoming call found', {
      incomingCall: {
        callId: incoming._id.toString(),
        callType: incoming.callType,
        offer: incoming.offer,
        caller: {
          _id: caller?._id?.toString() || '',
          name: caller?.name || 'GoReflexa User',
          username: caller?.username || '',
          avatar: caller?.avatar || '',
        },
        remoteCandidates: callerCandidates,
        createdAt: incoming.createdAt,
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error fetching incoming calls', 500);
  }
};

// GET /api/calls/incoming-sync - Combined 1-to-1 incoming + active group calls in a single HTTP & auth round-trip
export const getIncomingSync = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const userIdStr = userId.toString();
    const directCutoff = new Date(Date.now() - STALE_RINGING_MS);
    const groupCutoff = new Date(Date.now() - STALE_GROUP_CALL_MS);

    const [incoming, groupDocs] = await Promise.all([
      CallLog.findOne({
        receiver: userId,
        status: 'ringing',
        createdAt: { $gte: directCutoff },
      })
        .populate('caller', 'name username avatar')
        .sort({ createdAt: -1 })
        .lean(),
      GroupCall.find({
        status: 'active',
        invitedUsers: userId,
        startedAt: { $gte: groupCutoff },
      })
        .select('roomId title callType community host participants startedAt')
        .populate('host', 'name username avatar')
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
    ]);

    let incomingCall: any = null;
    if (incoming) {
      const caller: any = incoming.caller;
      const callerCandidates = (incoming.iceCandidates || [])
        .filter((c: any) => c.senderId === caller?._id?.toString())
        .map((c: any) => c.candidate);

      incomingCall = {
        callId: incoming._id.toString(),
        callType: incoming.callType,
        offer: incoming.offer,
        caller: {
          _id: caller?._id?.toString() || '',
          name: caller?.name || 'GoReflexa User',
          username: caller?.username || '',
          avatar: caller?.avatar || '',
        },
        remoteCandidates: callerCandidates,
        createdAt: incoming.createdAt,
      };
    }

    const groupCalls = (groupDocs || [])
      .filter((c: any) => {
        const me = (c.participants || []).find((p: any) => p.user.toString() === userIdStr);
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
        participants: (c.participants || []).map((p: any) => ({
          userId: p.user?.toString ? p.user.toString() : String(p.user),
          name: p.name || 'GoReflexa User',
          username: p.username || '',
          avatar: p.avatar || '',
          status: p.status,
          isMuted: Boolean(p.isMuted),
          isVideoOff: Boolean(p.isVideoOff),
          joinedAt: p.joinedAt || null,
          leftAt: p.leftAt || null,
        })),
        startedAt: c.startedAt,
      }));

    sendSuccess(res, 'Incoming call sync retrieved', { incomingCall, groupCalls });
  } catch (error: any) {
    sendError(res, error.message || 'Error syncing incoming calls', 500);
  }
};

// GET /api/calls/:callId - Verified participant can fetch call state & buffered ICE candidates
export const getCallState = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const callId = String(req.params.callId);
    if (!mongoose.Types.ObjectId.isValid(callId)) {
      sendError(res, 'Invalid call ID', 400);
      return;
    }

    const callLog = await CallLog.findById(callId)
      .populate('caller', 'name username avatar')
      .populate('receiver', 'name username avatar')
      .lean();

    if (!callLog) {
      sendError(res, 'Call not found', 404);
      return;
    }

    const currentUserId = req.user!._id.toString();
    const callerId = (callLog.caller as any)?._id?.toString() || callLog.caller.toString();
    const receiverId = (callLog.receiver as any)?._id?.toString() || callLog.receiver.toString();

    if (callerId !== currentUserId && receiverId !== currentUserId) {
      sendError(res, 'Unauthorized to access this call', 403);
      return;
    }

    sendSuccess(res, 'Call state retrieved', { call: callLog });
  } catch (error: any) {
    sendError(res, error.message || 'Error fetching call state', 500);
  }
};

// POST /api/calls/accept - Accept incoming call with SDP answer
export const acceptCall = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { callId, answer } = req.body;

    if (!callId || !mongoose.Types.ObjectId.isValid(callId)) {
      sendError(res, 'Invalid call ID', 400);
      return;
    }

    if (!answer || !answer.sdp || !answer.type) {
      sendError(res, 'Valid WebRTC SDP answer is required', 400);
      return;
    }

    const callLog = await CallLog.findById(callId);
    if (!callLog) {
      sendError(res, 'Call not found', 404);
      return;
    }

    if (callLog.receiver.toString() !== req.user!._id.toString()) {
      sendError(res, 'Only the receiver can accept the call', 403);
      return;
    }

    if (['completed', 'rejected', 'missed', 'cancelled', 'busy', 'failed'].includes(callLog.status)) {
      sendError(res, 'This call is no longer active', 409);
      return;
    }

    callLog.status = 'connected';
    callLog.answer = answer;
    callLog.startedAt = new Date();
    await callLog.save();

    // Signal the caller with SDP answer
    realtimeEngine.sendToUser(callLog.caller.toString(), 'call_accepted', {
      callId: callLog._id.toString(),
      answer,
    });

    // Silence any ringing Android notification/ringtone on receiver's devices
    sendPushToUser(callLog.receiver.toString(), {
      title: 'Call Answered',
      body: 'Call answered on another device',
      tag: `call-${callLog._id}`,
      channelId: 'goreflexa_missed_calls_v2',
      data: {
        callId: callLog._id.toString(),
        type: 'call_cancelled',
        notificationType: 'call_cancelled',
        reason: 'answered',
        recipientId: callLog.receiver.toString(),
      },
    }).catch(() => {});

    // Return any buffered caller ICE candidates so receiver doesn't miss early candidates
    const callerCandidates = (callLog.iceCandidates || [])
      .filter((c) => c.senderId === callLog.caller.toString())
      .map((c) => c.candidate);

    sendSuccess(res, 'Call accepted', {
      callId: callLog._id.toString(),
      remoteCandidates: callerCandidates,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error accepting call', 500);
  }
};

// POST /api/calls/reject - Reject incoming call (verified participant only)
export const rejectCall = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { callId, reason } = req.body;

    if (!callId || !mongoose.Types.ObjectId.isValid(callId)) {
      sendError(res, 'Invalid call ID', 400);
      return;
    }

    const callLog = await CallLog.findById(callId);
    if (!callLog) {
      sendError(res, 'Call not found', 404);
      return;
    }

    const currentUserId = req.user!._id.toString();
    const isParticipant =
      callLog.caller.toString() === currentUserId || callLog.receiver.toString() === currentUserId;
    if (!isParticipant) {
      sendError(res, 'Unauthorized to reject this call', 403);
      return;
    }

    // Idempotent guard against duplicate reject events
    if (['rejected', 'busy', 'completed', 'missed', 'cancelled'].includes(callLog.status)) {
      sendSuccess(res, 'Call already concluded', { callId: callLog._id.toString(), status: callLog.status });
      return;
    }

    callLog.status = reason === 'busy' ? 'busy' : 'rejected';
    callLog.endedAt = new Date();
    await callLog.save();

    const targetId =
      callLog.caller.toString() === currentUserId
        ? callLog.receiver.toString()
        : callLog.caller.toString();

    realtimeEngine.sendToUser(targetId, 'call_rejected', {
      callId: callLog._id.toString(),
      reason: reason || 'declined',
    });

    // Immediately dismiss ringing notification/ringtone on receiver's Android devices
    sendPushToUser(callLog.receiver.toString(), {
      title: 'Call Declined',
      body: 'Call declined',
      tag: `call-${callLog._id}`,
      channelId: 'goreflexa_missed_calls_v2',
      data: {
        callId: callLog._id.toString(),
        type: 'call_cancelled',
        notificationType: 'call_cancelled',
        reason: reason || 'declined',
        recipientId: callLog.receiver.toString(),
      },
    }).catch(() => {});

    // Notify caller that their call was declined/busy
    if (callLog.receiver.toString() === currentUserId) {
      const receiverName = req.user?.name || 'User';
      await dispatchNotification({
        userId: callLog.caller,
        senderId: callLog.receiver,
        title: reason === 'busy' ? 'User Busy' : `${callLog.callType === 'video' ? 'Video' : 'Voice'} Call Declined`,
        message:
          reason === 'busy'
            ? `${receiverName} is currently on another call.`
            : `${receiverName} declined your ${callLog.callType} call.`,
        type: 'rejected_call',
        url: `/messages?user=${callLog.receiver.toString()}`,
        metadata: {
          callId: callLog._id.toString(),
          callType: callLog.callType,
          reason: reason || 'declined',
        },
        dedupeKey: `call-rej-${callLog._id.toString()}`,
      });
    }

    sendSuccess(res, 'Call rejected', { callId: callLog._id.toString(), status: callLog.status });
  } catch (error: any) {
    sendError(res, error.message || 'Error rejecting call', 500);
  }
};

// POST /api/calls/end - End active or ringing call
export const endCall = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { callId, duration, reason } = req.body;

    if (!callId || !mongoose.Types.ObjectId.isValid(callId)) {
      sendError(res, 'Invalid call ID', 400);
      return;
    }

    const callLog = await CallLog.findById(callId);
    if (!callLog) {
      sendError(res, 'Call not found', 404);
      return;
    }

    const currentUserId = req.user!._id.toString();
    const isParticipant =
      callLog.caller.toString() === currentUserId || callLog.receiver.toString() === currentUserId;

    if (!isParticipant) {
      sendError(res, 'Access denied', 403);
      return;
    }

    // Idempotent guard against duplicate end calls
    if (['completed', 'missed', 'rejected', 'busy', 'cancelled', 'failed'].includes(callLog.status)) {
      sendSuccess(res, 'Call already ended', { callId: callLog._id.toString(), duration: callLog.duration });
      return;
    }

    const wasUnanswered = callLog.status === 'ringing';
    callLog.endedAt = new Date();

    if (reason === 'failed') {
      callLog.status = 'failed';
    } else if (wasUnanswered) {
      callLog.status = 'missed';
    } else {
      callLog.status = 'completed';
    }

    if (duration !== undefined && !wasUnanswered) {
      callLog.duration = Math.max(0, Math.floor(Number(duration)));
    } else if (!wasUnanswered && callLog.startedAt) {
      callLog.duration = Math.max(0, Math.floor((Date.now() - callLog.startedAt.getTime()) / 1000));
    }

    await callLog.save();

    // If call ended while still ringing, create deduplicated missed call notification for receiver
    if (wasUnanswered) {
      const callerUser = await User.findById(callLog.caller).select('name avatar');
      const callerName = callerUser?.name || 'Someone';
      const receiverUser = await User.findById(callLog.receiver).select('notificationSettings');

      await dispatchNotification({
        userId: callLog.receiver,
        senderId: callLog.caller,
        title: `Missed ${callLog.callType === 'video' ? 'Video' : 'Voice'} Call`,
        message: `You missed a ${callLog.callType} call from ${callerName}`,
        type: 'missed_call',
        url: `/messages?user=${callLog.caller.toString()}`,
        metadata: {
          callId: callLog._id.toString(),
          callType: callLog.callType,
          callerId: callLog.caller.toString(),
          callerName,
          callerAvatar: callerUser?.avatar || '',
        },
        dedupeKey: `call-missed-${callLog._id.toString()}`,
      });

      // Immediately signal Android to stop native ringtone and dismiss lock-screen incoming call UI
      // Await before sending missed_call so Android stops ringing prior to posting the missed-call banner
      await sendPushToUser(callLog.receiver.toString(), {
        title: 'Call Cancelled',
        body: `${callerName} cancelled the call`,
        tag: `call-${callLog._id}`,
        channelId: 'goreflexa_missed_calls_v2',
        data: {
          callId: callLog._id.toString(),
          type: 'call_cancelled',
          notificationType: 'call_cancelled',
          recipientId: callLog.receiver.toString(),
        },
      }).catch(() => {});

      const callPrefKey = callLog.callType === 'video' ? 'videoCalls' : 'voiceCalls';
      if (receiverUser?.notificationSettings?.[callPrefKey] !== false) {
        sendPushToUser(callLog.receiver.toString(), {
          title: `Missed ${callLog.callType === 'video' ? 'Video' : 'Voice'} Call`,
          body: `You missed a ${callLog.callType} call from ${callerName}`,
          icon: callerUser?.avatar || '/icon-192.png',
          // Reuse the same tag as the ringing push so missed/cancelled call cleanly replaces it with zero duplicates
          tag: `call-${callLog._id}`,
          requireInteraction: false,
          channelId: 'goreflexa_missed_calls_v2',
          sound: 'beep.wav',
          data: {
            url: `/messages?user=${callLog.caller}`,
            type: 'missed_call',
            notificationType: 'missed_call',
            callId: callLog._id.toString(),
            callType: callLog.callType,
            callerId: callLog.caller.toString(),
            callerName,
            recipientId: callLog.receiver.toString(),
          },
        }).catch((err) => console.warn('[CallController] Missed call push error:', err.message));
      }
    }

    // Notify the other participant
    const targetUserId =
      callLog.caller.toString() === currentUserId
        ? callLog.receiver.toString()
        : callLog.caller.toString();

    realtimeEngine.sendToUser(targetUserId, 'call_ended', {
      callId: callLog._id.toString(),
      endedBy: currentUserId,
      status: callLog.status,
      reason: reason || (wasUnanswered ? 'missed' : 'hangup'),
    });

    sendSuccess(res, 'Call ended', {
      callId: callLog._id.toString(),
      status: callLog.status,
      duration: callLog.duration,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error ending call', 500);
  }
};

// POST /api/calls/ice-candidate - Forward WebRTC ICE candidate strictly between verified call participants
export const sendIceCandidate = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { callId, candidate } = req.body;
    const currentUserId = req.user!._id.toString();

    if (!callId || !mongoose.Types.ObjectId.isValid(callId) || !candidate) {
      sendError(res, 'Valid callId and ICE candidate are required', 400);
      return;
    }

    const callLog = await CallLog.findById(callId);
    if (!callLog) {
      sendError(res, 'Call not found', 404);
      return;
    }

    const callerId = callLog.caller.toString();
    const receiverId = callLog.receiver.toString();
    if (currentUserId !== callerId && currentUserId !== receiverId) {
      sendError(res, 'Unauthorized to exchange ICE candidates for this call', 403);
      return;
    }

    const targetUserId = currentUserId === callerId ? receiverId : callerId;

    // Buffer up to 40 ICE candidates on CallLog to handle race conditions before peer accepts
    if (!callLog.iceCandidates || callLog.iceCandidates.length < 40) {
      await CallLog.findByIdAndUpdate(callId, {
        $push: {
          iceCandidates: {
            $each: [{ senderId: currentUserId, candidate, createdAt: new Date() }],
            $slice: -40,
          },
        },
      }).catch(() => {});
    }

    realtimeEngine.sendToUser(targetUserId, 'ice_candidate', {
      callId: callLog._id.toString(),
      candidate,
      senderId: currentUserId,
    });

    sendSuccess(res, 'ICE candidate forwarded', { success: true });
  } catch (error: any) {
    sendError(res, error.message || 'Error sending ICE candidate', 500);
  }
};

// POST /api/calls/renegotiate - Forward ICE restart & audio->video upgrade renegotiation between verified call participants
export const renegotiateCall = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { callId, offer, answer, kind } = req.body;
    const currentUserId = req.user!._id.toString();

    const allowedKinds = new Set([
      'renegotiate',
      'video_upgrade_request',
      'video_upgrade_accept',
      'video_upgrade_decline',
      'video_upgrade_cancel',
    ]);
    const normalizedKind = typeof kind === 'string' && allowedKinds.has(kind) ? kind : 'renegotiate';
    const allowsNoSdp =
      normalizedKind === 'video_upgrade_decline' || normalizedKind === 'video_upgrade_cancel';

    if (!callId || !mongoose.Types.ObjectId.isValid(callId) || (!offer && !answer && !allowsNoSdp)) {
      sendError(res, 'Valid callId and SDP offer/answer or upgrade signal required', 400);
      return;
    }

    const callLog = await CallLog.findById(callId);
    if (!callLog) {
      sendError(res, 'Call not found', 404);
      return;
    }

    const callerId = callLog.caller.toString();
    const receiverId = callLog.receiver.toString();
    if (currentUserId !== callerId && currentUserId !== receiverId) {
      sendError(res, 'Unauthorized to renegotiate this call', 403);
      return;
    }

    if (['completed', 'missed', 'rejected', 'busy', 'cancelled', 'failed'].includes(callLog.status)) {
      sendError(res, 'Call is no longer active', 409);
      return;
    }

    const targetUserId = currentUserId === callerId ? receiverId : callerId;
    const signalId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    const updateDoc: any = {
      $push: {
        renegotiateSignals: {
          $each: [
            {
              signalId,
              senderId: currentUserId,
              kind: normalizedKind,
              offer: offer || null,
              answer: answer || null,
              createdAt: new Date(),
            },
          ],
          $slice: -20,
        },
      },
    };
    if (normalizedKind === 'video_upgrade_accept') {
      updateDoc.$set = { callType: 'video' };
    }

    await CallLog.findByIdAndUpdate(callId, updateDoc).catch(() => {});

    realtimeEngine.sendToUser(targetUserId, 'call_renegotiate', {
      signalId,
      callId: callLog._id.toString(),
      kind: normalizedKind,
      offer: offer || null,
      answer: answer || null,
      senderId: currentUserId,
    });

    sendSuccess(res, 'Renegotiation signal forwarded', {
      success: true,
      signalId,
      kind: normalizedKind,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error renegotiating call', 500);
  }
};

// GET /api/calls/history - Get call history (all or filtered by peerId / callType / status / direction)
export const getCallHistory = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const page = Math.max(parseInt(req.query.page as string, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit as string, 10) || 20, 1), 100);
    const peerIdRaw = typeof req.query.peerId === 'string' ? req.query.peerId.trim() : '';
    const callTypeRaw = typeof req.query.callType === 'string' ? req.query.callType.trim() : '';
    const statusRaw = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const directionRaw = typeof req.query.direction === 'string' ? req.query.direction.trim() : '';

    const query: Record<string, any> = {};

    if (peerIdRaw) {
      if (!mongoose.Types.ObjectId.isValid(peerIdRaw)) {
        sendError(res, 'Invalid peerId format', 400);
        return;
      }
      const peerObjectId = new mongoose.Types.ObjectId(peerIdRaw);
      if (directionRaw === 'outgoing') {
        query.caller = userId;
        query.receiver = peerObjectId;
      } else if (directionRaw === 'incoming') {
        query.caller = peerObjectId;
        query.receiver = userId;
      } else {
        query.$or = [
          { caller: userId, receiver: peerObjectId },
          { caller: peerObjectId, receiver: userId },
        ];
      }
    } else if (directionRaw === 'outgoing') {
      query.caller = userId;
    } else if (directionRaw === 'incoming') {
      query.receiver = userId;
    } else {
      query.$or = [{ caller: userId }, { receiver: userId }];
    }

    if (callTypeRaw === 'voice' || callTypeRaw === 'video') {
      query.callType = callTypeRaw;
    }

    const allowedStatuses = new Set([
      'ringing',
      'connected',
      'completed',
      'missed',
      'rejected',
      'busy',
      'cancelled',
      'failed',
    ]);
    if (statusRaw && allowedStatuses.has(statusRaw)) {
      query.status = statusRaw;
    }

    const [calls, total] = await Promise.all([
      CallLog.find(query)
        .select('caller receiver callType status duration startedAt endedAt createdAt')
        .populate('caller', 'name username avatar')
        .populate('receiver', 'name username avatar')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      CallLog.countDocuments(query),
    ]);

    sendSuccess(res, 'Call history fetched', {
      calls,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error fetching call history', 500);
  }
};

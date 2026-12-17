import { ConversationItem, MessageItem } from '../types';

let clientSeq = 0;

export function generateClientMessageId(): string {
  clientSeq = (clientSeq + 1) % 1_000_000;
  let randomPart = '';
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      randomPart = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
    }
  } catch {
    // Fallback below
  }
  if (!randomPart) {
    randomPart = Math.random().toString(36).slice(2, 12);
  }
  return `cmsg_${Date.now().toString(36)}_${clientSeq.toString(36)}_${randomPart}`;
}

export interface CreateOptimisticMessageParams {
  clientMessageId: string;
  conversationId: string;
  sender: {
    _id: string;
    name: string;
    username: string;
    avatar?: string;
  };
  receiverId: string;
  text: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'file' | 'none';
  localPreviewUrl?: string;
  uploadProgress?: number;
  uploadStage?: 'optimizing' | 'uploading' | 'sending';
  replyTo?: MessageItem | null;
  createdAt?: string;
}

export function createOptimisticMessage(params: CreateOptimisticMessageParams): MessageItem {
  const nowIso = params.createdAt || new Date().toISOString();
  return {
    _id: params.clientMessageId,
    clientMessageId: params.clientMessageId,
    deliveryStatus: 'pending',
    conversation: params.conversationId,
    sender: params.sender,
    receiver: params.receiverId,
    text: params.text,
    mediaUrl: params.mediaUrl || '',
    mediaType: params.mediaType || (params.mediaUrl ? 'image' : 'none'),
    ...(params.localPreviewUrl ? { localPreviewUrl: params.localPreviewUrl } : {}),
    ...(typeof params.uploadProgress === 'number' ? { uploadProgress: params.uploadProgress } : {}),
    ...(params.uploadStage ? { uploadStage: params.uploadStage } : {}),
    replyTo: params.replyTo
      ? {
          _id: params.replyTo._id,
          text: params.replyTo.text,
          sender: params.replyTo.sender,
          mediaUrl: params.replyTo.mediaUrl,
          mediaType: params.replyTo.mediaType,
          isDeletedForEveryone: params.replyTo.isDeletedForEveryone,
        }
      : null,
    reactions: [],
    deletedFor: [],
    isDeletedForEveryone: false,
    isRead: false,
    readAt: null,
    createdAt: nowIso,
  };
}

export function isVisibleChatMessage(msg?: MessageItem | null): boolean {
  return Boolean(msg && !msg.isDeletedForEveryone);
}

export function removeDeletedMessage(
  list: MessageItem[],
  messageId: string
): MessageItem[] {
  if (!messageId) return list;
  return list.filter(
    (item) => item._id !== messageId && item.clientMessageId !== messageId && !item.isDeletedForEveryone
  );
}

export function updateConversationLastMessageOnDelete(
  conversations: ConversationItem[],
  conversationId: string,
  nextLastMessage?: ConversationItem['lastMessage'] | null
): ConversationItem[] {
  return conversations.map((c) => {
    if (c._id !== conversationId) return c;
    return {
      ...c,
      lastMessage: nextLastMessage || undefined,
    };
  });
}

function getMsgTimestamp(msg: MessageItem): number {
  const ts = new Date(msg.createdAt || 0).getTime();
  return Number.isFinite(ts) ? ts : 0;
}

export function sortMessagesChronologically(list: MessageItem[]): MessageItem[] {
  return list
    .map((item, idx) => ({ item, idx, ts: getMsgTimestamp(item) }))
    .sort((a, b) => (a.ts !== b.ts ? a.ts - b.ts : a.idx - b.idx))
    .map((entry) => entry.item);
}

function matchesClientId(msg: MessageItem, clientMessageId?: string): boolean {
  if (!clientMessageId) return false;
  return msg.clientMessageId === clientMessageId || msg._id === clientMessageId;
}

/**
 * Replaces an optimistic placeholder with the authoritative server message,
 * deduplicating against both _id and clientMessageId (e.g. if realtime echo arrived first).
 */
export function reconcileConfirmedMessage(
  list: MessageItem[],
  clientMessageId: string,
  serverMsg: MessageItem
): MessageItem[] {
  if (serverMsg.isDeletedForEveryone) {
    return removeDeletedMessage(list, serverMsg._id || clientMessageId);
  }
  const confirmed: MessageItem = {
    ...serverMsg,
    clientMessageId: serverMsg.clientMessageId || clientMessageId,
    deliveryStatus: 'sent',
    localError: undefined,
    uploadProgress: undefined,
    uploadStage: undefined,
  };

  let inserted = false;
  const next: MessageItem[] = [];

  for (const item of list) {
    if (item.isDeletedForEveryone) continue;
    const isSameServer = item._id === confirmed._id;
    const isSameClient = matchesClientId(item, clientMessageId);

    if (isSameServer || isSameClient) {
      if (!inserted) {
        next.push(confirmed);
        inserted = true;
      }
      continue;
    }
    next.push(item);
  }

  if (!inserted) {
    next.push(confirmed);
  }

  return sortMessagesChronologically(next);
}

export function markOptimisticMessageFailed(
  list: MessageItem[],
  clientMessageId: string,
  errorMessage: string
): MessageItem[] {
  return list.map((item) =>
    matchesClientId(item, clientMessageId)
      ? {
          ...item,
          deliveryStatus: 'failed' as const,
          localError: errorMessage || 'Failed to send',
          uploadStage: undefined,
        }
      : item
  );
}

export function updateOptimisticUploadProgress(
  list: MessageItem[],
  clientMessageId: string,
  uploadProgress: number,
  uploadStage?: 'optimizing' | 'uploading' | 'sending'
): MessageItem[] {
  const clamped = Math.max(0, Math.min(100, Math.round(uploadProgress)));
  return list.map((item) =>
    matchesClientId(item, clientMessageId)
      ? {
          ...item,
          uploadProgress: clamped,
          ...(uploadStage ? { uploadStage } : {}),
        }
      : item
  );
}

export function attachUploadedMediaToOptimistic(
  list: MessageItem[],
  clientMessageId: string,
  mediaUrl: string,
  mediaType: 'image' | 'video' | 'file' | 'none' = 'image'
): MessageItem[] {
  return list.map((item) =>
    matchesClientId(item, clientMessageId)
      ? {
          ...item,
          mediaUrl,
          mediaType,
        }
      : item
  );
}

export function markOptimisticMessageRetrying(
  list: MessageItem[],
  clientMessageId: string
): MessageItem[] {
  return list.map((item) =>
    matchesClientId(item, clientMessageId)
      ? {
          ...item,
          deliveryStatus: 'pending' as const,
          localError: undefined,
          uploadProgress: item.localPreviewUrl ? 5 : undefined,
          uploadStage: item.localPreviewUrl ? 'uploading' : undefined,
        }
      : item
  );
}

export function removeOptimisticMessage(
  list: MessageItem[],
  clientMessageId: string
): MessageItem[] {
  return list.filter((item) => !matchesClientId(item, clientMessageId));
}

/**
 * Merges a message delivered over realtime (Pusher / SSE) without creating duplicates
 * if the HTTP ACK or optimistic placeholder is already in the list.
 */
export function mergeIncomingRealtimeMessage(
  list: MessageItem[],
  incomingMsg: MessageItem
): MessageItem[] {
  if (incomingMsg.isDeletedForEveryone) {
    return removeDeletedMessage(list, incomingMsg._id);
  }
  const normalized: MessageItem = {
    ...incomingMsg,
    deliveryStatus: 'sent',
    localError: undefined,
  };

  let replaced = false;
  const next: MessageItem[] = [];

  for (const item of list) {
    if (item.isDeletedForEveryone) continue;
    const isSameServer = item._id === normalized._id;
    const isSameClient =
      Boolean(normalized.clientMessageId) &&
      matchesClientId(item, normalized.clientMessageId);

    if (isSameServer || isSameClient) {
      if (!replaced) {
        next.push(normalized);
        replaced = true;
      }
      continue;
    }
    next.push(item);
  }

  if (!replaced) {
    next.push(normalized);
  }

  return sortMessagesChronologically(next);
}

/**
 * Merges authoritative server messages with any still-pending or failed optimistic
 * messages so switching conversations or reconnecting never loses local sends.
 */
export function mergeServerHistoryWithLocal(
  serverMessages: MessageItem[],
  localMessages: MessageItem[]
): MessageItem[] {
  const byServerId = new Set<string>();
  const byClientId = new Set<string>();
  const merged: MessageItem[] = [];

  for (const srv of serverMessages) {
    if (srv.isDeletedForEveryone) continue;
    if (byServerId.has(srv._id)) continue;
    byServerId.add(srv._id);
    if (srv.clientMessageId) byClientId.add(srv.clientMessageId);
    merged.push({
      ...srv,
      deliveryStatus: 'sent',
      localError: undefined,
    });
  }

  for (const local of localMessages) {
    if (local.isDeletedForEveryone) continue;
    if (local.deliveryStatus !== 'pending' && local.deliveryStatus !== 'failed') {
      continue;
    }
    if (byServerId.has(local._id)) continue;
    if (local.clientMessageId && byClientId.has(local.clientMessageId)) continue;
    if (local.clientMessageId) byClientId.add(local.clientMessageId);
    merged.push(local);
  }

  return sortMessagesChronologically(merged);
}

/**
 * Prepends older paginated history cleanly without duplicating any already-loaded messages.
 */
export function prependOlderMessages(
  currentMessages: MessageItem[],
  olderMessages: MessageItem[]
): MessageItem[] {
  const seenServerIds = new Set<string>();
  const seenClientIds = new Set<string>();
  const combined: MessageItem[] = [];

  for (const msg of [...olderMessages, ...currentMessages]) {
    if (msg.isDeletedForEveryone) continue;
    if (seenServerIds.has(msg._id)) continue;
    if (msg.clientMessageId && seenClientIds.has(msg.clientMessageId)) continue;
    seenServerIds.add(msg._id);
    if (msg.clientMessageId) seenClientIds.add(msg.clientMessageId);
    combined.push(msg);
  }

  return sortMessagesChronologically(combined);
}

/**
 * Patches the conversation sidebar list in memory (O(n)) instead of refetching
 * GET /api/messages/conversations after every single message.
 */
export function patchConversationsListOnMessage(
  conversations: ConversationItem[],
  conversationId: string,
  msg: MessageItem,
  isIncomingForMe: boolean,
  isActiveConversation: boolean
): { list: ConversationItem[]; found: boolean } {
  const idx = conversations.findIndex((c) => c._id === conversationId);
  if (idx === -1) {
    return { list: conversations, found: false };
  }

  const existing = conversations[idx];
  const lastText = (msg.text || (msg.mediaUrl ? 'Sent an attachment' : '')).trim();
  const nextUnread = isActiveConversation
    ? 0
    : isIncomingForMe
    ? (existing.unreadCount || 0) + 1
    : existing.unreadCount || 0;

  const updated: ConversationItem = {
    ...existing,
    lastMessage: {
      text: lastText,
      sender: {
        _id: msg.sender._id,
        name: msg.sender.name,
        username: msg.sender.username,
      },
      createdAt: msg.createdAt,
      isRead: Boolean(msg.isRead),
    },
    unreadCount: nextUnread,
    updatedAt: msg.createdAt || new Date().toISOString(),
  };

  const next = [updated, ...conversations.slice(0, idx), ...conversations.slice(idx + 1)];
  return { list: next, found: true };
}

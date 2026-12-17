import { CallLogItem } from '../types';

/**
 * Safely extracts a normalized non-empty string ID from a raw ID string or populated user object.
 * Returns an empty string for null, undefined, malformed objects, or blank values.
 */
export function normalizeEntityId(entity: unknown): string {
  if (typeof entity === 'string') {
    return entity.trim();
  }
  if (typeof entity === 'number' && Number.isFinite(entity)) {
    return String(entity);
  }
  if (entity && typeof entity === 'object') {
    const record = entity as { _id?: unknown; id?: unknown };
    if (typeof record._id === 'string') return record._id.trim();
    if (typeof record._id === 'number' && Number.isFinite(record._id)) return String(record._id);
    if (typeof record.id === 'string') return record.id.trim();
    if (typeof record.id === 'number' && Number.isFinite(record.id)) return String(record.id);
  }
  return '';
}

/**
 * Deduplicates call log records safely by normalized _id while preserving original order.
 */
export function dedupeCallsById(list: CallLogItem[] | null | undefined): CallLogItem[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const result: CallLogItem[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const id = normalizeEntityId(item._id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    result.push(item);
  }
  return result;
}

/**
 * Defensively filters call history records on the client to strictly include only calls between
 * currentUserId and peerId. Protects against cross-conversation leakage if talking to a backend
 * without peerId filtering and safely handles missing, null, or malformed participant fields.
 */
export function filterCallsForConversation(
  calls: CallLogItem[] | null | undefined,
  currentUserId: unknown,
  peerId: unknown
): CallLogItem[] {
  const normalizedPeerId = normalizeEntityId(peerId);
  const normalizedMeId = normalizeEntityId(currentUserId);
  if (!normalizedPeerId || !normalizedMeId || !Array.isArray(calls)) {
    return [];
  }

  const matched = calls.filter((call) => {
    if (!call || typeof call !== 'object') return false;
    const callerId = normalizeEntityId((call as any).caller);
    const receiverId = normalizeEntityId((call as any).receiver);
    if (!callerId || !receiverId) return false;
    return (
      (callerId === normalizedMeId && receiverId === normalizedPeerId) ||
      (callerId === normalizedPeerId && receiverId === normalizedMeId)
    );
  });

  return dedupeCallsById(matched);
}

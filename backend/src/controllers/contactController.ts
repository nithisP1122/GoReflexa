import crypto from 'crypto';
import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { ContactQuery, ContactQueryStatus } from '../models/ContactQuery';
import { AdminAction } from '../models/AdminAction';
import {
  sendContactQueryNotificationEmail,
  sendContactQueryReplyEmail,
  EmailDeliveryError,
} from '../config/mailer';
import { sendError, sendSuccess } from '../utils/responseHandler';

const EMAIL_REGEX = /^[^\s@<>",;:()[\]\\]+@[^\s@<>",;:()[\]\\]+\.[^\s@<>",;:()[\]\\]{2,}$/;
const PHONE_ALLOWED_REGEX = /^[+\d\s().-]{6,30}$/;
const VALID_STATUSES: ReadonlySet<ContactQueryStatus> = new Set([
  'new',
  'in_progress',
  'resolved',
]);

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 5;
const MAX_RATE_LIMIT_ENTRIES = 5000;
const ipSubmissionHistory = new Map<string, number[]>();

const DUPLICATE_SUBMIT_WINDOW_MS = 60 * 1000;
const recentSubmissionIds = new Map<string, { id: string; receivedAt: string; expiresAt: number }>();

const stripControlChars = (value: unknown, preserveNewlines: boolean = false): string => {
  if (typeof value !== 'string') return '';
  const withoutNulls = value.replace(/\u0000/g, '');
  if (preserveNewlines) {
    return withoutNulls
      .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .trim();
  }
  return withoutNulls
    .replace(/[\u0001-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const escapeRegex = (raw: string): string => raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const getClientIp = (req: Request): string => {
  const forwarded = req.headers['x-forwarded-for'];
  const firstForwarded = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === 'string'
    ? forwarded.split(',')[0]
    : '';
  return (firstForwarded || req.ip || req.socket?.remoteAddress || 'unknown').trim();
};

const checkContactRateLimit = (ip: string): { allowed: boolean; retryAfterSeconds: number } => {
  if (process.env.NODE_ENV === 'test' && ip === 'bypass-test-rate-limit') {
    return { allowed: true, retryAfterSeconds: 0 };
  }

  const now = Date.now();
  if (ipSubmissionHistory.size >= MAX_RATE_LIMIT_ENTRIES) {
    for (const [key, timestamps] of ipSubmissionHistory.entries()) {
      const fresh = timestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
      if (fresh.length === 0) {
        ipSubmissionHistory.delete(key);
      } else {
        ipSubmissionHistory.set(key, fresh);
      }
    }
  }

  const timestamps = (ipSubmissionHistory.get(ip) || []).filter(
    (t) => now - t < RATE_LIMIT_WINDOW_MS
  );

  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldest = timestamps[0] || now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1000));
    ipSubmissionHistory.set(ip, timestamps);
    return { allowed: false, retryAfterSeconds };
  }

  timestamps.push(now);
  ipSubmissionHistory.set(ip, timestamps);
  return { allowed: true, retryAfterSeconds: 0 };
};

export const resetContactRateLimitForTests = (): void => {
  ipSubmissionHistory.clear();
  recentSubmissionIds.clear();
};

export const validateContactPayload = (body: any): {
  valid: boolean;
  error?: string;
  data?: {
    name: string;
    email: string;
    phone: string;
    subject: string;
    message: string;
    source: string;
  };
} => {
  const name = stripControlChars(body?.name, false);
  const email = stripControlChars(body?.email, false).toLowerCase();
  const phone = stripControlChars(body?.phone, false);
  const subject = stripControlChars(body?.subject, false);
  const message = stripControlChars(body?.message, true);
  const source = stripControlChars(body?.source, false) || 'Website Contact Form';

  if (name.length < 2 || name.length > 120) {
    return { valid: false, error: 'Please provide your name (between 2 and 120 characters).' };
  }
  if (!EMAIL_REGEX.test(email) || email.length > 200) {
    return { valid: false, error: 'Please provide a valid email address.' };
  }
  if (phone && !PHONE_ALLOWED_REGEX.test(phone)) {
    return {
      valid: false,
      error: 'Please enter a valid phone number (digits, +, spaces, hyphens, or parentheses).',
    };
  }
  if (subject.length < 3 || subject.length > 200) {
    return { valid: false, error: 'Please select or enter a subject (between 3 and 200 characters).' };
  }
  if (message.length < 10 || message.length > 5000) {
    return { valid: false, error: 'Please enter a message (between 10 and 5,000 characters).' };
  }

  return {
    valid: true,
    data: {
      name,
      email,
      phone,
      subject,
      message,
      source: source.slice(0, 80),
    },
  };
};

// Public endpoint: POST /api/contact
export const submitContactQuery = async (req: Request, res: Response): Promise<void> => {
  try {
    // Silent spam trap if honeypot is populated
    const honeypot = stripControlChars(req.body?.companyWebsite || req.body?.website, false);
    if (honeypot) {
      sendSuccess(res, 'Message received.', {
        id: null,
        receivedAt: new Date().toISOString(),
        emailNotificationSent: false,
      });
      return;
    }

    const clientIp = getClientIp(req);
    const rateCheck = checkContactRateLimit(clientIp);
    if (!rateCheck.allowed) {
      res.setHeader('Retry-After', String(rateCheck.retryAfterSeconds));
      sendError(
        res,
        `Too many contact submissions received. Please try again in ${rateCheck.retryAfterSeconds} seconds.`,
        429
      );
      return;
    }

    const validation = validateContactPayload(req.body);
    if (!validation.valid || !validation.data) {
      sendError(res, validation.error || 'Invalid contact submission.', 400);
      return;
    }

    const { name, email, phone, subject, message, source } = validation.data;
    const now = Date.now();

    for (const [key, entry] of recentSubmissionIds.entries()) {
      if (entry.expiresAt <= now) {
        recentSubmissionIds.delete(key);
      }
    }

    const submissionFingerprint = crypto
      .createHash('sha256')
      .update(`${email}|${subject}|${message}`)
      .digest('hex');

    const cachedDuplicate = recentSubmissionIds.get(submissionFingerprint);
    if (cachedDuplicate && cachedDuplicate.expiresAt > now) {
      sendSuccess(
        res,
        "Thank you. We've received your message and our team will reply to your email soon.",
        {
          id: cachedDuplicate.id,
          receivedAt: cachedDuplicate.receivedAt,
          deduplicated: true,
        },
        200
      );
      return;
    }

    const ipAddressHash = crypto
      .createHash('sha256')
      .update(`contact-ip:${clientIp}`)
      .digest('hex')
      .slice(0, 24);

    const queryDoc = await ContactQuery.create({
      name,
      email,
      phone,
      subject,
      message,
      status: 'new',
      source,
      ipAddressHash,
    });

    const queryId = queryDoc._id.toString();
    const receivedAt = queryDoc.createdAt.toISOString();

    recentSubmissionIds.set(submissionFingerprint, {
      id: queryId,
      receivedAt,
      expiresAt: now + DUPLICATE_SUBMIT_WINDOW_MS,
    });

    let emailNotificationSent = false;
    let notificationProvider: 'resend' | 'smtp' | null = null;
    let notificationMessageId: string | null = null;

    try {
      const emailResult = await sendContactQueryNotificationEmail({
        queryId,
        name,
        email,
        phone,
        subject,
        message,
        source,
        submittedAt: queryDoc.createdAt,
      });

      emailNotificationSent = Boolean(emailResult.delivered);
      notificationProvider = emailResult.providerUsed;
      notificationMessageId = emailResult.messageId || null;

      await ContactQuery.findByIdAndUpdate(queryId, {
        notificationSent: emailNotificationSent,
        notificationSentAt: emailNotificationSent ? new Date() : null,
        notificationProvider,
        notificationMessageId,
      });
    } catch (mailErr: any) {
      console.error('[Contact] Query saved but support notification email failed:', {
        queryId,
        code: mailErr?.code || 'EMAIL_ERROR',
      });
    }

    sendSuccess(
      res,
      "Thank you. We've received your message and our team will reply to your email soon.",
      {
        id: queryId,
        status: queryDoc.status,
        source: queryDoc.source,
        receivedAt,
        emailNotificationSent,
        notificationProvider,
      },
      201
    );
  } catch (err: any) {
    console.error('[Contact] submitContactQuery error:', err?.message || err);
    sendError(res, 'Unable to submit your message right now. Please try again shortly.', 500);
  }
};

// Admin endpoint: GET /api/admin/contact-queries
export const getContactQueries = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const statusParam = String(req.query.status || 'all').trim();
    const searchParam = stripControlChars(req.query.search, false);
    const sortParam = String(req.query.sort || 'newest').trim().toLowerCase();
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || '15'), 10) || 15));

    const filter: Record<string, any> = {};
    if (statusParam !== 'all' && VALID_STATUSES.has(statusParam as ContactQueryStatus)) {
      filter.status = statusParam;
    }

    if (searchParam) {
      const safeRegex = new RegExp(escapeRegex(searchParam), 'i');
      filter.$or = [{ name: safeRegex }, { email: safeRegex }, { subject: safeRegex }];
    }

    const sortDir = sortParam === 'oldest' ? 1 : -1;

    const [queries, totalFiltered, statusCounts] = await Promise.all([
      ContactQuery.find(filter)
        .sort({ createdAt: sortDir })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      ContactQuery.countDocuments(filter),
      ContactQuery.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const countsMap: Record<ContactQueryStatus, number> = {
      new: 0,
      in_progress: 0,
      resolved: 0,
    };
    for (const item of statusCounts) {
      if (item?._id && VALID_STATUSES.has(item._id)) {
        countsMap[item._id as ContactQueryStatus] = Number(item.count || 0);
      }
    }

    const totalAll = countsMap.new + countsMap.in_progress + countsMap.resolved;

    sendSuccess(res, 'Contact queries retrieved', {
      queries,
      summary: {
        total: totalAll,
        newCount: countsMap.new,
        inProgressCount: countsMap.in_progress,
        resolvedCount: countsMap.resolved,
      },
      pagination: {
        page,
        limit,
        total: totalFiltered,
        pages: Math.max(1, Math.ceil(totalFiltered / limit)),
      },
    });
  } catch (err: any) {
    console.error('[Contact] getContactQueries error:', err?.message || err);
    sendError(res, 'Failed to load contact queries.', 500);
  }
};

// Admin endpoint: GET /api/admin/contact-queries/:id
export const getContactQueryById = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const id = String(req.params.id || '').trim();
    if (!mongoose.Types.ObjectId.isValid(id)) {
      sendError(res, 'Invalid contact query ID.', 400);
      return;
    }

    const query = await ContactQuery.findById(id).lean();
    if (!query) {
      sendError(res, 'Contact query not found.', 404);
      return;
    }

    sendSuccess(res, 'Contact query details retrieved', { query });
  } catch (err: any) {
    console.error('[Contact] getContactQueryById error:', err?.message || err);
    sendError(res, 'Failed to retrieve contact query.', 500);
  }
};

// Admin endpoint: PATCH /api/admin/contact-queries/:id
export const updateContactQuery = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const id = String(req.params.id || '').trim();
    if (!mongoose.Types.ObjectId.isValid(id)) {
      sendError(res, 'Invalid contact query ID.', 400);
      return;
    }

    const existing = await ContactQuery.findById(id);
    if (!existing) {
      sendError(res, 'Contact query not found.', 404);
      return;
    }

    const updates: Record<string, any> = {};
    let changedStatus = false;

    if (req.body?.status !== undefined) {
      const nextStatus = String(req.body.status).trim() as ContactQueryStatus;
      if (!VALID_STATUSES.has(nextStatus)) {
        sendError(res, 'Status must be one of: new, in_progress, resolved.', 400);
        return;
      }
      changedStatus = existing.status !== nextStatus;
      updates.status = nextStatus;
    }

    if (req.body?.adminNotes !== undefined) {
      const notes = stripControlChars(req.body.adminNotes, true);
      if (notes.length > 3000) {
        sendError(res, 'Admin notes must be 3,000 characters or fewer.', 400);
        return;
      }
      updates.adminNotes = notes;
    }

    if (Object.keys(updates).length === 0) {
      sendError(res, 'No valid update fields supplied.', 400);
      return;
    }

    updates.lastUpdatedBy = req.user!._id;
    updates.lastUpdatedByName = req.user!.name;

    const updated = await ContactQuery.findByIdAndUpdate(id, updates, { new: true }).lean();

    await AdminAction.create({
      admin: req.user!._id,
      adminName: req.user!.name,
      adminEmail: req.user!.email,
      adminAvatar: req.user!.avatar || '',
      actionType: changedStatus
        ? `Updated Contact Query Status (${updates.status})`
        : 'Updated Contact Query Notes',
      actionDate: new Date(),
      relatedUserName: existing.name,
      relatedHabitName: existing.subject,
      reviewStatus:
        updates.status === 'resolved'
          ? 'Approved'
          : updates.status === 'in_progress'
          ? 'Pending'
          : 'Approved',
    });

    sendSuccess(res, 'Contact query updated', { query: updated });
  } catch (err: any) {
    console.error('[Contact] updateContactQuery error:', err?.message || err);
    sendError(res, 'Failed to update contact query.', 500);
  }
};

// Admin endpoint: POST /api/admin/contact-queries/:id/reply
export const replyToContactQuery = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const id = String(req.params.id || '').trim();
    if (!mongoose.Types.ObjectId.isValid(id)) {
      sendError(res, 'Invalid contact query ID.', 400);
      return;
    }

    const existing = await ContactQuery.findById(id);
    if (!existing) {
      sendError(res, 'Contact query not found.', 404);
      return;
    }

    const replySubject =
      stripControlChars(req.body?.subject, false) || `Re: ${existing.subject}`;
    const replyMessage = stripControlChars(req.body?.message, true);
    const markResolved = Boolean(req.body?.markResolved);

    if (replySubject.length < 2 || replySubject.length > 180) {
      sendError(res, 'Reply subject must be between 2 and 180 characters.', 400);
      return;
    }
    if (replyMessage.length < 5 || replyMessage.length > 5000) {
      sendError(res, 'Reply message must be between 5 and 5,000 characters.', 400);
      return;
    }

    const emailResult = await sendContactQueryReplyEmail({
      queryId: id,
      to: existing.email,
      customerName: existing.name,
      originalSubject: existing.subject,
      replySubject,
      replyMessage,
      adminName: req.user!.name,
    });

    const nextStatus: ContactQueryStatus = markResolved
      ? 'resolved'
      : existing.status === 'new'
      ? 'in_progress'
      : existing.status;

    const updated = await ContactQuery.findByIdAndUpdate(
      id,
      {
        status: nextStatus,
        repliedAt: new Date(),
        lastReplySubject: replySubject,
        lastReplyMessage: replyMessage,
        lastRepliedByName: req.user!.name,
        lastUpdatedBy: req.user!._id,
        lastUpdatedByName: req.user!.name,
      },
      { new: true }
    ).lean();

    await AdminAction.create({
      admin: req.user!._id,
      adminName: req.user!.name,
      adminEmail: req.user!.email,
      adminAvatar: req.user!.avatar || '',
      actionType: 'Replied to Contact Query',
      actionDate: new Date(),
      relatedUserName: existing.name,
      relatedHabitName: existing.subject,
      reviewStatus: nextStatus === 'resolved' ? 'Approved' : 'Pending',
    });

    sendSuccess(res, 'Reply sent successfully', {
      query: updated,
      delivery: {
        providerUsed: emailResult.providerUsed,
        messageId: emailResult.messageId || null,
      },
    });
  } catch (err: any) {
    if (err instanceof EmailDeliveryError) {
      sendError(res, err.message, err.statusCode);
      return;
    }
    console.error('[Contact] replyToContactQuery error:', err?.message || err);
    sendError(res, 'Failed to send reply email.', 500);
  }
};

// Admin endpoint: DELETE /api/admin/contact-queries/:id
export const deleteContactQuery = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const id = String(req.params.id || '').trim();
    if (!mongoose.Types.ObjectId.isValid(id)) {
      sendError(res, 'Invalid contact query ID.', 400);
      return;
    }

    const existing = await ContactQuery.findById(id);
    if (!existing) {
      sendError(res, 'Contact query not found.', 404);
      return;
    }

    await ContactQuery.findByIdAndDelete(id);

    await AdminAction.create({
      admin: req.user!._id,
      adminName: req.user!.name,
      adminEmail: req.user!.email,
      adminAvatar: req.user!.avatar || '',
      actionType: 'Deleted Contact Query',
      actionDate: new Date(),
      relatedUserName: existing.name,
      relatedHabitName: existing.subject,
      reviewStatus: 'Rejected',
    });

    sendSuccess(res, 'Contact query deleted', { id, deleted: true });
  } catch (err: any) {
    console.error('[Contact] deleteContactQuery error:', err?.message || err);
    sendError(res, 'Failed to delete contact query.', 500);
  }
};

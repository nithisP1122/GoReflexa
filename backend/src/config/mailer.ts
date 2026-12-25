import crypto from 'crypto';
import nodemailer, { Transporter } from 'nodemailer';

export type EmailPurposeType = 'register_verification' | 'password_reset' | 'generic';

export interface SendOtpOptions {
  to: string;
  otp: string;
  purpose?: string;
  expiresMinutes?: number;
  recipientName?: string;
  templateType?: EmailPurposeType;
  idempotencyKey?: string;
}

export interface EmailSendResult {
  delivered: boolean;
  via: 'resend' | 'smtp' | 'console';
  primaryProvider: 'resend' | 'smtp';
  providerUsed: 'resend' | 'smtp';
  fallbackUsed: boolean;
  fallbackReason?: string;
  deduplicated?: boolean;
  messageId?: string;
  recipient: string;
  accepted?: string[];
  latencyMs?: number;
}

export interface EmailDeliveryEvent {
  timestamp: string;
  event: 'sent' | 'fallback_sent' | 'provider_error' | 'failed' | 'deduplicated';
  primaryProvider: 'resend' | 'smtp';
  providerUsed?: 'resend' | 'smtp';
  fallbackUsed: boolean;
  purpose: string;
  recipient: string;
  messageId?: string;
  errorCode?: string;
  latencyMs?: number;
}

export interface EmailDeliveryMetrics {
  resendAttempts: number;
  resendSuccesses: number;
  resendFailures: number;
  smtpAttempts: number;
  smtpFallbackSuccesses: number;
  smtpDirectSuccesses: number;
  smtpFailures: number;
  totalDelivered: number;
  totalFailed: number;
  duplicatePrevented: number;
  consecutiveFailures: number;
  lastSuccessAt: string | null;
  lastSuccessProvider: 'resend' | 'smtp' | null;
  lastFailureAt: string | null;
  lastFailureCode: string | null;
  recentEvents: EmailDeliveryEvent[];
}

export class EmailDeliveryError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, code: string = 'EMAIL_DELIVERY_FAILED', statusCode: number = 502) {
    super(message);
    this.name = 'EmailDeliveryError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export const DEFAULT_SENDER_NAME = 'GoReflexa';
export const DEFAULT_SENDER_ADDRESS = 'service@goreflexa.com';
export const DEFAULT_REPLY_TO_ADDRESS = 'support@goreflexa.com';
export const DEFAULT_RESEND_TIMEOUT_MS = 8000;
export const DEFAULT_OTP_EXPIRY_MINUTES = 5;

const EMAIL_ADDRESS_REGEX =
  /^[^\s@<>",;:()[\]\\]+@[^\s@<>",;:()[\]\\]+\.[^\s@<>",;:()[\]\\]{2,}$/;
const DOMAIN_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

const PLACEHOLDER_DOMAINS = new Set([
  'example.com',
  'example.org',
  'example.net',
  'invalid',
  'test.invalid',
  'localhost',
]);

const CONSUMER_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.co.in',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'icloud.com',
]);

const hasHeaderInjection = (val: string): boolean => /[\r\n\0]/.test(val);

const isPlaceholderEmailAddress = (address: string): boolean => {
  const lower = address.trim().toLowerCase();
  if (!lower || !EMAIL_ADDRESS_REGEX.test(lower)) return true;

  const atIndex = lower.lastIndexOf('@');
  const local = lower.slice(0, atIndex);
  const domain = lower.slice(atIndex + 1);

  if (
    local.startsWith('your_') ||
    local.startsWith('your-') ||
    local === 'your' ||
    local === 'placeholder' ||
    local === 'changeme' ||
    local === 'sample' ||
    local === 'example'
  ) {
    return true;
  }

  if (
    PLACEHOLDER_DOMAINS.has(domain) ||
    domain.endsWith('.example.com') ||
    domain.endsWith('.example.org') ||
    domain.endsWith('.example.net') ||
    domain.endsWith('.invalid') ||
    domain.startsWith('your_') ||
    domain.startsWith('your-')
  ) {
    return true;
  }

  return false;
};

const isPlaceholderDisplayName = (name: string): boolean => {
  const lower = name.trim().toLowerCase();
  if (!lower) return false;
  return (
    lower.startsWith('your_') ||
    lower.startsWith('your-') ||
    lower === 'placeholder' ||
    lower === 'changeme' ||
    lower.includes('<') ||
    lower.includes('>')
  );
};

export const isPlaceholderCredential = (val?: string): boolean => {
  if (!val) return true;
  const v = val.trim().toLowerCase();
  return (
    !v ||
    hasHeaderInjection(v) ||
    v.startsWith('your_') ||
    v.startsWith('your-') ||
    v === 're_your_api_key_here' ||
    v === 'sample_password' ||
    v === 'changeme' ||
    v === 'placeholder' ||
    v.includes('example.com') ||
    v.includes('<') ||
    v.includes('>')
  );
};

export const isValidEmailAddress = (val?: string): boolean => {
  if (!val) return false;
  const trimmed = val.trim().toLowerCase();
  if (!trimmed || hasHeaderInjection(trimmed)) return false;
  return EMAIL_ADDRESS_REGEX.test(trimmed) && !isPlaceholderEmailAddress(trimmed);
};

export interface ParsedEmailAddress {
  displayName: string | null;
  address: string;
  formatted: string;
}

const escapeDisplayName = (name: string): string =>
  name.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

const formatDisplayHeader = (displayName: string | null | undefined, address: string): string => {
  if (!displayName) return address;
  const safeName = displayName.trim();
  if (!safeName) return address;
  // Clean unquoted form for safe alphanumeric/space names (e.g., GoReflexa <service@goreflexa.com>)
  if (/^[A-Za-z0-9 ._-]+$/.test(safeName)) {
    return `${safeName} <${address}>`;
  }
  return `"${escapeDisplayName(safeName)}" <${address}>`;
};

/**
 * Parses a bare email address or RFC-5322 display-name mailbox string
 * (e.g., `GoReflexa <service@goreflexa.com>`) while rejecting header injection,
 * malformed addresses, and placeholder values.
 */
export const parseEmailAddress = (
  raw?: string,
  defaultDisplayName?: string
): ParsedEmailAddress | null => {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || hasHeaderInjection(trimmed)) return null;

  let displayName: string | null = null;
  let candidateAddress = '';

  const angleMatch = trimmed.match(/^(.*)<([^<>]+)>$/);
  if (angleMatch) {
    const rawName = angleMatch[1].trim();
    candidateAddress = angleMatch[2].trim().toLowerCase();

    if (rawName) {
      const unquoted =
        rawName.startsWith('"') && rawName.endsWith('"') && rawName.length >= 2
          ? rawName.slice(1, -1).replace(/\\(["\\])/g, '$1').trim()
          : rawName;

      if (unquoted.includes('<') || unquoted.includes('>') || isPlaceholderDisplayName(unquoted)) {
        return null;
      }
      displayName = unquoted || null;
    }
  } else {
    if (trimmed.includes('<') || trimmed.includes('>')) {
      return null;
    }
    candidateAddress = trimmed.toLowerCase();
  }

  if (!isValidEmailAddress(candidateAddress)) {
    return null;
  }

  const effectiveDisplayName = displayName || defaultDisplayName || null;
  const formatted = formatDisplayHeader(effectiveDisplayName, candidateAddress);

  return {
    displayName: effectiveDisplayName,
    address: candidateAddress,
    formatted,
  };
};

export const maskEmail = (email?: string): string => {
  if (!email) return '<unset>';
  const trimmed = email.trim();
  const angleMatch = trimmed.match(/<([^<>]+)>/);
  const target = (angleMatch ? angleMatch[1] : trimmed).trim();
  const atIndex = target.indexOf('@');
  if (atIndex <= 0) return '***';
  return `${target[0]}***${target.slice(atIndex)}`;
};

export const sanitizeLogMessage = (
  rawMessage: unknown,
  secrets: Array<string | undefined> = []
): string => {
  let msg = String(rawMessage || 'Unknown email delivery error').replace(/[\r\n]+/g, ' ').trim();

  for (const secret of secrets) {
    if (secret && secret.trim().length > 0) {
      msg = msg.split(secret).join('[REDACTED]');
    }
  }

  msg = msg.replace(/\bre_[A-Za-z0-9_]{8,}\b/g, '[REDACTED_RESEND_KEY]');
  msg = msg.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, (match) => maskEmail(match));
  return msg;
};

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const isGmailSmtpHost = (host: string): boolean =>
  /(^|\.)(gmail|googlemail)\.com$/i.test(host.trim());

const isConsumerEmailDomain = (address: string): boolean => {
  const atIndex = address.lastIndexOf('@');
  if (atIndex < 0) return false;
  return CONSUMER_EMAIL_DOMAINS.has(address.slice(atIndex + 1).trim().toLowerCase());
};

export interface MailerConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
  fromAddress: string;
  envelopeFrom: string;
  replyTo: string;
  replyToAddress: string;
  resendFrom: string;
  resendFromAddress: string;
}

export interface MailerConfigSummary {
  configured: boolean;
  provider: 'resend' | 'smtp' | 'none';
  host: string;
  port: number;
  secure: boolean;
  maskedUser: string;
  from: string;
  replyTo: string;
  missingFields: string[];
  placeholderFields: string[];
  primary: {
    provider: 'resend';
    configured: boolean;
    from: string;
    domain: string;
  };
  backup: {
    provider: 'smtp';
    configured: boolean;
    host: string;
    port: number;
    secure: boolean;
    maskedUser: string;
    from: string;
    missingFields: string[];
    placeholderFields: string[];
  };
}

export const getResendApiKey = (): string => {
  const raw = (process.env.RESEND_API_KEY || '').trim();
  if (!raw || isPlaceholderCredential(raw)) return '';
  return raw;
};

/**
 * Resolves the Resend sender identity (`GoReflexa <service@goreflexa.com>` by default).
 * Ignores free consumer domains (e.g. `@gmail.com` copied from SMTP_FROM) so Resend
 * always uses the verified `goreflexa.com` domain unless a valid verified domain sender is set.
 */
export const resolveResendSender = (): ParsedEmailAddress => {
  const candidates = [
    process.env.RESEND_FROM,
    process.env.EMAIL_FROM,
    process.env.SMTP_FROM,
  ];

  for (const raw of candidates) {
    const parsed = parseEmailAddress((raw || '').trim(), DEFAULT_SENDER_NAME);
    if (parsed && !isConsumerEmailDomain(parsed.address)) {
      return parsed;
    }
  }

  return {
    displayName: DEFAULT_SENDER_NAME,
    address: DEFAULT_SENDER_ADDRESS,
    formatted: formatDisplayHeader(DEFAULT_SENDER_NAME, DEFAULT_SENDER_ADDRESS),
  };
};

/**
 * Resolves a validated SMTP envelope MAIL FROM address compatible with both
 * Gmail SMTP (requires authenticated Gmail account) and transactional SMTP
 * providers where SMTP_USER may be a non-email credential.
 */
export const resolveEnvelopeFrom = (
  host: string,
  user: string,
  validatedFromAddress: string
): string => {
  const cleanUser = user.trim().toLowerCase();
  const cleanFrom = validatedFromAddress.trim().toLowerCase();

  if (isGmailSmtpHost(host) && isValidEmailAddress(cleanUser)) {
    return cleanUser;
  }

  if (isValidEmailAddress(cleanFrom)) {
    return cleanFrom;
  }

  if (isValidEmailAddress(cleanUser)) {
    return cleanUser;
  }

  return DEFAULT_SENDER_ADDRESS;
};

export const generateMessageId = (fromAddress: string): string => {
  const atIndex = fromAddress.lastIndexOf('@');
  const rawDomain = atIndex >= 0 ? fromAddress.slice(atIndex + 1).trim().toLowerCase() : '';
  const domain = DOMAIN_REGEX.test(rawDomain) ? rawDomain : 'goreflexa.com';
  const timestamp = Date.now().toString(36);
  const entropy = crypto.randomBytes(12).toString('hex');
  return `<${timestamp}.${entropy}@${domain}>`;
};

export const resolveMailerConfig = (): MailerConfig => {
  const host = (process.env.SMTP_HOST || '').trim();
  const parsedPort = Number(process.env.SMTP_PORT);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 587;

  const secureEnv = (process.env.SMTP_SECURE || '').trim().toLowerCase();
  const secure =
    secureEnv === 'true' || secureEnv === '1'
      ? true
      : secureEnv === 'false' || secureEnv === '0'
      ? false
      : port === 465;

  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();

  const rawFrom = (process.env.SMTP_FROM || process.env.EMAIL_FROM || '').trim();
  const parsedFrom = parseEmailAddress(rawFrom, DEFAULT_SENDER_NAME);
  const parsedUserSender = parseEmailAddress(user, DEFAULT_SENDER_NAME);

  // When using Gmail SMTP, align the From header address with the authenticated Gmail account
  // unless SMTP_FROM explicitly uses that same address, preventing Gmail DMARC/SPF misalignment drops.
  const useGmailAlignedSender =
    isGmailSmtpHost(host) &&
    parsedUserSender &&
    (!parsedFrom || parsedFrom.address.toLowerCase() !== parsedUserSender.address.toLowerCase());

  const resolvedSmtpSender: ParsedEmailAddress = useGmailAlignedSender
    ? {
        displayName: parsedFrom?.displayName || DEFAULT_SENDER_NAME,
        address: parsedUserSender!.address,
        formatted: formatDisplayHeader(parsedFrom?.displayName || DEFAULT_SENDER_NAME, parsedUserSender!.address),
      }
    : parsedFrom ||
      parsedUserSender || {
        displayName: DEFAULT_SENDER_NAME,
        address: DEFAULT_SENDER_ADDRESS,
        formatted: formatDisplayHeader(DEFAULT_SENDER_NAME, DEFAULT_SENDER_ADDRESS),
      };

  const resendSender = resolveResendSender();
  const envelopeFrom = resolveEnvelopeFrom(host, user, resolvedSmtpSender.address);

  const rawReplyTo = (process.env.SMTP_REPLY_TO || '').trim();
  const parsedReplyTo = parseEmailAddress(rawReplyTo);
  const replyTo = parsedReplyTo ? parsedReplyTo.formatted : DEFAULT_REPLY_TO_ADDRESS;
  const replyToAddress = parsedReplyTo ? parsedReplyTo.address : DEFAULT_REPLY_TO_ADDRESS;

  return {
    host,
    port,
    secure,
    user,
    pass,
    from: resolvedSmtpSender.formatted,
    fromAddress: resolvedSmtpSender.address,
    envelopeFrom,
    replyTo,
    replyToAddress,
    resendFrom: resendSender.formatted,
    resendFromAddress: resendSender.address,
  };
};

export const getMailerConfigSummary = (): MailerConfigSummary => {
  const cfg = resolveMailerConfig();
  const resendKey = getResendApiKey();
  const missingFields: string[] = [];
  const placeholderFields: string[] = [];

  const checkField = (name: string, value: string) => {
    if (!value) {
      missingFields.push(name);
    } else if (isPlaceholderCredential(value)) {
      placeholderFields.push(name);
    }
  };

  checkField('SMTP_HOST', cfg.host);
  checkField('SMTP_USER', cfg.user);
  checkField('SMTP_PASS', cfg.pass);

  const smtpConfigured = missingFields.length === 0 && placeholderFields.length === 0;
  const resendConfigured = Boolean(resendKey);
  const provider: 'resend' | 'smtp' | 'none' = resendConfigured
    ? 'resend'
    : smtpConfigured
    ? 'smtp'
    : 'none';

  const maskedSmtpUser = isPlaceholderCredential(cfg.user)
    ? '<placeholder>'
    : maskEmail(cfg.user);

  const resendAt = cfg.resendFromAddress.lastIndexOf('@');
  const resendDomain = resendAt >= 0 ? cfg.resendFromAddress.slice(resendAt + 1) : 'goreflexa.com';

  return {
    configured: resendConfigured || smtpConfigured,
    provider,
    host: resendConfigured ? 'api.resend.com' : cfg.host || '<unset>',
    port: resendConfigured ? 443 : cfg.port,
    secure: resendConfigured ? true : cfg.secure,
    maskedUser: resendConfigured ? 'resend-api-key' : maskedSmtpUser,
    from: resendConfigured ? cfg.resendFrom : cfg.from,
    replyTo: cfg.replyTo,
    missingFields: resendConfigured ? [] : missingFields,
    placeholderFields: resendConfigured ? [] : placeholderFields,
    primary: {
      provider: 'resend',
      configured: resendConfigured,
      from: cfg.resendFrom,
      domain: resendDomain,
    },
    backup: {
      provider: 'smtp',
      configured: smtpConfigured,
      host: cfg.host || '<unset>',
      port: cfg.port,
      secure: cfg.secure,
      maskedUser: maskedSmtpUser,
      from: cfg.from,
      missingFields,
      placeholderFields,
    },
  };
};

export const isMailerConfigured = (): boolean => {
  return getMailerConfigSummary().configured;
};

// =========================================================================
// Delivery Monitoring, Metrics & Duplicate Dispatch Guard
// =========================================================================

const RECENT_DISPATCH_TTL_MS = 60 * 1000;
const MAX_RECENT_EVENTS = 50;

const inFlightDispatches = new Map<string, Promise<EmailSendResult>>();
const completedDispatches = new Map<string, { expiresAt: number; result: EmailSendResult }>();

const metricsState: EmailDeliveryMetrics = {
  resendAttempts: 0,
  resendSuccesses: 0,
  resendFailures: 0,
  smtpAttempts: 0,
  smtpFallbackSuccesses: 0,
  smtpDirectSuccesses: 0,
  smtpFailures: 0,
  totalDelivered: 0,
  totalFailed: 0,
  duplicatePrevented: 0,
  consecutiveFailures: 0,
  lastSuccessAt: null,
  lastSuccessProvider: null,
  lastFailureAt: null,
  lastFailureCode: null,
  recentEvents: [],
};

const pushDeliveryEvent = (evt: EmailDeliveryEvent): void => {
  metricsState.recentEvents.push(evt);
  if (metricsState.recentEvents.length > MAX_RECENT_EVENTS) {
    metricsState.recentEvents.shift();
  }
};

export const getEmailDeliveryMetrics = (): EmailDeliveryMetrics => ({
  ...metricsState,
  recentEvents: [...metricsState.recentEvents],
});

export const resetEmailDeliveryRuntimeState = (): void => {
  inFlightDispatches.clear();
  completedDispatches.clear();
  metricsState.resendAttempts = 0;
  metricsState.resendSuccesses = 0;
  metricsState.resendFailures = 0;
  metricsState.smtpAttempts = 0;
  metricsState.smtpFallbackSuccesses = 0;
  metricsState.smtpDirectSuccesses = 0;
  metricsState.smtpFailures = 0;
  metricsState.totalDelivered = 0;
  metricsState.totalFailed = 0;
  metricsState.duplicatePrevented = 0;
  metricsState.consecutiveFailures = 0;
  metricsState.lastSuccessAt = null;
  metricsState.lastSuccessProvider = null;
  metricsState.lastFailureAt = null;
  metricsState.lastFailureCode = null;
  metricsState.recentEvents = [];
};

const createTransporter = (cfg: MailerConfig): Transporter => {
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    requireTLS: !cfg.secure && cfg.port === 587,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
};

const explainSmtpError = (err: any, cfg: MailerConfig, secrets: Array<string | undefined> = []): string => {
  const code = err?.code || '';
  const responseCode = err?.responseCode;
  const msg = sanitizeLogMessage(err?.message, [cfg.pass, ...secrets]);

  if (code === 'EAUTH' || responseCode === 535 || responseCode === 534) {
    return `SMTP authentication failed for ${maskEmail(cfg.user)} on ${cfg.host}:${cfg.port}. Verify the Google App Password in SMTP_PASS.`;
  }
  if (code === 'ECONNECTION' || code === 'ETIMEDOUT' || code === 'ESOCKET' || code === 'ENOTFOUND') {
    return `Could not connect to SMTP server ${cfg.host}:${cfg.port} (secure=${cfg.secure}).`;
  }
  if (responseCode === 550 || responseCode === 553) {
    return `SMTP server rejected sender or recipient (${msg}).`;
  }
  return `SMTP delivery failed (${code || responseCode || 'error'}): ${msg}`;
};

export const verifySmtpConnection = async (): Promise<{
  ok: boolean;
  summary: MailerConfigSummary;
  error?: string;
}> => {
  const summary = getMailerConfigSummary();
  if (!summary.backup.configured) {
    const issues = [
      summary.backup.missingFields.length ? `missing: ${summary.backup.missingFields.join(', ')}` : '',
      summary.backup.placeholderFields.length
        ? `placeholder values: ${summary.backup.placeholderFields.join(', ')}`
        : '',
    ]
      .filter(Boolean)
      .join('; ');
    return {
      ok: false,
      summary,
      error: `Google SMTP backup is not configured (${issues}).`,
    };
  }

  const cfg = resolveMailerConfig();
  try {
    const transporter = createTransporter(cfg);
    await transporter.verify();
    return { ok: true, summary };
  } catch (err: any) {
    const reason = explainSmtpError(err, cfg);
    console.error('[Mailer] Backup SMTP verification failed:', {
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      user: maskEmail(cfg.user),
      code: err?.code,
      responseCode: err?.responseCode,
      command: err?.command,
      message: sanitizeLogMessage(err?.message, [cfg.pass]),
    });
    return { ok: false, summary, error: reason };
  }
};

export interface BuiltOtpEmailContent {
  subject: string;
  text: string;
  html: string;
}

const inferEmailTemplateType = (purpose: string, explicit?: EmailPurposeType): EmailPurposeType => {
  if (explicit) return explicit;
  const lower = purpose.toLowerCase();
  if (lower.includes('verif') || lower.includes('registr') || lower.includes('account')) {
    return 'register_verification';
  }
  if (lower.includes('reset') || lower.includes('password')) {
    return 'password_reset';
  }
  return 'generic';
};

export const buildOtpEmailContent = ({
  recipientEmail,
  otp,
  purpose,
  expiresMinutes,
  replyToAddress,
  recipientName,
  templateType,
}: {
  recipientEmail: string;
  otp: string;
  purpose: string;
  expiresMinutes: number;
  replyToAddress: string;
  recipientName?: string;
  templateType?: EmailPurposeType;
}): BuiltOtpEmailContent => {
  const cleanPurpose =
    String(purpose || 'Password Reset').replace(/[\r\n]+/g, ' ').trim() || 'Password Reset';
  const cleanOtp = String(otp || '').trim();
  const safeExpires =
    Number.isFinite(expiresMinutes) && expiresMinutes > 0
      ? Math.floor(expiresMinutes)
      : DEFAULT_OTP_EXPIRY_MINUTES;
  const year = new Date().getFullYear();
  const resolvedType = inferEmailTemplateType(cleanPurpose, templateType);
  const greetingName = recipientName && recipientName.trim() ? recipientName.trim() : '';

  const headline =
    resolvedType === 'register_verification'
      ? 'Verify Your GoReflexa Account'
      : resolvedType === 'password_reset'
      ? 'Reset Your GoReflexa Password'
      : `GoReflexa ${cleanPurpose}`;

  const introText =
    resolvedType === 'register_verification'
      ? 'Welcome to GoReflexa. Enter the one-time 6-digit verification code below to verify your email address and activate your account:'
      : resolvedType === 'password_reset'
      ? 'We received a request to reset your GoReflexa account password. Enter the 6-digit verification code below to continue:'
      : `Use the 6-digit verification code below for ${cleanPurpose}:`;

  const subject =
    resolvedType === 'register_verification'
      ? 'Verify your GoReflexa account – 6-digit OTP'
      : resolvedType === 'password_reset'
      ? 'Reset your GoReflexa password – 6-digit OTP'
      : `Your GoReflexa ${cleanPurpose} Code`;

  const text = [
    headline,
    '',
    greetingName ? `Hello ${greetingName},` : 'Hello,',
    introText,
    '',
    `Verification code: ${cleanOtp}`,
    '',
    `This code was issued for ${recipientEmail} and expires in ${safeExpires} minutes (single use only).`,
    'SECURITY WARNING: Never share this code with anyone. GoReflexa staff will never ask for your OTP.',
    'If you did not request this code, please ignore this email.',
    '',
    `Need help? Contact ${replyToAddress}.`,
    `© ${year} GoReflexa. All rights reserved.`,
  ].join('\n');

  const escapedPurpose = escapeHtml(cleanPurpose);
  const escapedHeadline = escapeHtml(headline);
  const escapedIntro = escapeHtml(introText);
  const escapedGreeting = greetingName ? `Hello ${escapeHtml(greetingName)},` : 'Hello,';
  const escapedOtp = escapeHtml(cleanOtp);
  const escapedRecipient = escapeHtml(recipientEmail);
  const escapedReplyTo = escapeHtml(replyToAddress);
  const escapedSubject = escapeHtml(subject);

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>${escapedSubject}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f4f6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #18181b; -webkit-font-smoothing: antialiased;">
  <div style="display: none; max-height: 0; overflow: hidden; mso-hide: all; font-size: 1px; line-height: 1px; color: #f4f4f6;">
    Your GoReflexa ${escapedPurpose} verification code expires in ${safeExpires} minutes. Never share this code.
  </div>
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #f4f4f6; padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width: 540px; background-color: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; overflow: hidden; box-shadow: 0 8px 24px rgba(11, 11, 12, 0.06);">
          <tr>
            <td style="background-color: #0b0b0c; padding: 22px 28px; border-bottom: 3px solid #a63d46;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td style="vertical-align: middle;">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="vertical-align: middle; padding-right: 10px;">
                          <img src="https://app.goreflexa.com/icon-192.png" alt="GoReflexa" width="32" height="32" style="display: block; border-radius: 8px; border: 1px solid #2c2d31;" />
                        </td>
                        <td style="vertical-align: middle;">
                          <span style="font-size: 20px; line-height: 1.2; font-weight: 800; letter-spacing: -0.3px; color: #ffffff;">Go<span style="color: #e5a3a9;">Reflexa</span></span>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" style="vertical-align: middle;">
                    <span style="display: inline-block; padding: 4px 10px; border-radius: 999px; background-color: #1a1a1d; border: 1px solid #2c2d31; color: #e5a3a9; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px;">
                      ${escapedPurpose}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding: 28px 28px 24px 28px;">
              <h1 style="margin: 0 0 12px 0; font-size: 20px; line-height: 1.3; font-weight: 700; color: #18181b;">
                ${escapedHeadline}
              </h1>
              <p style="margin: 0 0 10px 0; font-size: 15px; line-height: 1.6; color: #27272a;">
                ${escapedGreeting}
              </p>
              <p style="margin: 0 0 22px 0; font-size: 15px; line-height: 1.6; color: #3f3f46;">
                ${escapedIntro}
              </p>
              <div role="region" aria-label="Verification code" style="background-color: #0b0b0c; border: 1px solid #2c2d31; border-radius: 12px; padding: 20px 16px; text-align: center; margin: 0 0 20px 0;">
                <div style="font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 1.2px; color: #a1a1aa; margin-bottom: 8px;">
                  One-Time Verification Code
                </div>
                <span style="font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace; font-size: 34px; line-height: 1.2; font-weight: 800; letter-spacing: 8px; color: #ffffff;">
                  ${escapedOtp}
                </span>
                <div style="font-size: 12px; font-weight: 600; color: #e5a3a9; margin-top: 10px;">
                  Expires in ${safeExpires} minutes &bull; Single-use only
                </div>
              </div>
              <div style="background-color: #fef2f2; border: 1px solid #fecaca; border-radius: 10px; padding: 12px 14px; margin: 0 0 16px 0;">
                <p style="margin: 0; font-size: 12.5px; line-height: 1.5; color: #7f1d1d;">
                  <strong>Security Notice:</strong> Never share this code with anyone. GoReflexa team members will never call, text, or email asking for your OTP.
                </p>
              </div>
              <p style="margin: 0 0 8px 0; font-size: 13px; line-height: 1.6; color: #52525b;">
                Requested for <strong style="color: #18181b;">${escapedRecipient}</strong>. If you did not initiate this request, you can safely ignore this message.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding: 16px 28px 22px 28px; background-color: #fafafa; border-top: 1px solid #e4e4e7;">
              <p style="margin: 0 0 6px 0; font-size: 12px; line-height: 1.5; color: #52525b; text-align: center;">
                Need help? Contact <a href="mailto:${escapedReplyTo}" style="color: #a63d46; text-decoration: underline;">${escapedReplyTo}</a>.
              </p>
              <p style="margin: 0; font-size: 11px; line-height: 1.5; color: #71717a; text-align: center;">
                &copy; ${year} GoReflexa &bull; goreflexa.com. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
};

export const buildSecurityNoticeEmailContent = ({
  recipientEmail,
  action,
  replyToAddress,
}: {
  recipientEmail: string;
  action: 'Password Changed' | 'Password Reset';
  replyToAddress: string;
}): BuiltOtpEmailContent => {
  const year = new Date().getFullYear();
  const subject = `GoReflexa Security Notice: ${action}`;
  const text = [
    `GoReflexa — ${action}`,
    '',
    `Your GoReflexa account password for ${recipientEmail} was just updated, and all previous sessions have been signed out.`,
    'If you did not make this change, reset your password immediately or contact ' + replyToAddress + '.',
    '',
    `© ${year} GoReflexa. All rights reserved.`,
  ].join('\n');

  const escapedEmail = escapeHtml(recipientEmail);
  const escapedAction = escapeHtml(action);
  const escapedReplyTo = escapeHtml(replyToAddress);

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f4f6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #18181b;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #f4f4f6; padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width: 540px; background-color: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; overflow: hidden;">
          <tr>
            <td style="background-color: #0b0b0c; padding: 20px 28px; border-bottom: 3px solid #a63d46;">
              <span style="font-size: 20px; font-weight: 800; color: #ffffff;">Go<span style="color: #e5a3a9;">Reflexa</span></span>
              <span style="float: right; font-size: 11px; font-weight: 700; color: #e5a3a9; text-transform: uppercase;">Security Alert</span>
            </td>
          </tr>
          <tr>
            <td style="padding: 26px 28px;">
              <h1 style="margin: 0 0 12px 0; font-size: 19px; color: #18181b;">${escapedAction}</h1>
              <p style="margin: 0 0 14px 0; font-size: 14.5px; line-height: 1.6; color: #27272a;">
                Your GoReflexa account password for <strong>${escapedEmail}</strong> was updated, and all previous active sessions have been signed out for your protection.
              </p>
              <p style="margin: 0; font-size: 13.5px; line-height: 1.6; color: #52525b;">
                If you did not perform this action, reset your password right away or contact <a href="mailto:${escapedReplyTo}" style="color: #a63d46; text-decoration: underline;">${escapedReplyTo}</a>.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding: 14px 28px; background-color: #fafafa; border-top: 1px solid #e4e4e7; text-align: center; font-size: 11px; color: #71717a;">
              &copy; ${year} GoReflexa &bull; goreflexa.com
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
};

interface DispatchPayload {
  recipientEmail: string;
  subject: string;
  text: string;
  html: string;
  purpose: string;
  idempotencyKey: string;
  sensitiveValues: string[];
  replyTo?: string;
}

const sendViaResend = async ({
  payload,
  cfg,
  resendKey,
}: {
  payload: DispatchPayload;
  cfg: MailerConfig;
  resendKey: string;
}): Promise<{ messageId: string }> => {
  const timeoutMs = Number(process.env.RESEND_TIMEOUT_MS) || DEFAULT_RESEND_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': payload.idempotencyKey,
      },
      body: JSON.stringify({
        from: cfg.resendFrom,
        to: [payload.recipientEmail],
        reply_to: payload.replyTo || cfg.replyToAddress,
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
      }),
      signal: controller.signal,
    });

    const resendData: any = await resendRes.json().catch(() => ({}));
    if (!resendRes.ok || !resendData?.id) {
      const code =
        resendRes.status === 401 || resendRes.status === 403
          ? 'RESEND_AUTH_OR_DOMAIN_FAILED'
          : resendRes.status === 429
          ? 'RESEND_RATE_LIMITED'
          : `RESEND_HTTP_${resendRes.status || 502}`;
      const safeErr = sanitizeLogMessage(
        resendData?.message || resendData?.name || `HTTP ${resendRes.status}`,
        [resendKey, ...payload.sensitiveValues]
      );
      throw new EmailDeliveryError(safeErr, code, resendRes.status || 502);
    }

    return { messageId: String(resendData.id) };
  } catch (err: any) {
    if (err instanceof EmailDeliveryError) {
      throw err;
    }
    const isAbort = err?.name === 'AbortError' || String(err?.message || '').toLowerCase().includes('abort');
    const safeErr = sanitizeLogMessage(err?.message || 'Resend network error', [
      resendKey,
      ...payload.sensitiveValues,
    ]);
    throw new EmailDeliveryError(
      isAbort ? `Resend API timed out after ${timeoutMs}ms` : safeErr,
      isAbort ? 'RESEND_TIMEOUT' : 'RESEND_NETWORK_ERROR',
      502
    );
  } finally {
    clearTimeout(timer);
  }
};

const sendViaGoogleSmtpBackup = async ({
  payload,
  cfg,
}: {
  payload: DispatchPayload;
  cfg: MailerConfig;
}): Promise<{ messageId: string; accepted: string[] }> => {
  const transporter = createTransporter(cfg);
  const messageId = generateMessageId(cfg.fromAddress);

  // Strictly bind SMTP RCPT TO exclusively to recipientEmail (never SMTP_USER / EMAIL_FROM)
  const info = await transporter.sendMail({
    from: cfg.from,
    to: payload.recipientEmail,
    replyTo: payload.replyTo || cfg.replyTo,
    messageId,
    envelope: {
      from: cfg.envelopeFrom,
      to: [payload.recipientEmail],
    },
    headers: {
      'Auto-Submitted': 'auto-generated',
      'X-Auto-Response-Suppress': 'All',
      'X-Entity-Ref-ID': payload.idempotencyKey,
    },
    subject: payload.subject,
    text: payload.text,
    html: payload.html,
  });

  const accepted = Array.isArray(info.accepted) ? info.accepted.map(String) : [];
  const rejected = Array.isArray(info.rejected) ? info.rejected.map(String) : [];

  if (rejected.length > 0 || accepted.length === 0) {
    console.error('[Mailer] Backup SMTP rejected recipient:', {
      recipient: maskEmail(payload.recipientEmail),
      accepted: accepted.map(maskEmail),
      rejected: rejected.map(maskEmail),
      response: sanitizeLogMessage(info.response, [cfg.pass, ...payload.sensitiveValues]),
      host: cfg.host,
      port: cfg.port,
    });
    throw new EmailDeliveryError(
      'Backup email server rejected the recipient address.',
      'SMTP_RECIPIENT_REJECTED',
      502
    );
  }

  return {
    messageId: info.messageId || messageId,
    accepted,
  };
};

const dispatchWithResendPrimaryAndSmtpBackup = async (
  payload: DispatchPayload
): Promise<EmailSendResult> => {
  const startTime = Date.now();
  const maskedRecipient = maskEmail(payload.recipientEmail);
  const now = Date.now();

  // Prune stale dedup entries
  for (const [key, entry] of completedDispatches.entries()) {
    if (entry.expiresAt <= now) {
      completedDispatches.delete(key);
    }
  }

  // Prevent duplicate delivery if identical dispatch was already completed inside dedup window
  const cached = completedDispatches.get(payload.idempotencyKey);
  if (cached && cached.expiresAt > now) {
    metricsState.duplicatePrevented += 1;
    pushDeliveryEvent({
      timestamp: new Date().toISOString(),
      event: 'deduplicated',
      primaryProvider: cached.result.primaryProvider,
      providerUsed: cached.result.providerUsed,
      fallbackUsed: cached.result.fallbackUsed,
      purpose: payload.purpose,
      recipient: maskedRecipient,
      messageId: cached.result.messageId,
    });
    return { ...cached.result, deduplicated: true };
  }

  const existingInFlight = inFlightDispatches.get(payload.idempotencyKey);
  if (existingInFlight) {
    metricsState.duplicatePrevented += 1;
    return existingInFlight;
  }

  const runDispatch = (async (): Promise<EmailSendResult> => {
    const summary = getMailerConfigSummary();
    if (!summary.configured) {
      const details = [
        summary.backup.missingFields.length ? `missing=[${summary.backup.missingFields.join(', ')}]` : '',
        summary.backup.placeholderFields.length
          ? `placeholder=[${summary.backup.placeholderFields.join(', ')}]`
          : '',
      ]
        .filter(Boolean)
        .join(' ');

      console.error(
        `[Mailer] Cannot send "${payload.purpose}" email to ${maskedRecipient}: Email delivery is not configured (RESEND_API_KEY missing and SMTP ${details}).`
      );
      throw new EmailDeliveryError(
        'Email service is not configured on the server. Configure RESEND_API_KEY or backup SMTP credentials and try again.',
        'EMAIL_SERVICE_NOT_CONFIGURED',
        503
      );
    }

    const cfg = resolveMailerConfig();
    const resendKey = getResendApiKey();
    const resendConfigured = Boolean(resendKey);
    const smtpConfigured = summary.backup.configured;

    let fallbackReason: string | undefined;

    // 1. Primary Provider: Resend API (service@goreflexa.com)
    if (resendConfigured) {
      metricsState.resendAttempts += 1;
      try {
        const resendResult = await sendViaResend({ payload, cfg, resendKey });
        const latencyMs = Date.now() - startTime;
        metricsState.resendSuccesses += 1;
        metricsState.totalDelivered += 1;
        metricsState.consecutiveFailures = 0;
        metricsState.lastSuccessAt = new Date().toISOString();
        metricsState.lastSuccessProvider = 'resend';

        pushDeliveryEvent({
          timestamp: metricsState.lastSuccessAt,
          event: 'sent',
          primaryProvider: 'resend',
          providerUsed: 'resend',
          fallbackUsed: false,
          purpose: payload.purpose,
          recipient: maskedRecipient,
          messageId: resendResult.messageId,
          latencyMs,
        });

        console.log(
          `[Mailer] Sent "${payload.purpose}" via Resend | from=${maskEmail(cfg.resendFromAddress)} | to=${maskedRecipient} | messageId=${resendResult.messageId} | latencyMs=${latencyMs}`
        );

        const result: EmailSendResult = {
          delivered: true,
          via: 'resend',
          primaryProvider: 'resend',
          providerUsed: 'resend',
          fallbackUsed: false,
          messageId: resendResult.messageId,
          recipient: payload.recipientEmail,
          accepted: [payload.recipientEmail],
          latencyMs,
        };
        completedDispatches.set(payload.idempotencyKey, {
          expiresAt: Date.now() + RECENT_DISPATCH_TTL_MS,
          result,
        });
        return result;
      } catch (resendErr: any) {
        metricsState.resendFailures += 1;
        const safeReason = sanitizeLogMessage(resendErr?.message, [resendKey, ...payload.sensitiveValues]);
        const errorCode = resendErr?.code || 'RESEND_DELIVERY_FAILED';
        fallbackReason = `${errorCode}: ${safeReason}`;

        pushDeliveryEvent({
          timestamp: new Date().toISOString(),
          event: 'provider_error',
          primaryProvider: 'resend',
          providerUsed: 'resend',
          fallbackUsed: smtpConfigured,
          purpose: payload.purpose,
          recipient: maskedRecipient,
          errorCode,
        });

        console.error('[Mailer] Primary Resend delivery failed:', {
          purpose: payload.purpose,
          to: maskedRecipient,
          from: maskEmail(cfg.resendFromAddress),
          errorCode,
          fallbackAvailable: smtpConfigured,
          error: safeReason,
        });

        if (metricsState.resendFailures >= 3) {
          console.warn(
            `[MailerAlert] Repeated Resend delivery failures detected (totalResendFailures=${metricsState.resendFailures}). Verify Resend API key and goreflexa.com domain status.`
          );
        }

        if (!smtpConfigured) {
          metricsState.totalFailed += 1;
          metricsState.consecutiveFailures += 1;
          metricsState.lastFailureAt = new Date().toISOString();
          metricsState.lastFailureCode = errorCode;

          pushDeliveryEvent({
            timestamp: metricsState.lastFailureAt,
            event: 'failed',
            primaryProvider: 'resend',
            fallbackUsed: false,
            purpose: payload.purpose,
            recipient: maskedRecipient,
            errorCode,
          });

          throw new EmailDeliveryError(
            'Unable to deliver verification email right now. Please try again later.',
            errorCode,
            502
          );
        }
      }
    }

    // 2. Automatic Backup Provider: Google Gmail SMTP (same payload, zero duplicate OTP regeneration)
    if (smtpConfigured) {
      metricsState.smtpAttempts += 1;
      try {
        const smtpResult = await sendViaGoogleSmtpBackup({ payload, cfg });
        const latencyMs = Date.now() - startTime;
        const fallbackUsed = resendConfigured;
        if (fallbackUsed) {
          metricsState.smtpFallbackSuccesses += 1;
        } else {
          metricsState.smtpDirectSuccesses += 1;
        }
        metricsState.totalDelivered += 1;
        metricsState.consecutiveFailures = 0;
        metricsState.lastSuccessAt = new Date().toISOString();
        metricsState.lastSuccessProvider = 'smtp';

        pushDeliveryEvent({
          timestamp: metricsState.lastSuccessAt,
          event: fallbackUsed ? 'fallback_sent' : 'sent',
          primaryProvider: resendConfigured ? 'resend' : 'smtp',
          providerUsed: 'smtp',
          fallbackUsed,
          purpose: payload.purpose,
          recipient: maskedRecipient,
          messageId: smtpResult.messageId,
          latencyMs,
        });

        console.log(
          `[Mailer] Sent "${payload.purpose}" via Google SMTP ${fallbackUsed ? '(AUTOMATIC BACKUP FAILOVER)' : '(DIRECT)'} | from=${maskEmail(cfg.fromAddress)} | to=${maskedRecipient} | messageId=${smtpResult.messageId} | latencyMs=${latencyMs}`
        );

        const result: EmailSendResult = {
          delivered: true,
          via: 'smtp',
          primaryProvider: resendConfigured ? 'resend' : 'smtp',
          providerUsed: 'smtp',
          fallbackUsed,
          ...(fallbackReason ? { fallbackReason } : {}),
          messageId: smtpResult.messageId,
          recipient: payload.recipientEmail,
          accepted: smtpResult.accepted,
          latencyMs,
        };
        completedDispatches.set(payload.idempotencyKey, {
          expiresAt: Date.now() + RECENT_DISPATCH_TTL_MS,
          result,
        });
        return result;
      } catch (smtpErr: any) {
        metricsState.smtpFailures += 1;
        metricsState.totalFailed += 1;
        metricsState.consecutiveFailures += 1;
        metricsState.lastFailureAt = new Date().toISOString();
        const smtpCode =
          smtpErr instanceof EmailDeliveryError
            ? smtpErr.code
            : smtpErr?.code === 'EAUTH' || smtpErr?.responseCode === 535
            ? 'SMTP_AUTH_FAILED'
            : 'SMTP_DELIVERY_FAILED';
        metricsState.lastFailureCode = smtpCode;

        const explanation = explainSmtpError(smtpErr, cfg, payload.sensitiveValues);
        console.error('[Mailer] Backup SMTP delivery FAILED:', {
          purpose: payload.purpose,
          to: maskedRecipient,
          host: cfg.host,
          port: cfg.port,
          secure: cfg.secure,
          user: maskEmail(cfg.user),
          from: maskEmail(cfg.fromAddress),
          envelopeFrom: maskEmail(cfg.envelopeFrom),
          code: smtpErr?.code,
          responseCode: smtpErr?.responseCode,
          errorCode: smtpCode,
          message: sanitizeLogMessage(smtpErr?.message, [cfg.pass, ...payload.sensitiveValues]),
          hint: explanation,
        });

        pushDeliveryEvent({
          timestamp: metricsState.lastFailureAt,
          event: 'failed',
          primaryProvider: resendConfigured ? 'resend' : 'smtp',
          fallbackUsed: resendConfigured,
          purpose: payload.purpose,
          recipient: maskedRecipient,
          errorCode: resendConfigured ? 'ALL_EMAIL_PROVIDERS_FAILED' : smtpCode,
        });

        if (metricsState.consecutiveFailures >= 3) {
          console.error(
            `[MailerAlert] ${metricsState.consecutiveFailures} consecutive email delivery failures across all providers.`
          );
        }

        throw new EmailDeliveryError(
          'Unable to deliver verification email right now. Please try again shortly or contact support.',
          resendConfigured ? 'ALL_EMAIL_PROVIDERS_FAILED' : smtpCode,
          502
        );
      }
    }

    throw new EmailDeliveryError(
      'Unable to deliver verification email right now. Please try again later.',
      'EMAIL_DELIVERY_FAILED',
      502
    );
  })();

  inFlightDispatches.set(payload.idempotencyKey, runDispatch);
  try {
    return await runDispatch;
  } finally {
    inFlightDispatches.delete(payload.idempotencyKey);
  }
};

export const sendOtpEmail = async ({
  to,
  otp,
  purpose = 'Password Reset',
  expiresMinutes = DEFAULT_OTP_EXPIRY_MINUTES,
  recipientName,
  templateType,
  idempotencyKey,
}: SendOtpOptions): Promise<EmailSendResult> => {
  const recipientEmail = String(to || '').trim().toLowerCase();
  if (!recipientEmail || hasHeaderInjection(recipientEmail) || !EMAIL_ADDRESS_REGEX.test(recipientEmail)) {
    throw new EmailDeliveryError(
      'A valid recipient email address is required to send an OTP.',
      'INVALID_RECIPIENT_EMAIL',
      400
    );
  }

  const cleanOtp = String(otp || '').trim();
  if (!/^\d{6}$/.test(cleanOtp)) {
    throw new EmailDeliveryError(
      'A valid 6-digit OTP code is required.',
      'INVALID_OTP_PAYLOAD',
      400
    );
  }

  const cfg = resolveMailerConfig();
  const { subject, text, html } = buildOtpEmailContent({
    recipientEmail,
    otp: cleanOtp,
    purpose,
    expiresMinutes,
    replyToAddress: cfg.replyToAddress,
    recipientName,
    templateType,
  });

  const derivedIdempotencyKey =
    idempotencyKey && idempotencyKey.trim()
      ? idempotencyKey.trim()
      : crypto
          .createHash('sha256')
          .update(`otp:${purpose}:${recipientEmail}:${cleanOtp}`)
          .digest('hex')
          .slice(0, 32);

  return dispatchWithResendPrimaryAndSmtpBackup({
    recipientEmail,
    subject,
    text,
    html,
    purpose,
    idempotencyKey: derivedIdempotencyKey,
    sensitiveValues: [cleanOtp],
  });
};

/**
 * Non-blocking security notice sent after a password reset or password change.
 * Never includes passwords or tokens. Uses Resend primary + Google SMTP backup.
 */
export const sendPasswordChangedEmail = async ({
  to,
  action = 'Password Changed',
}: {
  to: string;
  action?: 'Password Changed' | 'Password Reset';
}): Promise<boolean> => {
  const recipientEmail = String(to || '').trim().toLowerCase();
  if (!recipientEmail || !isValidEmailAddress(recipientEmail) || !isMailerConfigured()) {
    return false;
  }

  const cfg = resolveMailerConfig();
  const { subject, text, html } = buildSecurityNoticeEmailContent({
    recipientEmail,
    action,
    replyToAddress: cfg.replyToAddress,
  });

  const idempotencyKey = crypto
    .createHash('sha256')
    .update(`sec:${action}:${recipientEmail}:${Math.floor(Date.now() / 10000)}`)
    .digest('hex')
    .slice(0, 32);

  try {
    await dispatchWithResendPrimaryAndSmtpBackup({
      recipientEmail,
      subject,
      text,
      html,
      purpose: action,
      idempotencyKey,
      sensitiveValues: [],
    });
    return true;
  } catch {
    return false;
  }
};

export interface ContactQueryNotificationOptions {
  queryId: string;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  source?: string;
  submittedAt: Date;
}

/**
 * Notifies GoReflexa support team when a customer submits the website contact form.
 * Uses Resend primary + Google SMTP backup with deterministic idempotencyKey so duplicates are prevented.
 */
export const sendContactQueryNotificationEmail = async (
  opts: ContactQueryNotificationOptions
): Promise<EmailSendResult> => {
  const cfg = resolveMailerConfig();
  const supportEmailRaw =
    process.env.SUPPORT_NOTIFICATION_EMAIL || cfg.replyToAddress || DEFAULT_REPLY_TO_ADDRESS;
  const recipientEmail = String(supportEmailRaw).trim().toLowerCase();

  if (!recipientEmail || hasHeaderInjection(recipientEmail) || !EMAIL_ADDRESS_REGEX.test(recipientEmail)) {
    throw new EmailDeliveryError(
      'Support notification email address is invalid.',
      'INVALID_SUPPORT_EMAIL',
      500
    );
  }

  const cleanName = String(opts.name || '').replace(/[\r\n]+/g, ' ').trim();
  const cleanCustomerEmail = String(opts.email || '').replace(/[\r\n]+/g, '').trim().toLowerCase();
  const cleanPhone = String(opts.phone || '').replace(/[\r\n]+/g, ' ').trim();
  const cleanSubject = String(opts.subject || '').replace(/[\r\n]+/g, ' ').trim();
  const cleanMessage = String(opts.message || '').trim();
  const cleanSource = String(opts.source || 'Website Contact Form').replace(/[\r\n]+/g, ' ').trim();
  const formattedTime = (opts.submittedAt || new Date()).toISOString();
  const year = new Date().getFullYear();

  const emailSubject = `[GoReflexa Contact] ${cleanSubject} — ${cleanName}`.slice(0, 180);

  const text = [
    'New GoReflexa Contact Query',
    '',
    `Query ID: ${opts.queryId}`,
    `Source: ${cleanSource}`,
    `Submitted At: ${formattedTime}`,
    `Name: ${cleanName}`,
    `Email: ${cleanCustomerEmail}`,
    ...(cleanPhone ? [`Phone: ${cleanPhone}`] : []),
    `Subject: ${cleanSubject}`,
    '',
    'Message:',
    cleanMessage,
    '',
    'Manage this query in the GoReflexa Admin Dashboard: https://admin.goreflexa.com/contact-queries',
    `© ${year} GoReflexa`,
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(emailSubject)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f4f6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #18181b;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #f4f4f6; padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width: 580px; background-color: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; overflow: hidden;">
          <tr>
            <td style="background-color: #0b0b0c; padding: 20px 28px; border-bottom: 3px solid #a63d46;">
              <span style="font-size: 20px; font-weight: 800; color: #ffffff;">Go<span style="color: #e5a3a9;">Reflexa</span></span>
              <span style="float: right; font-size: 11px; font-weight: 700; color: #e5a3a9; text-transform: uppercase;">Contact Query</span>
            </td>
          </tr>
          <tr>
            <td style="padding: 26px 28px;">
              <h1 style="margin: 0 0 14px 0; font-size: 19px; color: #18181b;">New Website Contact Query</h1>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="font-size: 13.5px; color: #27272a; margin-bottom: 18px; border-collapse: collapse;">
                <tr><td style="padding: 6px 0; color: #71717a; width: 120px;">Name</td><td style="padding: 6px 0; font-weight: 600;">${escapeHtml(cleanName)}</td></tr>
                <tr><td style="padding: 6px 0; color: #71717a;">Email</td><td style="padding: 6px 0;"><a href="mailto:${escapeHtml(cleanCustomerEmail)}" style="color: #a63d46;">${escapeHtml(cleanCustomerEmail)}</a></td></tr>
                ${cleanPhone ? `<tr><td style="padding: 6px 0; color: #71717a;">Phone</td><td style="padding: 6px 0;">${escapeHtml(cleanPhone)}</td></tr>` : ''}
                <tr><td style="padding: 6px 0; color: #71717a;">Subject</td><td style="padding: 6px 0; font-weight: 600;">${escapeHtml(cleanSubject)}</td></tr>
                <tr><td style="padding: 6px 0; color: #71717a;">Source</td><td style="padding: 6px 0;">${escapeHtml(cleanSource)}</td></tr>
                <tr><td style="padding: 6px 0; color: #71717a;">Submitted</td><td style="padding: 6px 0;">${escapeHtml(formattedTime)}</td></tr>
              </table>
              <div style="background-color: #fafafa; border: 1px solid #e4e4e7; border-radius: 12px; padding: 16px; font-size: 14px; line-height: 1.6; color: #18181b; white-space: pre-wrap;">${escapeHtml(cleanMessage)}</div>
              <p style="margin: 18px 0 0 0; font-size: 12.5px; color: #52525b;">
                Review and update this query in the <a href="https://admin.goreflexa.com/contact-queries" style="color: #a63d46; font-weight: 600;">Admin Dashboard</a>.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding: 14px 28px; background-color: #fafafa; border-top: 1px solid #e4e4e7; text-align: center; font-size: 11px; color: #71717a;">
              &copy; ${year} GoReflexa &bull; Query ID: ${escapeHtml(opts.queryId)}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const idempotencyKey = crypto
    .createHash('sha256')
    .update(`contact-notify:${opts.queryId}`)
    .digest('hex')
    .slice(0, 32);

  return dispatchWithResendPrimaryAndSmtpBackup({
    recipientEmail,
    subject: emailSubject,
    text,
    html,
    purpose: 'Website Contact Query',
    idempotencyKey,
    sensitiveValues: [],
    replyTo: isValidEmailAddress(cleanCustomerEmail) ? cleanCustomerEmail : undefined,
  });
};

export interface ContactQueryReplyOptions {
  queryId: string;
  to: string;
  customerName: string;
  originalSubject: string;
  replySubject: string;
  replyMessage: string;
  adminName: string;
}

/**
 * Sends an admin response directly to a customer's email address for a contact query.
 */
export const sendContactQueryReplyEmail = async (
  opts: ContactQueryReplyOptions
): Promise<EmailSendResult> => {
  const recipientEmail = String(opts.to || '').trim().toLowerCase();
  if (!recipientEmail || hasHeaderInjection(recipientEmail) || !EMAIL_ADDRESS_REGEX.test(recipientEmail)) {
    throw new EmailDeliveryError(
      'A valid customer email address is required to send a reply.',
      'INVALID_RECIPIENT_EMAIL',
      400
    );
  }

  const cfg = resolveMailerConfig();
  const cleanSubject = String(opts.replySubject || `Re: ${opts.originalSubject}`)
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 180);
  const cleanReplyMessage = String(opts.replyMessage || '').trim();
  const cleanCustomerName = String(opts.customerName || 'there').replace(/[\r\n]+/g, ' ').trim();
  const cleanAdminName = String(opts.adminName || 'GoReflexa Support').replace(/[\r\n]+/g, ' ').trim();
  const year = new Date().getFullYear();

  const text = [
    `Hello ${cleanCustomerName},`,
    '',
    cleanReplyMessage,
    '',
    `Best regards,`,
    `${cleanAdminName} — GoReflexa Support`,
    `Support Email: ${cfg.replyToAddress}`,
    `© ${year} GoReflexa`,
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(cleanSubject)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f4f6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #18181b;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #f4f4f6; padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width: 560px; background-color: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; overflow: hidden;">
          <tr>
            <td style="background-color: #0b0b0c; padding: 20px 28px; border-bottom: 3px solid #a63d46;">
              <span style="font-size: 20px; font-weight: 800; color: #ffffff;">Go<span style="color: #e5a3a9;">Reflexa</span></span>
              <span style="float: right; font-size: 11px; font-weight: 700; color: #e5a3a9; text-transform: uppercase;">Support Reply</span>
            </td>
          </tr>
          <tr>
            <td style="padding: 26px 28px;">
              <p style="margin: 0 0 14px 0; font-size: 15px; color: #18181b;">Hello ${escapeHtml(cleanCustomerName)},</p>
              <div style="font-size: 14.5px; line-height: 1.65; color: #27272a; white-space: pre-wrap;">${escapeHtml(cleanReplyMessage)}</div>
              <p style="margin: 22px 0 0 0; font-size: 13.5px; color: #52525b;">
                Best regards,<br />
                <strong>${escapeHtml(cleanAdminName)}</strong> &bull; GoReflexa Support
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding: 14px 28px; background-color: #fafafa; border-top: 1px solid #e4e4e7; text-align: center; font-size: 11px; color: #71717a;">
              Reply to <a href="mailto:${escapeHtml(cfg.replyToAddress)}" style="color: #a63d46;">${escapeHtml(cfg.replyToAddress)}</a> &bull; &copy; ${year} GoReflexa
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const idempotencyKey = crypto
    .createHash('sha256')
    .update(`contact-reply:${opts.queryId}:${cleanSubject}:${cleanReplyMessage}:${Math.floor(Date.now() / 5000)}`)
    .digest('hex')
    .slice(0, 32);

  return dispatchWithResendPrimaryAndSmtpBackup({
    recipientEmail,
    subject: cleanSubject,
    text,
    html,
    purpose: 'Contact Query Reply',
    idempotencyKey,
    sensitiveValues: [],
    replyTo: cfg.replyToAddress,
  });
};

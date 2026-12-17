import crypto from 'crypto';
import nodemailer, { Transporter } from 'nodemailer';

export interface SendOtpOptions {
  to: string;
  otp: string;
  purpose?: string;
  expiresMinutes?: number;
}

export class EmailDeliveryError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, code: string = 'SMTP_DELIVERY_FAILED', statusCode: number = 502) {
    super(message);
    this.name = 'EmailDeliveryError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export const DEFAULT_SENDER_NAME = 'GoReflexa';
export const DEFAULT_SENDER_ADDRESS = 'noreply@goreflexa.com';
export const DEFAULT_REPLY_TO_ADDRESS = 'support@goreflexa.com';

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

/**
 * Parses a bare email address or RFC-5322 display-name mailbox string
 * (e.g., `"GoReflexa" <noreply@goreflexa.com>` or `GoReflexa <noreply@goreflexa.com>`)
 * while rejecting header injection, malformed addresses, and placeholder values.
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
  const formatted = effectiveDisplayName
    ? `"${escapeDisplayName(effectiveDisplayName)}" <${candidateAddress}>`
    : candidateAddress;

  return {
    displayName,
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

const sanitizeLogMessage = (
  rawMessage: unknown,
  secrets: Array<string | undefined> = []
): string => {
  let msg = String(rawMessage || 'Unknown SMTP error').replace(/[\r\n]+/g, ' ').trim();

  for (const secret of secrets) {
    if (secret && secret.trim().length > 0) {
      msg = msg.split(secret).join('[REDACTED]');
    }
  }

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
}

export interface MailerConfigSummary {
  configured: boolean;
  host: string;
  port: number;
  secure: boolean;
  maskedUser: string;
  from: string;
  replyTo: string;
  missingFields: string[];
  placeholderFields: string[];
}

/**
 * Resolves a validated SMTP envelope MAIL FROM address compatible with both
 * Gmail SMTP (requires authenticated Gmail account) and transactional SMTP
 * providers where SMTP_USER may be a non-email credential (e.g. "apikey").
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

/**
 * Generates an RFC-5322 Message-ID aligned to the validated sender domain.
 */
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

  const resolvedSender = parsedFrom || parsedUserSender || {
    displayName: DEFAULT_SENDER_NAME,
    address: DEFAULT_SENDER_ADDRESS,
    formatted: `"${DEFAULT_SENDER_NAME}" <${DEFAULT_SENDER_ADDRESS}>`,
  };

  const envelopeFrom = resolveEnvelopeFrom(host, user, resolvedSender.address);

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
    from: resolvedSender.formatted,
    fromAddress: resolvedSender.address,
    envelopeFrom,
    replyTo,
    replyToAddress,
  };
};

export const getMailerConfigSummary = (): MailerConfigSummary => {
  const cfg = resolveMailerConfig();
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

  return {
    configured: missingFields.length === 0 && placeholderFields.length === 0,
    host: cfg.host || '<unset>',
    port: cfg.port,
    secure: cfg.secure,
    maskedUser: isPlaceholderCredential(cfg.user) ? '<placeholder>' : maskEmail(cfg.user),
    from: cfg.from,
    replyTo: cfg.replyTo,
    missingFields,
    placeholderFields,
  };
};

export const isMailerConfigured = (): boolean => {
  return getMailerConfigSummary().configured;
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
    return `SMTP authentication failed for ${maskEmail(cfg.user)} on ${cfg.host}:${cfg.port}. For Gmail, use a 16-character Google App Password (with 2-Step Verification enabled) as SMTP_PASS and set SMTP_USER to your Gmail address.`;
  }
  if (code === 'ECONNECTION' || code === 'ETIMEDOUT' || code === 'ESOCKET' || code === 'ENOTFOUND') {
    return `Could not connect to SMTP server ${cfg.host}:${cfg.port} (secure=${cfg.secure}). Verify SMTP_HOST, SMTP_PORT (587 with SMTP_SECURE=false or 465 with SMTP_SECURE=true), and firewall/network access.`;
  }
  if (responseCode === 550 || responseCode === 553) {
    return `SMTP server rejected sender or recipient (${msg}). Verify EMAIL_FROM/SMTP_FROM matches your authenticated SMTP_USER or verified sending domain.`;
  }
  return `SMTP delivery failed (${code || responseCode || 'error'}): ${msg}`;
};

export const verifySmtpConnection = async (): Promise<{
  ok: boolean;
  summary: MailerConfigSummary;
  error?: string;
}> => {
  const summary = getMailerConfigSummary();
  if (!summary.configured) {
    const issues = [
      summary.missingFields.length ? `missing: ${summary.missingFields.join(', ')}` : '',
      summary.placeholderFields.length ? `placeholder values: ${summary.placeholderFields.join(', ')}` : '',
    ]
      .filter(Boolean)
      .join('; ');
    return {
      ok: false,
      summary,
      error: `SMTP is not configured (${issues}).`,
    };
  }

  const cfg = resolveMailerConfig();
  try {
    const transporter = createTransporter(cfg);
    await transporter.verify();
    return { ok: true, summary };
  } catch (err: any) {
    const reason = explainSmtpError(err, cfg);
    console.error('[Mailer] SMTP verification failed:', {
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

export const buildOtpEmailContent = ({
  recipientEmail,
  otp,
  purpose,
  expiresMinutes,
  replyToAddress,
}: {
  recipientEmail: string;
  otp: string;
  purpose: string;
  expiresMinutes: number;
  replyToAddress: string;
}): BuiltOtpEmailContent => {
  const cleanPurpose = String(purpose || 'Password Reset').replace(/[\r\n]+/g, ' ').trim() || 'Password Reset';
  const cleanOtp = String(otp || '').trim();
  const safeExpires = Number.isFinite(expiresMinutes) && expiresMinutes > 0 ? Math.floor(expiresMinutes) : 10;
  const year = new Date().getFullYear();

  const subject = `Your GoReflexa ${cleanPurpose} Code`;

  const text = [
    `GoReflexa — ${cleanPurpose}`,
    '',
    'Hello,',
    `Use the 6-digit verification code below for ${cleanPurpose}:`,
    '',
    `Verification code: ${cleanOtp}`,
    '',
    `This code was requested for ${recipientEmail} and expires in ${safeExpires} minutes. Never share this code with anyone.`,
    'If you did not request this code, you can safely ignore this email.',
    '',
    `Need help? Contact ${replyToAddress}.`,
    `© ${year} GoReflexa. All rights reserved.`,
  ].join('\n');

  const escapedPurpose = escapeHtml(cleanPurpose);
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
    Use your one-time verification code to complete your GoReflexa ${escapedPurpose.toLowerCase()}.
  </div>
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #f4f4f6; padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width: 520px; background-color: #ffffff; border: 1px solid #e4e4e7; border-radius: 12px; overflow: hidden;">
          <tr>
            <td style="padding: 28px 28px 8px 28px;">
              <h1 style="margin: 0; font-size: 22px; line-height: 1.3; font-weight: 700; color: #18181b;">
                <span style="color: #52525b;">Go</span>Reflexa
              </h1>
              <p style="margin: 6px 0 0 0; font-size: 14px; line-height: 1.5; font-weight: 600; color: #a63d46;">
                ${escapedPurpose}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding: 12px 28px 24px 28px;">
              <p style="margin: 0 0 12px 0; font-size: 15px; line-height: 1.6; color: #27272a;">
                Hello,
              </p>
              <p style="margin: 0 0 20px 0; font-size: 15px; line-height: 1.6; color: #27272a;">
                Use the 6-digit verification code below for <strong style="color: #18181b;">${escapedPurpose}</strong>:
              </p>
              <div role="region" aria-label="Verification code" style="background-color: #f8f8fa; border: 1px solid #d4d4d8; border-radius: 10px; padding: 18px 16px; text-align: center; margin: 0 0 20px 0;">
                <span style="font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace; font-size: 32px; line-height: 1.2; font-weight: 700; letter-spacing: 8px; color: #a63d46;">
                  ${escapedOtp}
                </span>
              </div>
              <p style="margin: 0 0 12px 0; font-size: 13px; line-height: 1.6; color: #3f3f46;">
                This code was requested for <strong style="color: #18181b;">${escapedRecipient}</strong> and expires in <strong style="color: #18181b;">${safeExpires} minutes</strong>. Never share this code with anyone.
              </p>
              <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #52525b;">
                If you did not request this code, you can safely ignore this email.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding: 16px 28px 24px 28px; border-top: 1px solid #e4e4e7;">
              <p style="margin: 0 0 8px 0; font-size: 12px; line-height: 1.5; color: #52525b; text-align: center;">
                Need help? Contact <a href="mailto:${escapedReplyTo}" style="color: #a63d46; text-decoration: underline;">${escapedReplyTo}</a>.
              </p>
              <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #71717a; text-align: center;">
                &copy; ${year} GoReflexa. All rights reserved.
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

export const sendOtpEmail = async ({
  to,
  otp,
  purpose = 'Password Reset',
  expiresMinutes = 10,
}: SendOtpOptions): Promise<{
  delivered: boolean;
  via: 'smtp' | 'console';
  messageId?: string;
  recipient: string;
  accepted?: string[];
}> => {
  const recipientEmail = String(to || '').trim().toLowerCase();
  if (!recipientEmail || hasHeaderInjection(recipientEmail) || !EMAIL_ADDRESS_REGEX.test(recipientEmail)) {
    throw new EmailDeliveryError(
      'A valid recipient email address is required to send an OTP.',
      'INVALID_RECIPIENT_EMAIL',
      400
    );
  }

  const maskedRecipient = maskEmail(recipientEmail);
  const summary = getMailerConfigSummary();

  if (!summary.configured) {
    const details = [
      summary.missingFields.length ? `missing=[${summary.missingFields.join(', ')}]` : '',
      summary.placeholderFields.length ? `placeholder=[${summary.placeholderFields.join(', ')}]` : '',
    ]
      .filter(Boolean)
      .join(' ');

    console.error(
      `[Mailer] Cannot send "${purpose}" OTP to ${maskedRecipient}: SMTP is not configured (${details}). Set valid SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, and SMTP_FROM/EMAIL_FROM.`
    );

    throw new EmailDeliveryError(
      'Email service is not configured on the server. Please configure valid SMTP credentials (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM) and try again.',
      'SMTP_NOT_CONFIGURED',
      503
    );
  }

  const cfg = resolveMailerConfig();
  try {
    const transporter = createTransporter(cfg);
    const { subject, text, html } = buildOtpEmailContent({
      recipientEmail,
      otp,
      purpose,
      expiresMinutes,
      replyToAddress: cfg.replyToAddress,
    });
    const messageId = generateMessageId(cfg.fromAddress);

    // Strictly bind SMTP RCPT TO exclusively to recipientEmail (never SMTP_USER / EMAIL_FROM)
    const info = await transporter.sendMail({
      from: cfg.from,
      to: recipientEmail,
      replyTo: cfg.replyTo,
      messageId,
      envelope: {
        from: cfg.envelopeFrom,
        to: [recipientEmail],
      },
      headers: {
        'Auto-Submitted': 'auto-generated',
        'X-Auto-Response-Suppress': 'All',
        'X-Entity-Ref-ID': crypto.randomUUID(),
      },
      subject,
      text,
      html,
    });

    const accepted = Array.isArray(info.accepted) ? info.accepted.map(String) : [];
    const rejected = Array.isArray(info.rejected) ? info.rejected.map(String) : [];

    if (rejected.length > 0 || accepted.length === 0) {
      console.error('[Mailer] SMTP rejected recipient:', {
        recipient: maskedRecipient,
        accepted: accepted.map(maskEmail),
        rejected: rejected.map(maskEmail),
        response: sanitizeLogMessage(info.response, [cfg.pass, otp]),
        host: cfg.host,
        port: cfg.port,
      });
      throw new EmailDeliveryError(
        'Email server rejected the recipient address. Please verify your email address and try again.',
        'SMTP_RECIPIENT_REJECTED',
        502
      );
    }

    const deliveredMessageId = info.messageId || messageId;
    console.log(
      `[Mailer] Sent "${purpose}" OTP | from=${maskEmail(cfg.fromAddress)} | to=${maskedRecipient} | accepted=[${accepted
        .map(maskEmail)
        .join(', ')}] | messageId=${deliveredMessageId}`
    );
    return {
      delivered: true,
      via: 'smtp',
      messageId: deliveredMessageId,
      recipient: recipientEmail,
      accepted,
    };
  } catch (err: any) {
    if (err instanceof EmailDeliveryError) {
      throw err;
    }

    const explanation = explainSmtpError(err, cfg, [otp]);
    console.error('[Mailer] SMTP delivery FAILED:', {
      purpose,
      to: maskedRecipient,
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      user: maskEmail(cfg.user),
      from: maskEmail(cfg.fromAddress),
      envelopeFrom: maskEmail(cfg.envelopeFrom),
      code: err?.code,
      responseCode: err?.responseCode,
      command: err?.command,
      message: sanitizeLogMessage(err?.message, [cfg.pass, otp]),
      hint: explanation,
    });

    throw new EmailDeliveryError(
      'Unable to deliver verification email right now. Please try again later or contact support.',
      err?.code === 'EAUTH' || err?.responseCode === 535 ? 'SMTP_AUTH_FAILED' : 'SMTP_DELIVERY_FAILED',
      502
    );
  }
};

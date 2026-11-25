import nodemailer, { Transporter } from 'nodemailer';

interface SendOtpOptions {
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

const isPlaceholderCredential = (val?: string): boolean => {
  if (!val) return true;
  const v = val.trim().toLowerCase();
  return (
    !v ||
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

const maskEmail = (email?: string): string => {
  if (!email) return '<unset>';
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 1) return '***';
  return `${trimmed[0]}***${trimmed.slice(atIndex)}`;
};

export interface MailerConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

export interface MailerConfigSummary {
  configured: boolean;
  host: string;
  port: number;
  secure: boolean;
  maskedUser: string;
  from: string;
  missingFields: string[];
  placeholderFields: string[];
}

const resolveMailerConfig = (): MailerConfig => {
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
  const from =
    rawFrom && !isPlaceholderCredential(rawFrom)
      ? rawFrom
      : user && !isPlaceholderCredential(user)
      ? `"GoReflexa" <${user}>`
      : '"GoReflexa" <noreply@goreflexa.com>';

  return { host, port, secure, user, pass, from };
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

const explainSmtpError = (err: any, cfg: MailerConfig): string => {
  const code = err?.code || '';
  const responseCode = err?.responseCode;
  const msg = String(err?.message || 'Unknown SMTP error');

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
      message: err?.message,
    });
    return { ok: false, summary, error: reason };
  }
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
  if (!recipientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(recipientEmail)) {
    throw new EmailDeliveryError(
      'A valid recipient email address is required to send an OTP.',
      'INVALID_RECIPIENT_EMAIL',
      400
    );
  }

  const summary = getMailerConfigSummary();
  const allowConsoleFallback = process.env.ALLOW_CONSOLE_OTP_FALLBACK === 'true';

  if (!summary.configured) {
    const details = [
      summary.missingFields.length ? `missing=[${summary.missingFields.join(', ')}]` : '',
      summary.placeholderFields.length ? `placeholder=[${summary.placeholderFields.join(', ')}]` : '',
    ]
      .filter(Boolean)
      .join(' ');

    console.error(
      `[Mailer] Cannot send "${purpose}" OTP to ${recipientEmail}: SMTP is not configured (${details}). Set valid SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, and EMAIL_FROM in backend/.env.`
    );

    if (allowConsoleFallback && process.env.NODE_ENV !== 'production') {
      console.log(`\n======================================================`);
      console.log(`[GOREFLEXA AUTH OTP - EXPLICIT CONSOLE FALLBACK]`);
      console.log(`Recipient : ${recipientEmail}`);
      console.log(`Purpose   : ${purpose}`);
      console.log(`OTP Code  : ${otp}`);
      console.log(`Valid for : ${expiresMinutes} minutes`);
      console.log(`======================================================\n`);
      return { delivered: true, via: 'console', recipient: recipientEmail };
    }

    throw new EmailDeliveryError(
      'Email service is not configured on the server. Please configure valid SMTP credentials (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM) and try again.',
      'SMTP_NOT_CONFIGURED',
      503
    );
  }

  const cfg = resolveMailerConfig();
  try {
    const transporter = createTransporter(cfg);

    const textBody = [
      `GoReflexa — ${purpose}`,
      '',
      `Recipient: ${recipientEmail}`,
      `Your 6-digit verification code is: ${otp}`,
      '',
      `This code expires in ${expiresMinutes} minutes. Never share this code with anyone.`,
      'If you did not request this code, you can safely ignore this email.',
    ].join('\n');

    const htmlBody = `
      <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 28px; border: 1px solid #2C2D31; border-radius: 16px; background-color: #141416; color: #FFFFFF;">
        <h2 style="color: #FFFFFF; margin: 0 0 8px 0; font-size: 22px;"><span style="color: #8A8D93;">Go</span>Reflexa</h2>
        <p style="color: #A5A8AE; font-size: 14px; margin: 12px 0;">Hello,</p>
        <p style="color: #A5A8AE; font-size: 14px; line-height: 1.6;">Use the 6-digit verification code below for <strong style="color: #FFFFFF;">${purpose}</strong>:</p>
        <div style="background: #0B0B0C; border: 1px solid #2C2D31; border-radius: 12px; padding: 18px; text-align: center; font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #A63D46; margin: 22px 0;">
          ${otp}
        </div>
        <p style="color: #8A8D93; font-size: 12px; line-height: 1.5;">This code was requested for <strong style="color: #FFFFFF;">${recipientEmail}</strong> and expires in <strong>${expiresMinutes} minutes</strong>. Never share this code with anyone.</p>
        <hr style="border: none; border-top: 1px solid #2C2D31; margin: 20px 0;" />
        <p style="color: #5A5D64; font-size: 11px; text-align: center; margin: 0;">&copy; ${new Date().getFullYear()} GoReflexa. All rights reserved.</p>
      </div>
    `;

    // Strictly bind SMTP RCPT TO exclusively to recipientEmail (never SMTP_USER / EMAIL_FROM)
    const info = await transporter.sendMail({
      from: cfg.from,
      to: recipientEmail,
      envelope: {
        from: cfg.user,
        to: [recipientEmail],
      },
      subject: `Your GoReflexa ${purpose} Code: ${otp}`,
      text: textBody,
      html: htmlBody,
    });

    const accepted = Array.isArray(info.accepted) ? info.accepted.map(String) : [];
    const rejected = Array.isArray(info.rejected) ? info.rejected.map(String) : [];

    if (rejected.length > 0 || accepted.length === 0) {
      console.error('[Mailer] SMTP rejected recipient:', {
        recipientEmail,
        accepted,
        rejected,
        response: info.response,
        host: cfg.host,
        port: cfg.port,
      });
      throw new EmailDeliveryError(
        'Email server rejected the recipient address. Please verify your email address and try again.',
        'SMTP_RECIPIENT_REJECTED',
        502
      );
    }

    console.log(
      `[Mailer] Sent "${purpose}" OTP | from=${cfg.from} | to=${recipientEmail} | accepted=[${accepted.join(', ')}] | messageId=${info.messageId}`
    );
    return { delivered: true, via: 'smtp', messageId: info.messageId, recipient: recipientEmail, accepted };
  } catch (err: any) {
    if (err instanceof EmailDeliveryError) {
      throw err;
    }

    const explanation = explainSmtpError(err, cfg);
    console.error('[Mailer] SMTP delivery FAILED:', {
      purpose,
      to,
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      user: maskEmail(cfg.user),
      from: cfg.from,
      code: err?.code,
      responseCode: err?.responseCode,
      command: err?.command,
      message: err?.message,
      hint: explanation,
    });

    throw new EmailDeliveryError(
      'Unable to deliver verification email right now. Please try again later or contact support.',
      err?.code === 'EAUTH' || err?.responseCode === 535 ? 'SMTP_AUTH_FAILED' : 'SMTP_DELIVERY_FAILED',
      502
    );
  }
};

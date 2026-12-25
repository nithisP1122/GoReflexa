import dotenv from 'dotenv';
import path from 'path';
import net from 'net';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import {
  getMailerConfigSummary,
  getEmailDeliveryMetrics,
  verifySmtpConnection,
  sendOtpEmail,
} from '../config/mailer';

const testTcp = (host: string, port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const sock = net.createConnection({ host, port, timeout: 8000 }, () => {
      sock.destroy();
      resolve(true);
    });
    sock.on('error', () => resolve(false));
    sock.on('timeout', () => {
      sock.destroy();
      resolve(false);
    });
  });

async function run() {
  const recipient = process.argv[2];
  const summary = getMailerConfigSummary();

  console.log('\n=== GoReflexa Email Infrastructure Diagnostic (Resend Primary + Gmail SMTP Backup) ===');
  console.log('Primary (Resend):', summary.primary.configured ? `CONFIGURED (${summary.primary.from})` : 'NOT CONFIGURED');
  console.log(
    'Backup (SMTP)   :',
    summary.backup.configured
      ? `CONFIGURED (${summary.backup.host}:${summary.backup.port}, user=${summary.backup.maskedUser})`
      : `NOT CONFIGURED (missing=[${summary.backup.missingFields.join(', ')}], placeholder=[${summary.backup.placeholderFields.join(', ')}])`
  );

  if (summary.backup.configured && summary.backup.host !== '<unset>') {
    const reachable = await testTcp(summary.backup.host, summary.backup.port);
    console.log(`SMTP TCP Reachable (${summary.backup.host}:${summary.backup.port}):`, reachable ? 'YES' : 'NO');
    const verifyRes = await verifySmtpConnection();
    console.log('Backup SMTP Auth  :', verifyRes.ok ? 'PASS' : `FAIL (${verifyRes.error})`);
  }

  if (recipient) {
    const testOtp = String(Math.floor(100000 + Math.random() * 900000));
    console.log(`\nSending test OTP email to ${recipient}...`);
    const result = await sendOtpEmail({
      to: recipient,
      otp: testOtp,
      purpose: 'Account Verification',
      templateType: 'register_verification',
      expiresMinutes: 5,
    });
    console.log('[PASS] Test email sent successfully!', {
      providerUsed: result.providerUsed,
      fallbackUsed: result.fallbackUsed,
      messageId: result.messageId,
      latencyMs: result.latencyMs,
    });
    console.log('Metrics:', getEmailDeliveryMetrics());
  } else if (!summary.configured) {
    console.error('\n[FAIL] Neither Resend nor backup SMTP is configured.');
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('\n[FAIL] Test email delivery error:', err?.message || err);
  process.exit(1);
});

import dotenv from 'dotenv';
import path from 'path';
import net from 'net';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import { getMailerConfigSummary, verifySmtpConnection, sendOtpEmail } from '../config/mailer';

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

  console.log('\n=== GoReflexa SMTP Diagnostic & Delivery Test ===');
  console.log('SMTP_HOST   :', summary.host);
  console.log('SMTP_PORT   :', summary.port);
  console.log('SMTP_SECURE :', summary.secure);
  console.log('SMTP_USER   :', summary.maskedUser);
  console.log('EMAIL_FROM  :', summary.from);
  console.log('Configured  :', summary.configured);
  if (summary.missingFields.length > 0) {
    console.log('Missing     :', summary.missingFields.join(', '));
  }
  if (summary.placeholderFields.length > 0) {
    console.log('Placeholders:', summary.placeholderFields.join(', '));
  }

  if (summary.host && summary.host !== '<unset>') {
    const reachable = await testTcp(summary.host, summary.port);
    console.log(`TCP Reachable (${summary.host}:${summary.port}):`, reachable ? 'YES' : 'NO');
  }

  const verifyRes = await verifySmtpConnection();
  if (!verifyRes.ok) {
    console.error('\n[FAIL] SMTP Verification Failed:', verifyRes.error);
    process.exit(1);
  }
  console.log('\n[PASS] SMTP authentication & TLS handshake succeeded!');

  if (recipient) {
    const testOtp = String(Math.floor(100000 + Math.random() * 900000));
    console.log(`\nSending test OTP email to ${recipient}...`);
    const result = await sendOtpEmail({
      to: recipient,
      otp: testOtp,
      purpose: 'SMTP Delivery Verification',
      expiresMinutes: 10,
    });
    console.log('[PASS] Test email sent successfully!', {
      via: result.via,
      messageId: result.messageId,
      to: recipient,
    });
  } else {
    console.log('\nTip: Pass an email address to test real inbox delivery:');
    console.log('  npm run test:smtp -- your-email@example.com');
  }
}

run().catch((err) => {
  console.error('\n[FAIL] Test email delivery error:', err?.message || err);
  process.exit(1);
});

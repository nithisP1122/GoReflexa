import dotenv from 'dotenv';
dotenv.config();

import crypto from 'crypto';
import { connectDB } from '../config/db';
import { AdminInvitation } from '../models/AdminInvitation';
import { AdminAction } from '../models/AdminAction';
import { User } from '../models/User';

async function main() {
  const args = process.argv.slice(2);
  const emailArg = args.find((a) => a.startsWith('--email='))?.split('=')[1] || args[0];
  const hoursArg = args.find((a) => a.startsWith('--hours='))?.split('=')[1] || args[1] || '48';

  if (!emailArg || !emailArg.includes('@')) {
    console.error('Usage: npx tsx src/utils/generateAdminInvite.ts <invitedEmail> [expiryHours]');
    console.error('Example: npx tsx src/utils/generateAdminInvite.ts newadmin@goreflexa.com 48');
    process.exit(1);
  }

  const invitedEmail = emailArg.trim().toLowerCase();
  const expiryHours = Math.max(1, Math.min(720, parseInt(hoursArg, 10) || 48));

  await connectDB();

  // Find system admin
  const superAdmin = await User.findOne({ role: 'admin' });

  // Generate cryptographically random code: ADM-XXXX-XXXX-XXXX
  const b1 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const b2 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const b3 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const plaintextCode = `ADM-${b1}-${b2}-${b3}`;

  const codeHash = crypto.createHash('sha256').update(plaintextCode).digest('hex');
  const codePrefix = `ADM-${b1}...`;
  const expiresAt = new Date(Date.now() + expiryHours * 3600 * 1000);

  const invitation = await AdminInvitation.create({
    codeHash,
    codePrefix,
    invitedEmail,
    role: 'admin',
    status: 'pending',
    expiresAt,
    createdBy: superAdmin?._id || null,
    createdByName: superAdmin?.name || 'System Super-Admin',
    createdByEmail: superAdmin?.email || 'admin@goreflexa.com',
  });

  try {
    await AdminAction.create({
      admin: superAdmin?._id || null,
      adminName: superAdmin?.name || 'System Super-Admin',
      adminEmail: superAdmin?.email || 'admin@goreflexa.com',
      actionType: 'Admin Invitation Generated (CLI)',
      actionDate: new Date(),
      reviewStatus: 'Approved',
      rejectionReason: `CLI generated invitation for ${invitedEmail} (Prefix: ${codePrefix})`,
    });
  } catch (e) {}

  console.log('================================================================');
  console.log('🔐 GOREFLEXA ADMINISTRATOR INVITATION CODE GENERATED');
  console.log('================================================================');
  console.log(`Invited Email:    ${invitedEmail}`);
  console.log(`Invitation Code:  ${plaintextCode}`);
  console.log(`Code Prefix:      ${codePrefix}`);
  console.log(`Expires At:       ${expiresAt.toISOString()} (${expiryHours} hours)`);
  console.log(`Status:           PENDING`);
  console.log('----------------------------------------------------------------');
  console.log('⚠️  IMPORTANT SECURITY NOTICE:');
  console.log('This code is cryptographically hashed (SHA-256) in the database.');
  console.log('It will NEVER be shown again. Securely deliver it to the invited admin.');
  console.log('================================================================');

  process.exit(0);
}

main().catch((err) => {
  console.error('Error generating invitation:', err);
  process.exit(1);
});

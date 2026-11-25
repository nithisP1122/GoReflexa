import dotenv from 'dotenv';
dotenv.config();

import { connectDB } from '../config/db';
import { User } from '../models/User';

async function main() {
  const args = process.argv.slice(2);
  const emailArg = args.find((a) => a.startsWith('--email='))?.split('=')[1];
  const idArg = args.find((a) => a.startsWith('--id='))?.split('=')[1];
  const roleArg = args.find((a) => a.startsWith('--role='))?.split('=')[1] || 'developer';
  const listArg = args.includes('--list');

  await connectDB();

  if (listArg) {
    const users = await User.find({})
      .select('_id name email username role subscriptionStatus createdAt')
      .sort({ createdAt: -1 })
      .limit(20);
    console.log('\n--- Recent Accounts in GoReflexa Database ---');
    console.table(
      users.map((u) => ({
        ID: u._id.toString(),
        Name: u.name,
        Email: u.email,
        Username: u.username,
        Role: u.role,
        Subscription: u.subscriptionStatus,
        Created: u.createdAt ? new Date(u.createdAt).toLocaleString() : '',
      }))
    );
    process.exit(0);
  }

  const validRoles = ['user', 'admin', 'super_admin', 'developer'];
  if (!validRoles.includes(roleArg)) {
    console.error(`Invalid role: "${roleArg}". Must be one of: ${validRoles.join(', ')}`);
    process.exit(1);
  }

  if (!emailArg && !idArg) {
    console.log('Usage:');
    console.log('  npx tsx src/utils/manageUserRole.ts --list');
    console.log('  npx tsx src/utils/manageUserRole.ts --email=developer@goreflexa.com --role=developer');
    console.log('  npx tsx src/utils/manageUserRole.ts --id=<userId> --role=super_admin');
    process.exit(1);
  }

  const query: any = {};
  if (emailArg) query.email = emailArg.trim().toLowerCase();
  if (idArg) query._id = idArg.trim();

  const user = await User.findOne(query);
  if (!user) {
    console.error(`User not found with query: ${JSON.stringify(query)}`);
    process.exit(1);
  }

  const previousRole = user.role;
  user.role = roleArg as any;
  await user.save();

  console.log(`\n✅ Role successfully updated for user:`);
  console.log(`   Name:     ${user.name}`);
  console.log(`   Email:    ${user.email}`);
  console.log(`   Username: ${user.username}`);
  console.log(`   Previous Role: ${previousRole}`);
  console.log(`   New Role:      ${user.role}`);
  console.log(`   Developer/SuperAdmin Bypass: ${['developer', 'super_admin', 'admin'].includes(user.role) ? 'YES (Full Permanent Access)' : 'NO (Normal Subscription Rules)'}\n`);

  process.exit(0);
}

main().catch((err) => {
  console.error('Error running manageUserRole:', err);
  process.exit(1);
});

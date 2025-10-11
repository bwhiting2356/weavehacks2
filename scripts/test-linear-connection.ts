#!/usr/bin/env tsx

// Load environment variables BEFORE any other imports
import { config } from 'dotenv';
import { resolve } from 'path';
config({ path: resolve(__dirname, '../.env') });

async function main() {
  console.log('🔍 Testing Linear API connection...\n');

  // Import after env is loaded
  const { getCurrentUser } = await import('../src/lib/integrations/linear-client');

  try {
    const user = await getCurrentUser();

    if (user) {
      console.log('✅ Linear API connection successful!\n');
      console.log('User Details:');
      console.log('  ID:', user.id);
      console.log('  Name:', user.name);
      console.log('  Email:', user.email);
      console.log('\n📝 Save this User ID to use as LINEAR_BOT_USER_ID if needed.');
    } else {
      console.error('❌ Failed to fetch user details');
      process.exit(1);
    }
  } catch (error) {
    console.error('❌ Error testing Linear connection:', error);
    process.exit(1);
  }
}

main();

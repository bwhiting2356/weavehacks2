#!/usr/bin/env tsx

// Load environment variables BEFORE any other imports
import { config } from 'dotenv';
import { resolve } from 'path';
config({ path: resolve(__dirname, '../.env') });

async function main() {
  console.log('🔍 Testing Daytona SDK connection...\n');

  try {
    // Import after env is loaded
    const { testDaytonaConnection } = await import('../src/lib/integrations/daytona-client');

    const success = await testDaytonaConnection();

    if (success) {
      console.log('\n✅ Daytona SDK integration working!');
    } else {
      console.error('\n❌ Daytona SDK test failed');
      process.exit(1);
    }
  } catch (error) {
    console.error('❌ Error testing Daytona connection:', error);
    process.exit(1);
  }
}

main();

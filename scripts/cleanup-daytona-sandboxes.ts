#!/usr/bin/env tsx

// Load environment variables BEFORE any other imports
import { config } from 'dotenv';
import { resolve } from 'path';
config({ path: resolve(__dirname, '../.env') });

import { Daytona } from '@daytonaio/sdk';

async function main() {
  if (!process.env.DAYTONA_API_KEY) {
    console.error('❌ DAYTONA_API_KEY is required');
    process.exit(1);
  }

  const daytona = new Daytona({ apiKey: process.env.DAYTONA_API_KEY.trim() });

  console.log('🔍 Listing all Daytona sandboxes...\n');

  try {
    // List all sandboxes (paginated)
    let page = 1;
    let allSandboxes: any[] = [];
    let hasMore = true;

    while (hasMore) {
      const result = await daytona.list(undefined, page, 100);
      allSandboxes = allSandboxes.concat(result.items);

      if (result.items.length < 100 || page * 100 >= result.total) {
        hasMore = false;
      } else {
        page++;
      }
    }

    if (allSandboxes.length === 0) {
      console.log('✅ No sandboxes found. Disk quota should be clear.');
      return;
    }

    console.log(`Found ${allSandboxes.length} sandbox(es):\n`);

    for (const sandbox of allSandboxes) {
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log('Sandbox ID:', sandbox.id);
      console.log('Name:', sandbox.name || '(unnamed)');
      console.log('Status:', sandbox.state);
      console.log('Created:', new Date(sandbox.createdAt).toLocaleString());
      console.log('');
    }

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`\nTotal: ${allSandboxes.length} sandbox(es)`);

    // Ask if user wants to delete all
    console.log('\nTo delete all sandboxes, run:');
    console.log('tsx scripts/cleanup-daytona-sandboxes.ts --delete-all');

    // Check for --delete-all flag
    if (process.argv.includes('--delete-all')) {
      console.log('\n🗑️  Deleting all sandboxes...\n');

      for (const sandbox of allSandboxes) {
        try {
          console.log(`Deleting sandbox ${sandbox.id} (${sandbox.name || 'unnamed'})...`);
          await daytona.delete(sandbox, 60);
          console.log(`✅ Deleted ${sandbox.id}`);
        } catch (error: any) {
          console.error(`❌ Failed to delete ${sandbox.id}:`, error.message);
        }
      }

      console.log('\n✅ Cleanup complete!');
    }

  } catch (error: any) {
    console.error('❌ Error listing sandboxes:', error.message);
    console.error('Full error:', error);
    process.exit(1);
  }
}

main();

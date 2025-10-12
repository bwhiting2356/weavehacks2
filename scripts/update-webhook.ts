#!/usr/bin/env tsx

// Load environment variables BEFORE any other imports
import { config } from 'dotenv';
import { resolve } from 'path';
config({ path: resolve(__dirname, '../.env') });

import { LinearClient } from '@linear/sdk';

async function main() {
  const newUrl = process.argv[2];
  const webhookId = process.argv[3];

  if (!newUrl || !webhookId) {
    console.error('Usage: tsx scripts/update-webhook.ts <new-url> <webhook-id>');
    console.log('\nRun "tsx scripts/list-webhooks.ts" to see webhook IDs');
    process.exit(1);
  }

  const client = new LinearClient({ apiKey: process.env.LINEAR_API_KEY! });

  console.log(`Updating webhook ${webhookId}...`);
  console.log(`New URL: ${newUrl}\n`);

  try {
    await client.webhookUpdate(webhookId, { url: newUrl });
    console.log('✅ Webhook updated successfully!');
  } catch (error: any) {
    console.error('❌ Error updating webhook:', error.message);
    process.exit(1);
  }
}

main();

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
    // The Linear SDK doesn't have a direct webhookUpdate method
    // You need to delete and recreate, or update via GraphQL
    const webhook = await client.webhook(webhookId);
    console.log('Current webhook:', await webhook);
    console.log('\n⚠️  Linear SDK does not support direct webhook updates.');
    console.log('You need to delete and recreate the webhook, or use the Linear app UI.');
  } catch (error: any) {
    console.error('❌ Error fetching webhook:', error.message);
    process.exit(1);
  }
}

main();

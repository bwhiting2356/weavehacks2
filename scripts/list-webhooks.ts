#!/usr/bin/env tsx

// Load environment variables BEFORE any other imports
import { config } from 'dotenv';
import { resolve } from 'path';
config({ path: resolve(__dirname, '../.env') });

import { LinearClient } from '@linear/sdk';

async function main() {
  const client = new LinearClient({ apiKey: process.env.LINEAR_API_KEY! });

  console.log('Fetching Linear webhooks...\n');

  try {
    const webhooks = await client.webhooks();

    console.log('Linear Webhooks:\n');

    for (const webhook of webhooks.nodes) {
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log('Webhook ID:', webhook.id);
      console.log('URL:', webhook.url);
      console.log('Enabled:', webhook.enabled);
      console.log('Resource Types:', webhook.resourceTypes.join(', '));
      console.log('Created:', new Date(webhook.createdAt).toLocaleString());
      console.log('');
    }

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`\nTotal webhooks: ${webhooks.nodes.length}`);

    if (webhooks.nodes.length === 0) {
      console.log('\n⚠️  No webhooks configured. Create one in Linear:');
      console.log('   Settings → Administration → API → Webhooks');
    }

  } catch (error: any) {
    console.error('Error fetching webhooks:', error.message);
    process.exit(1);
  }
}

main();

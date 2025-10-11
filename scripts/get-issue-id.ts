#!/usr/bin/env tsx

// Load environment variables BEFORE any other imports
import { config } from 'dotenv';
import { resolve } from 'path';
config({ path: resolve(__dirname, '../.env') });

import { LinearClient } from '@linear/sdk';

async function main() {
  const client = new LinearClient({ apiKey: process.env.LINEAR_API_KEY! });

  // Get issue number from command line
  const issueNumber = process.argv[2];

  if (!issueNumber) {
    console.error('Usage: tsx scripts/get-issue-id.ts <issue-number>');
    process.exit(1);
  }

  const num = parseInt(issueNumber.replace('WEA-', ''));

  const issues = await client.issues({
    filter: {
      number: { eq: num }
    }
  });

  const issue = issues.nodes[0];

  if (issue) {
    console.log(issue.id);
  } else {
    console.error('Issue not found');
    process.exit(1);
  }
}

main();

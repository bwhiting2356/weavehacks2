#!/usr/bin/env tsx
/**
 * Test script for multi-agent delegation
 *
 * This script tests the hierarchical agent pattern where:
 * - Example Agent acts as the orchestrator
 * - Orders Agent is a specialized subagent
 * - Example Agent delegates order queries to Orders Agent
 */

import { exampleAgent } from '../src/lib/agents/example-agent';
import { ordersAgent } from '../src/lib/agents/orders-agent';
import type { MessageHistory } from '../src/lib/types/messages';

// Test cases
const testCases = [
  {
    name: 'Direct order query - should delegate to Orders Agent',
    messages: [
      { role: 'user' as const, content: 'What is the status of order ORD-001?' }
    ]
  },
  {
    name: 'Customer name query - should delegate to Orders Agent',
    messages: [
      { role: 'user' as const, content: 'Can you check the order for Alice Johnson?' }
    ]
  },
  {
    name: 'General query - should NOT delegate',
    messages: [
      { role: 'user' as const, content: 'What is the weather today?' }
    ]
  },
  {
    name: 'Direct test of Orders Agent tool',
    messages: [
      { role: 'user' as const, content: 'Show me all orders' }
    ],
    useOrdersAgent: true
  }
];

async function runTest(testCase: typeof testCases[0]) {
  console.log(`\n${'='.repeat(80)}`);
  console.log(`TEST: ${testCase.name}`);
  console.log('='.repeat(80));

  const agent = testCase.useOrdersAgent ? ordersAgent : exampleAgent;
  const conversationId = `test-${Date.now()}`;

  console.log(`\nUser: ${testCase.messages[0].content}`);
  console.log(`\nAgent (${agent.name}):`);

  try {
    const stream = agent.generateStream(
      testCase.messages,
      undefined,
      conversationId
    );

    let fullResponse = '';
    for await (const chunk of stream) {
      if (typeof chunk === 'string') {
        process.stdout.write(chunk);
        fullResponse += chunk;
      } else if (chunk.type === 'trace_url') {
        console.log(`\n\n📊 Trace URL: ${chunk.url}`);
      }
    }

    console.log('\n');

    // Check if delegation occurred
    if (fullResponse.includes('Delegating to Orders Agent')) {
      console.log('✅ Successfully delegated to Orders Agent');
    } else if (testCase.name.includes('should delegate')) {
      console.log('⚠️  Expected delegation but did not occur');
    }

  } catch (error) {
    console.error(`❌ Test failed: ${error}`);
  }
}

async function main() {
  console.log('🚀 Starting Multi-Agent Delegation Tests\n');
  console.log('This test demonstrates the hierarchical agent pattern:');
  console.log('- Example Agent: Orchestrator that routes queries');
  console.log('- Orders Agent: Specialized agent with order tool access\n');

  for (const testCase of testCases) {
    await runTest(testCase);
    // Small delay between tests
    await new Promise(resolve => setTimeout(resolve, 500));
  }

  console.log('\n' + '='.repeat(80));
  console.log('🏁 All tests completed!');
  console.log('='.repeat(80));
}

// Run tests
main().catch(console.error);

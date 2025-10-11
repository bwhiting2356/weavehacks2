// This is an example tool file - not currently used
// Uncomment and update when you need to create custom tools for your agents

// import { createTool } from '@mastra/core';
// import { z } from 'zod';

// Example tool that can be used by agents
// export const exampleTool = createTool({
//   id: 'example-tool',
//   description: 'An example tool that performs a calculation',
//   inputSchema: z.object({
//     value: z.number().describe('The input value'),
//   }),
//   outputSchema: z.object({
//     result: z.number().describe('The calculated result'),
//   }),
//   execute: async ({ context }) => {
//     const { value } = context;
//     // Perform some calculation
//     const result = value * 2;
//     return { result };
//   },
// });

// export default exampleTool;

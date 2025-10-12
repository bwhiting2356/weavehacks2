import Anthropic from '@anthropic-ai/sdk';

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

interface ToolExecutor {
  executeBash(command: string): Promise<{ output: string; exitCode: number }>;
  readFile(path: string): Promise<string>;
  writeFile(path: string, content: string): Promise<void>;
  listFiles(path: string): Promise<string[]>;
}

interface AgentResult {
  success: boolean;
  finalMessage: string;
  toolUses: number;
  commits: string[];
}

/**
 * Run Claude as an autonomous agent that can execute tools via the provided executor
 */
export async function runClaudeAgent(
  prompt: string,
  toolExecutor: ToolExecutor,
  maxTurns: number = 25
): Promise<AgentResult> {
  const messages: Anthropic.MessageParam[] = [];
  const commits: string[] = [];
  let toolUses = 0;

  // Add initial user message
  messages.push({
    role: 'user',
    content: prompt,
  });

  console.log('🤖 Starting Claude agent...');

  for (let turn = 0; turn < maxTurns; turn++) {
    console.log(`\n--- Turn ${turn + 1}/${maxTurns} ---`);

    // Call Claude API
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-5-20250929',
      max_tokens: 8192,
      messages,
      tools: [
        {
          name: 'bash',
          description: 'Execute a bash command in the working directory. Use this for git operations, running tests, installing packages, etc.',
          input_schema: {
            type: 'object',
            properties: {
              command: {
                type: 'string',
                description: 'The bash command to execute',
              },
            },
            required: ['command'],
          },
        },
        {
          name: 'read_file',
          description: 'Read the contents of a file',
          input_schema: {
            type: 'object',
            properties: {
              path: {
                type: 'string',
                description: 'Path to the file to read',
              },
            },
            required: ['path'],
          },
        },
        {
          name: 'write_file',
          description: 'Write content to a file (creates or overwrites)',
          input_schema: {
            type: 'object',
            properties: {
              path: {
                type: 'string',
                description: 'Path to the file to write',
              },
              content: {
                type: 'string',
                description: 'Content to write to the file',
              },
            },
            required: ['path', 'content'],
          },
        },
        {
          name: 'list_files',
          description: 'List files in a directory',
          input_schema: {
            type: 'object',
            properties: {
              path: {
                type: 'string',
                description: 'Directory path to list files from',
              },
            },
            required: ['path'],
          },
        },
      ],
    });

    // Add assistant response to messages
    messages.push({
      role: 'assistant',
      content: response.content,
    });

    // Check stop reason
    if (response.stop_reason === 'end_turn') {
      // Claude is done
      const textBlocks = response.content.filter((block) => block.type === 'text');
      const finalMessage = textBlocks.map((block) => (block as Anthropic.TextBlock).text).join('\n');

      console.log('\n✅ Claude finished');
      return {
        success: true,
        finalMessage,
        toolUses,
        commits,
      };
    }

    if (response.stop_reason === 'tool_use') {
      // Execute tools
      const toolResults: Anthropic.ToolResultBlockParam[] = [];

      for (const block of response.content) {
        if (block.type === 'tool_use') {
          toolUses++;
          console.log(`\n🔧 Tool: ${block.name}`);

          try {
            let result: string;

            switch (block.name) {
              case 'bash': {
                const { command } = block.input as { command: string };
                console.log(`   Command: ${command.substring(0, 100)}${command.length > 100 ? '...' : ''}`);

                const { output, exitCode } = await toolExecutor.executeBash(command);
                result = `Exit code: ${exitCode}\n${output}`;

                // Track git commits
                if (command.includes('git commit')) {
                  commits.push(command);
                }
                break;
              }

              case 'read_file': {
                const { path } = block.input as { path: string };
                console.log(`   Reading: ${path}`);
                result = await toolExecutor.readFile(path);
                break;
              }

              case 'write_file': {
                const { path, content } = block.input as { path: string; content: string };
                console.log(`   Writing: ${path} (${content.length} bytes)`);
                await toolExecutor.writeFile(path, content);
                result = 'File written successfully';
                break;
              }

              case 'list_files': {
                const { path } = block.input as { path: string };
                console.log(`   Listing: ${path}`);
                const files = await toolExecutor.listFiles(path);
                result = files.join('\n');
                break;
              }

              default:
                result = `Unknown tool: ${block.name}`;
            }

            toolResults.push({
              type: 'tool_result',
              tool_use_id: block.id,
              content: result,
            });

          } catch (error: any) {
            console.error(`   Error: ${error.message}`);
            toolResults.push({
              type: 'tool_result',
              tool_use_id: block.id,
              content: `Error: ${error.message}`,
              is_error: true,
            });
          }
        }
      }

      // Add tool results to messages
      messages.push({
        role: 'user',
        content: toolResults,
      });

      continue; // Next turn
    }

    // Max tokens or other stop reason
    console.log('⚠️ Unexpected stop reason:', response.stop_reason);
    const textBlocks = response.content.filter((block) => block.type === 'text');
    const finalMessage = textBlocks.map((block) => (block as Anthropic.TextBlock).text).join('\n');

    return {
      success: false,
      finalMessage: finalMessage || 'Stopped unexpectedly',
      toolUses,
      commits,
    };
  }

  // Max turns reached
  console.log('⚠️ Max turns reached');
  return {
    success: false,
    finalMessage: 'Maximum turns reached without completion',
    toolUses,
    commits,
  };
}

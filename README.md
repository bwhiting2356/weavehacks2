# AG-UI + Mastra Project

A Next.js project combining [AG-UI Protocol](https://github.com/ag-ui-protocol/ag-ui) and [Mastra](https://mastra.ai/) for building AI agents with standardized UI interactions, powered by Google Gemini.

## Features

- **Next.js 14**: React framework with App Router and serverless API routes
- **Mastra Framework**: TypeScript-native AI agent framework with support for agents, workflows, and tools
- **AG-UI Protocol**: Standardized protocol for AI agent-to-UI communication
- **Google Gemini**: Powered by Google's Gemini models
- **Tailwind CSS**: Utility-first CSS framework for styling
- **Server-Sent Events**: Real-time streaming responses from the agent
- **TypeScript**: Full type safety and modern JavaScript features
- **Vercel Ready**: Optimized for deployment on Vercel

## Project Structure

```
.
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   └── agent/
│   │   │       └── stream/
│   │   │           └── route.ts    # Serverless API route for agent streaming
│   │   ├── layout.tsx               # Root layout
│   │   ├── page.tsx                 # Home page
│   │   └── globals.css              # Global styles
│   ├── components/
│   │   └── AgentChat.tsx            # Chat interface component
│   └── lib/
│       ├── agents/                  # Mastra agent definitions
│       ├── config/                  # Configuration files
│       ├── tools/                   # Custom tools for agents
│       └── workflows/               # Workflow definitions
├── package.json
├── tsconfig.json
├── next.config.js
├── tailwind.config.ts
└── .env.example
```

## Prerequisites

- Node.js >= 18.0.0
- Google API Key (get it from [Google AI Studio](https://makersuite.google.com/app/apikey))

## Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   ```bash
   cp .env.example .env
   ```

   Edit `.env` and add your Google API key:
   ```
   GOOGLE_API_KEY=your_google_api_key_here
   ```

3. **Run the development server**:
   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) in your browser to see the chat interface.

4. **Build for production**:
   ```bash
   npm run build
   npm start
   ```

## Deployment

### Deploy to Vercel

The easiest way to deploy this app is using [Vercel](https://vercel.com):

1. Push your code to a Git repository (GitHub, GitLab, or Bitbucket)
2. Import your repository in Vercel
3. Add your `GOOGLE_API_KEY` environment variable in Vercel project settings
4. Deploy!

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new)

## Usage

### Chat Interface

The application includes a ready-to-use chat interface at the root path (`/`). Users can:
- Send messages to the AI agent
- Receive streaming responses in real-time
- View conversation history

### API Endpoints

The backend is implemented as Next.js API routes (serverless functions):

- **POST** `/api/agent/stream` - Stream agent responses (AG-UI compatible)
  ```json
  {
    "message": "Hello, agent!",
    "conversationId": "optional-conversation-id"
  }
  ```

### Creating Agents

Agents are defined in `src/lib/agents/`. Example:

```typescript
import { Agent } from '@mastra/core';

export const myAgent = new Agent({
  name: 'My Agent',
  instructions: 'You are a helpful assistant.',
  model: {
    provider: 'google',
    name: 'gemini-1.5-flash',
    toolChoice: 'auto',
  },
});
```

### Creating Tools

Tools are defined in `src/lib/tools/`. Example:

```typescript
import { createTool } from '@mastra/core';
import { z } from 'zod';

export const myTool = createTool({
  id: 'my-tool',
  description: 'What this tool does',
  inputSchema: z.object({
    input: z.string(),
  }),
  outputSchema: z.object({
    output: z.string(),
  }),
  execute: async ({ context }) => {
    // Tool logic here
    return { output: context.input };
  },
});
```

### Creating Workflows

Workflows are defined in `src/lib/workflows/`. They allow you to chain multiple steps together:

```typescript
import { Workflow, Step } from '@mastra/core';

const myWorkflow = new Workflow({
  name: 'my-workflow',
  triggerSchema: {
    input: { type: 'string' },
  },
});

const step1 = new Step({
  id: 'step1',
  execute: async ({ context }) => {
    // Step logic
    return { result: 'processed' };
  },
});

myWorkflow.step(step1).commit();
```

## Available Models

You can use various Gemini models:
- `gemini-1.5-flash` (recommended for fast responses)
- `gemini-1.5-pro` (more capable, slower)
- `gemini-2.0-flash-exp` (experimental)

Change the model in your agent configuration:

```typescript
model: {
  provider: 'google',
  name: 'gemini-1.5-pro',
  toolChoice: 'auto',
}
```

## Resources

- [AG-UI Documentation](https://github.com/ag-ui-protocol/ag-ui)
- [Mastra Documentation](https://mastra.ai/)
- [Google Gemini API](https://ai.google.dev/)

## License

MIT

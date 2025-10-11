# AI Chat Application with Weave Tracing

A Next.js project for building streaming AI chat interfaces powered by Google Gemini with Weave tracing for observability.

## Features

- **Next.js 14**: React framework with App Router and serverless API routes
- **Google Gemini**: Powered by Google's Gemini 2.5 Flash model for fast responses
- **Weave Tracing**: Full observability and logging via Weights & Biases Weave
- **Tailwind CSS**: Utility-first CSS framework for styling
- **Server-Sent Events**: Real-time streaming responses from the AI
- **TypeScript**: Full type safety and modern JavaScript features
- **Rate Limiting**: Built-in rate limiting to prevent abuse
- **Input Validation**: Zod schema validation for API requests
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
- Google Gemini API Key (get it from [Google AI Studio](https://makersuite.google.com/app/apikey))
- Weights & Biases account and API key (for Weave tracing, optional)

## Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   ```bash
   cp .env.example .env
   ```

   Edit `.env` and add your API keys:
   ```
   GOOGLE_GENERATIVE_AI_API_KEY=your_google_api_key_here
   WANDB_API_KEY=your_wandb_api_key_here  # Optional, for Weave tracing
   WEAVE_PROJECT_NAME=your_project_name    # Optional, for Weave tracing
   DB_URL=file:./dev.db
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
- Send messages to the AI assistant
- Receive streaming responses in real-time
- View conversation history with message bubbles

### API Endpoints

The backend is implemented as Next.js API routes (serverless functions):

- **POST** `/api/agent/stream` - Stream AI responses with Server-Sent Events

  Request body:
  ```json
  {
    "message": "Hello!",
    "conversationId": "optional-conversation-id"
  }
  ```

  Features:
  - Rate limiting: 20 requests per minute per IP
  - Input validation: Message length 1-10,000 characters
  - Weave tracing for observability
  - Streaming SSE responses

### Customizing the Agent

The agent is defined in `src/lib/agents/example-agent.ts`. To customize:

1. **Change the model**: Update the model name in the agent file
   ```typescript
   const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
   ```

2. **Modify system instructions**: Add instructions by updating the generation config
   ```typescript
   const result = await model.generateContentStream({
     contents: [{ role: 'user', parts: [{ text: message }] }],
     systemInstruction: 'You are a helpful assistant that...',
   });
   ```

3. **Add tools**: Extend the model configuration with function calling

### Available Gemini Models

Current stable models (as of 2025):
- `gemini-2.5-flash` - Fast, efficient responses (currently used)
- `gemini-2.5-pro` - Most capable model, higher quality responses
- `gemini-2.5-flash-lite` - Ultra-fast, lightweight model
- `gemini-2.0-flash` - Previous generation fast model

## Observability with Weave

This application includes Weave tracing for monitoring AI interactions:

- Automatic logging of all AI generation calls
- Track message inputs, outputs, and latency
- View traces in your Weights & Biases dashboard

To enable Weave, set the required environment variables in your `.env` file.

## Resources

- [Google Gemini API Documentation](https://ai.google.dev/)
- [Weights & Biases Weave](https://weave-docs.wandb.ai/)
- [Next.js Documentation](https://nextjs.org/docs)

## License

MIT

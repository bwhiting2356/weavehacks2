# Semi-Autonomous Versioned Evals

A self-improving agent system that automates changes to agentic applications within a framework of traditional software project management and test-driven development.

## What It Does

<img width="1007" height="283" alt="Screenshot 2025-10-12 at 10 22 10 AM" src="https://github.com/user-attachments/assets/2e6e9927-f957-4537-83fa-639ed567e8e5" />


This system **automates the engineering work of improving AI agents** while maintaining the guardrails of traditional software development. When someone (engineer, PM, or QA) creates a ticket describing desired agent behavior, Claude Code autonomously implements the change, writes tests (evals), and creates a pull request—eliminating the manual toil of prompt engineering, eval writing, and regression testing.

**The core workflow:**
1. Create a ticket describing desired agent behavior (can be engineer, PM, or anyone)
2. System automatically provisions a sandbox and implements the change autonomously
3. Claude Code writes evals to validate the improvement and runs the full test suite
4. Pull request is created with code diff and eval results—ready for optional review
5. Changes are versioned, tested, and traceable—no more "did we try this prompt before?"
6. Merged changes become the new versioned agent behavior

## Why This Matters

**The Problem: Too Much Manual Engineering Toil**

Building agentic applications involves constant iteration on prompts, logic, and behavior. Engineers spend countless hours:
- **Manually tweaking prompts** and testing variations
- **Writing evals by hand** for every behavior change
- **Running regression tests** to ensure nothing broke
- **Debugging in production** because there's no systematic testing process
- **Losing track** of what's been tried and what worked

Traditional approaches don't scale:
- **Pure ML fine-tuning**: Expensive, slow, can't target specific behaviors
- **Prompt engineering in production**: "Did we try this before? What was the result?"
- **Manual iteration**: Engineering time doesn't scale with iteration velocity

**The Solution: Automate the Toil, Keep the Guardrails**

**Semi-Autonomous Versioned Evals** eliminates the manual work while maintaining control:
- **Autonomous implementation**: No more manual prompt tweaking—Claude Code does it
- **Automatic eval generation**: No more writing test cases by hand
- **Automatic regression testing**: Every change runs the full eval suite
- **Version control**: Full history of what was tried and what worked
- **Optional human review**: Merge immediately for fast iteration, or review for critical changes

This isn't about adding process—it's about **automating the engineering work** that's currently done manually, while ensuring changes are tested, versioned, and traceable.

## How It Works

When a Linear ticket is created describing a desired agent improvement:

1. **Webhook triggers** and Daytona sandbox is automatically provisioned
2. **Claude Code runs autonomously** inside the sandbox:
   - Analyzes the ticket requirements
   - Searches codebase for relevant files (prompts, logic, etc.)
   - Implements the changes
   - **Automatically writes evals** to validate the improvement
   - Runs full eval suite to check for regressions
   - Creates commit and pushes to feature branch
3. **Pull request created** automatically with:
   - Full diff of changes to agent behavior
   - Eval results showing pass/fail metrics
   - Sample responses from the agent
4. **Deploy** (optional review, or auto-merge for fast iteration)

**Key insight:** The entire engineering process—implementing the change, writing tests, running regression tests—is automated. You just describe what you want.

## Who Is This For?

### AI/ML Engineers
**Primary benefit: Eliminate manual iteration toil**
- Stop manually tweaking prompts—just describe what you want
- Stop writing evals by hand—they're generated automatically
- Stop manually running regression tests—they run on every change
- Full git history and Weave traces for debugging
- Iterate 10x faster on agent behavior

### Engineering Teams
**Secondary benefit: Systematic improvement process**
- Anyone can create a ticket (engineer, PM, QA)
- Changes are automatically tested and versioned
- Optional review process for critical changes
- No more "what did we try last time?"
- Audit trail of all behavior changes

## Features

- **Autonomous Implementation**: Describe what you want in a ticket—implementation is automatic
- **Automatic Eval Generation**: No more writing test cases by hand—Claude Code writes them
- **Automatic Regression Testing**: Every change runs the full eval suite automatically
- **Versioned Agent Behavior**: Full git history—know exactly what was tried and what worked
- **Cloud Development Environments**: Ephemeral Daytona sandboxes for isolated, reproducible changes
- **Full Observability**: Weave traces every LLM interaction for debugging and analysis
- **Optional Human Review**: Auto-merge for fast iteration, or review for critical changes
- **MCP Integration**: Claude Code queries Weave traces and W&B experiments during implementation

## Architecture

```
Linear Ticket Created
  (describes desired agent improvement)
    ↓
Webhook → Next.js API Route
    ↓
Daytona Sandbox Created
    ↓
- Repository cloned
- Claude CLI installed
- Wandb MCP configured
    ↓
Claude Code Autonomously Executes
    ↓
- Analyzes ticket requirements
- Implements changes to agent code
- Writes evals to validate improvements
- Runs eval suite to check for regressions
- Creates commit with meaningful message
    ↓
Pull Request Created
    ↓
- Diff shows exact behavior changes
- Eval results show quality impact
- Human reviews before merging
    ↓
Linear ticket updated with PR link
    ↓
Merge → New versioned agent behavior deployed
```

## Tech Stack

- **Frontend**: Next.js 14, React, TailwindCSS
- **AI Models**: Google Gemini 2.5 Flash & Pro
- **Agent Framework**: Custom streaming agent with Weave tracing
- **Autonomous Implementation**: Claude Code CLI
- **Cloud Sandboxes**: Daytona SDK
- **Observability**: Weights & Biases Weave
- **Version Control**: Git + GitHub API
- **Ticketing**: Linear SDK
- **Eval Framework**: LLM-as-judge with multiple trials
- **LLM Proxy**: Helicone (optional, for caching)
- **Database**: SQLite with Prisma

## Prerequisites

- Node.js >= 18
- Google AI API key ([Get one here](https://makersuite.google.com/app/apikey))
- Weights & Biases account and API key
- Daytona API key
- Linear API key
- GitHub personal access token
- Anthropic API key (for Claude Code)

## Setup

### 1. Clone and Install

```bash
git clone <your-repo-url>
cd weavehacks
npm install
```

### 2. Environment Configuration

Copy `.env.example` to `.env` and fill in your credentials:

```bash
cp .env.example .env
```

Required environment variables:

```bash
# Google Gemini API Key
GOOGLE_GENERATIVE_AI_API_KEY=your_google_api_key_here

# Weave Configuration
WANDB_API_KEY=your_wandb_api_key_here
WANDB_ENTITY=your_wandb_entity
WEAVE_PROJECT_NAME=your_project_name

# Database
DB_URL=file:./dev.db

# Helicone (optional - for LLM caching)
HELICONE_API_KEY=sk-helicone-your-api-key-here
ENABLE_LLM_CACHE=false

# Daytona
DAYTONA_API_KEY=your_daytona_api_key

# Linear
LINEAR_API_KEY=your_linear_api_key
LINEAR_WEBHOOK_SECRET=your_webhook_secret

# GitHub
GITHUB_TOKEN=your_github_token
GIT_REPO_URL=https://github.com/your-username/your-repo.git

# Anthropic (for Claude Code in sandboxes)
ANTHROPIC_API_KEY=your_anthropic_api_key
```

### 3. Database Setup

```bash
npx prisma generate
```

### 4. Run Development Server

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000)

## Usage

### Chat Interface

Test and iterate on your agent behavior interactively:

1. Navigate to the "Chat" tab
2. Type messages and see streaming responses
3. Each conversation is tracked in Weave with a unique conversation ID
4. Click the Weave trace link to explore the full interaction in W&B

Use this to prototype agent improvements before creating tickets.

### Creating Agent Improvements

#### 1. Create a Linear Ticket

Create a ticket describing how you want to improve the agent:

```
Title: Make greeting responses more concise
Description:
Currently the agent writes long greetings. Update the system prompt
to be more concise while staying friendly. Target < 20 words.
```

Optionally link a Weave trace showing the problematic behavior for full context.

#### 2. Automatic Implementation

The webhook triggers and the system:
- Spins up a Daytona cloud sandbox
- Clones your repo and creates a feature branch
- Installs Claude Code CLI
- Configures Wandb MCP server for querying traces/experiments
- Runs Claude Code with the ticket as context

Claude Code autonomously:
- Analyzes the ticket requirements
- Searches the codebase for relevant files
- Makes changes to agent code (prompts, logic, etc.)
- Writes evals to validate the improvement
- Runs the eval suite to check for regressions
- Creates a git commit and pushes changes

#### 3. Pull Request Review

A PR is automatically created containing:
- Full diff of changes to agent behavior
- Link back to the Linear ticket
- Eval results showing pass/fail metrics
- Sample responses from the agent

**For Developers:**
- Examine the code diff
- Review Weave traces for debugging
- Test locally if needed

**For Product Owners/SMEs:**
- Check eval results in PR comments or dashboard
- See pass rates: did quality improve?
- Read sample agent responses
- Decide: does this meet the ticket requirements?

**Decision:** Approve and merge, or request changes

#### 4. Deploy

Once merged:
- The new agent version is deployed
- Git history preserves the exact change
- You can revert if needed
- Linear ticket is automatically closed

### Setting Up the Webhook

1. Go to Linear Settings → API → Webhooks
2. Create a new webhook:
   - URL: `https://your-domain.com/api/webhooks/linear`
   - Trigger: "Issue created"
3. Save the webhook secret to your `.env` as `LINEAR_WEBHOOK_SECRET`

### Running Evaluations

Evals ensure agent improvements actually improve quality:

```bash
npm run evals
```

#### How Evals Work

1. **Define test cases** in `evals/` directory as JSON files:
```json
{
  "name": "greeting-friendliness",
  "input": [
    { "role": "user", "content": "Hello!" }
  ],
  "expectedOutput": "A warm, friendly greeting under 20 words",
  "numTrials": 10,
  "passThreshold": 80
}
```

2. **Run the eval suite**: Each eval runs multiple trials with different seeds
3. **LLM-as-judge**: Gemini Pro evaluates each response against expected output
4. **Pass/fail calculation**: Must pass >= 80% of trials (configurable)
5. **Results saved**: Detailed results in `eval-results.json`

#### Viewing Results

- **CLI**: Run `npm run evals` to see results in terminal
- **Dashboard**: Navigate to "Evals" tab to browse historical results
- **Weave**: All eval traces are logged to W&B for deep analysis

#### Why This Matters

When Claude Code implements an agent improvement:
1. It runs evals to validate the change
2. PR shows before/after eval results
3. You can see if quality improved, regressed, or stayed the same
4. Reject PRs that fail evals

This creates a **regression test suite** for non-deterministic agent behavior.

#### Evals in CI/CD

Evals run automatically in GitHub Actions on every pull request. This presents unique challenges:

**Challenges:**
- **Cost**: Running all evals on every PR can be expensive with LLM API calls
- **Time**: Eval suites can take significant time to complete
- **Non-determinism**: A single run isn't enough to reliably assess quality due to LLM variability

**Mitigations:**
- **Helicone caching**: LLM calls are cached, so repeated runs with the same inputs don't hit the API again
- **Multiple seeds**: When inputs do change, evals run multiple times with different seeds to account for non-determinism
- **Pass thresholds**: Each eval has a configurable threshold (e.g., 80% pass rate) that accounts for flaky, non-deterministic behavior

This approach balances speed, cost, and reliability while maintaining confidence in agent quality.

## Project Structure

```
weavehacks/
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── agent/stream/      # Streaming agent endpoint
│   │   │   ├── webhooks/linear/   # Linear webhook handler
│   │   │   └── evals/             # Eval API endpoints
│   │   ├── layout.tsx
│   │   └── page.tsx               # Main UI with tabs
│   ├── components/
│   │   ├── AgentChat.tsx          # Interactive chat component
│   │   ├── MessageBubble.tsx      # Message display
│   │   └── Evals.tsx              # Eval results viewer
│   ├── lib/
│   │   ├── agents/
│   │   │   └── example-agent.ts   # Main AI agent logic
│   │   ├── integrations/
│   │   │   ├── daytona-client.ts  # Sandbox management
│   │   │   └── linear-client.ts   # Linear API integration
│   │   ├── evals/
│   │   │   └── run-evals.ts       # Eval execution framework
│   │   ├── config/
│   │   │   └── weave.ts           # Weave initialization
│   │   └── utils/                 # Utility functions
│   └── types/                     # TypeScript types
├── evals/                         # Eval definitions (JSON)
├── prisma/
│   └── schema.prisma             # Database schema
└── package.json
```

## Key Components

### Agent System (`src/lib/agents/example-agent.ts`)

- Streaming responses using Google Gemini
- Weave tracing for all LLM calls
- Conversation tracking with unique IDs
- Helicone integration for caching and observability

### Daytona Integration (`src/lib/integrations/daytona-client.ts`)

- Creates ephemeral cloud development environments
- Clones repository and checks out feature branch
- Installs Claude CLI and configures MCP servers
- Executes autonomous coding workflow
- Creates pull requests with generated changes

### Eval Framework (`src/lib/evals/run-evals.ts`)

- JSON-based eval definitions
- Multiple trial runs with different seeds
- LLM-as-judge evaluation
- Cache status tracking
- Detailed pass/fail reporting

## Observability & Monitoring

### Weave Traces

All LLM interactions are automatically tracked in Weave:

- View streaming agent responses
- Analyze conversation flows
- Track token usage and latency
- Debug issues with full trace context
- Filter by conversation ID

Access your traces at: `https://wandb.ai/{entity}/{project}/weave/traces`

### Helicone Caching

Optional Helicone integration provides:

- LLM response caching (reduces costs)
- Request/response logging
- Latency tracking
- Usage analytics

Enable by setting `ENABLE_LLM_CACHE=true` (recommended for evals, not chat).

## Development

### Type Checking

```bash
npm run type-check
```

### Linting

```bash
npm run lint
```

### Build

```bash
npm run build
```

## Deployment

This project is designed to run on Vercel:

1. Connect your GitHub repository to Vercel
2. Configure all environment variables in Vercel dashboard
3. Deploy
4. Update Linear webhook URL to your production domain

Note: The webhook endpoint uses `maxDuration = 300` (5 minutes) which requires Vercel Pro plan with fluid compute.

## The Vision: Eliminate Engineering Toil in Agent Development

Right now, improving AI agents involves constant manual work:
- Engineers manually tweak prompts
- Engineers manually write evals
- Engineers manually run regression tests
- Engineers manually track what worked and what didn't

**This project asks: What if we automated all of that?**

The vision is simple: **You describe what you want, the system implements it, tests it, and deploys it**—all while maintaining version control, test coverage, and optional human oversight.

This is a self-improving agent in the truest sense:
- **Self-improving**: The system automatically implements and tests improvements
- **But not chaotic**: Changes are versioned, tested, and traceable
- **Aligned with business goals**: Improvements come from explicit tickets, not black-box optimization

### What Makes This Different

Traditional "self-improving" agents optimize a loss function. This one:
- **Optimizes for specific, human-defined behaviors** (via tickets)
- **Automatically generates tests** for those behaviors (evals)
- **Maintains full transparency** (git history + Weave traces)
- **Keeps humans in the loop** (optional review, not black-box optimization)

The result: **10x faster iteration on agent behavior, with zero sacrifice in control or traceability.**

### Future Directions

- Automatic ticket creation from failed evals or production issues
- Automatic rollback on quality regressions
- Agent improvements based on production trace analysis
- Multi-agent collaboration on complex improvements

## Hackathon

This project was built for **Weavehacks2** in the **Self-Improving Agent** track.

The core insight: **Self-improving agents should eliminate engineering toil, not replace human judgment.** This system automates the manual work of implementing, testing, and validating agent improvements—while maintaining full transparency, version control, and alignment with business goals.

## Contributing

Feel free to fork and extend! This is a hackathon project exploring new patterns for agent development.

## License

MIT

## Acknowledgments

Built for Weavehacks2 using:
- [Weights & Biases Weave](https://wandb.ai/site/weave) - LLM observability and trace analysis
- [Claude Code](https://claude.ai/claude-code) - Autonomous coding agent
- [Daytona](https://www.daytona.io/) - Cloud development environments
- [Linear](https://linear.app/) - Issue tracking and workflow
- [Google Gemini](https://ai.google.dev/) - AI models (Flash for agent, Pro for judge)

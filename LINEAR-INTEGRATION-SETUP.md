# Linear Bot with Daytona Integration

This project is a Linear bot that automatically creates development sandboxes using Daytona when issues are assigned. The bot clones the repository, sets up the environment, and prepares for automated task implementation using Claude Code.

## Project Overview

When you assign a Linear issue to yourself, this bot:
- Creates a Daytona sandbox environment
- Clones the repository and checks out the Linear branch
- Installs dependencies
- Prepares for Claude Code to implement the task
- Updates the Linear issue with progress comments

## ✅ What's Been Configured

The integration has been set up with the following components:

### 1. API Clients
- **Linear Client** (`src/lib/integrations/linear-client.ts`): Handles Linear API interactions
- **Daytona Client** (`src/lib/integrations/daytona-client.ts`): Manages sandbox creation and execution

### 2. Webhook Endpoint
- **Endpoint**: `POST /api/webhooks/linear`
- **Location**: `src/app/api/webhooks/linear/route.ts`
- **Health Check**: `GET /api/webhooks/linear`

### 3. Environment Variables
All credentials are configured in `.env`:
```
LINEAR_API_KEY=your_linear_api_key_here
LINEAR_BOT_USER_ID=your_linear_user_id_here
DAYTONA_API_KEY=your_daytona_api_key_here
GITHUB_TOKEN=your_github_token_here
GIT_REPO_URL=https://github.com/your-username/your-repo.git
```

## 🚀 Next Steps

### Step 1: Start the Dev Server

```bash
npm run dev
```

The server will run on `http://localhost:3000`.

### Step 2: Expose Webhook with ngrok

Since Linear webhooks need a public URL, you'll need to expose your local server:

```bash
# Install ngrok if you don't have it
brew install ngrok

# Or download from https://ngrok.com/download

# Start ngrok tunnel
ngrok http 3000
```

Copy the HTTPS URL (e.g., `https://abc123.ngrok.io`).

### Step 3: Create Linear Webhook

1. Go to Linear: **Settings → Administration → API → Webhooks**
2. Click **Create Webhook**
3. Configure:
   - **URL**: `https://your-ngrok-url.ngrok.io/api/webhooks/linear`
   - **Resource Types**: Select `Issue`
   - **Events**: Select `update`
4. Copy the **Signing Secret** and add it to `.env`:
   ```
   LINEAR_WEBHOOK_SECRET=your_signing_secret_here
   ```

### Step 4: Test the Integration

1. **Create a Linear ticket** in your workspace
2. **Add a description** with your task details
3. **(Optional)** Include a Weave trace URL in the description:
   ```markdown
   https://wandb.ai/your-entity/your-project/weave/calls/trace-id
   ```
4. **Assign the ticket to yourself** (brendan.whiting@me.com)

### Step 5: Monitor the Logs

Watch your dev server logs. You should see:

```
📥 Linear webhook received: { action: 'update', type: 'Issue', issueId: '...' }
👤 Issue assigned, fetching details...
📋 Issue details: { title: '...', identifier: '...', assignee: '...', branchName: '...' }
🔗 Weave trace: ...
🚀 Starting sandbox creation and execution...
```

The bot will automatically:
1. Comment on the Linear ticket
2. Create a Daytona sandbox
3. Clone the repo and checkout the branch
4. (TODO) Execute Claude Code to implement changes

## 🧪 Testing Commands

### Test Linear Connection
```bash
tsx scripts/test-linear-connection.ts
```

### Check Webhook Health
```bash
curl http://localhost:3000/api/webhooks/linear
```

### Manually Trigger Webhook (for testing)
```bash
curl -X POST http://localhost:3000/api/webhooks/linear \
  -H "Content-Type: application/json" \
  -d '{
    "action": "update",
    "type": "Issue",
    "data": {
      "id": "test-issue-id",
      "assigneeId": "d677eeb0-a739-4653-a7bc-a8dfef80b0c5"
    },
    "updatedFrom": {
      "assigneeId": null
    }
  }'
```

## 📝 Current Workflow

When you assign a Linear ticket to yourself:

1. ✅ **Webhook receives event** → validates and processes
2. ✅ **Fetches issue details** → title, description, branch name, Weave trace
3. ✅ **Extracts Weave trace URL** → if present in description
4. ✅ **Comments on Linear** → "🤖 Bot activated! Creating environment..."
5. ✅ **Creates Daytona sandbox** → with repo and branch
6. ✅ **Clones repository** → checks out Linear branch
7. ✅ **Installs dependencies** → npm install
8. ⏳ **Execute Claude Code** → (TODO: needs implementation)
9. ✅ **Updates Linear** → with progress and completion status

## 🔧 What Still Needs Implementation

### 1. Actual Daytona SDK Integration
Currently using mock implementation. Need to:
- Verify the actual Daytona SDK API
- Replace mock client with real SDK calls
- Handle sandbox lifecycle properly

### 2. Claude Code Integration
Need to add:
- Claude Code SDK or CLI invocation
- Prompt construction with context
- Output capture and parsing
- Error handling

### 3. Git Operations in Sandbox
Need to:
- Configure git credentials in sandbox
- Commit changes with proper message
- Push to branch
- Handle merge conflicts

### 4. Advanced Features
- Create pull request automatically
- Run tests and report results
- Handle bot asking for clarification
- Support multiple concurrent jobs
- Better error recovery

## 🎯 How to Use Right Now

**For Testing:**
1. Start dev server: `npm run dev`
2. Start ngrok: `ngrok http 3000`
3. Create webhook in Linear with ngrok URL
4. Assign a ticket to yourself
5. Watch the logs and Linear comments

**The bot will:**
- ✅ Detect assignment
- ✅ Comment on Linear
- ✅ Log sandbox creation (mock)
- ⏳ Eventually: Implement the task with Claude Code

## 📖 Code Structure

```
src/
├── app/api/webhooks/linear/
│   └── route.ts                    # Webhook handler
├── lib/integrations/
│   ├── linear-client.ts            # Linear API utilities
│   └── daytona-client.ts           # Daytona sandbox management
scripts/
└── test-linear-connection.ts       # Test script for Linear API
```

## 🐛 Troubleshooting

### Webhook not receiving events
- Check ngrok is running and forwarding to port 3000
- Verify webhook URL in Linear settings
- Check Linear webhook logs in settings

### Linear API errors
- Verify `LINEAR_API_KEY` in .env
- Run test script: `tsx scripts/test-linear-connection.ts`
- Check API key has correct scopes

### Environment variables not loading
- Make sure you're running from project root
- Check .env file exists and has correct format
- Restart dev server after .env changes

## 🎉 Success Criteria

You'll know it's working when:
1. ✅ Webhook receives Linear events
2. ✅ Bot comments appear on Linear tickets
3. ✅ Weave traces are extracted from descriptions
4. ⏳ Daytona sandbox is created (once real SDK is integrated)
5. ⏳ Claude Code implements changes (once integrated)
6. ⏳ Changes are committed and pushed (once git is configured)

## 📚 References

- [Linear API Docs](https://developers.linear.app/)
- [Linear Webhooks](https://developers.linear.app/webhooks)
- [Daytona Docs](https://www.daytona.io/docs/)
- [Claude Code SDK](https://github.com/anthropics/claude-code)
- [ngrok Documentation](https://ngrok.com/docs)

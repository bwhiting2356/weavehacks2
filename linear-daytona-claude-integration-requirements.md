# Linear → Daytona → Claude Code Integration Requirements

## Overview
Automate software development tasks by triggering Claude Code to work on Linear tickets in isolated Daytona sandboxes, with support for viewing Weave traces when relevant.

## User Flow
1. Developer creates a Linear ticket describing a task/feature/bug
2. Ticket optionally includes a link to a Weave trace for debugging context
3. Developer assigns the ticket to a designated bot user (e.g., "Claude Bot")
4. System automatically:
   - Detects the assignment via webhook
   - Creates a Daytona sandbox
   - Clones the git branch associated with the Linear ticket
   - Launches Claude Code to implement the requested changes
   - Provides Claude Code access to the Weave trace if present

## Component Requirements

### 1. Linear Integration

#### 1.1 Webhook Setup
- **Requirement**: Configure Linear webhook to listen for issue assignment events
- **Scope**: Admin access required in Linear workspace
- **Configuration**:
  - Webhook URL: Points to our integration service
  - Resource types: `Issue` (specifically `update` events)
  - Filter: Assignment changes where assignee matches bot user ID
- **Authentication**: Webhook signature validation for security

#### 1.2 Bot User
- **Requirement**: Create a dedicated Linear user to act as the automation trigger
- **Details**:
  - Create user account (e.g., "Claude Bot" or "AI Dev")
  - Configure user permissions (viewer/member level sufficient)
  - Document bot user ID for webhook filtering

#### 1.3 Data Extraction
From webhook payload, extract:
- Issue ID and title
- Issue description (contains task details)
- Issue URL (for reference)
- Associated git branch name (Linear auto-generates these)
- Weave trace URL (if present in description or comments)
- Repository information
- Team/project context

#### 1.4 Branch Association
- **Requirement**: Linear automatically creates git branches for issues
- **Format**: Typically `{team-key}/{issue-key}-{slugified-title}`
- **API Access**: Use Linear GraphQL API to fetch branch name if not in webhook payload

### 2. Daytona Integration

#### 2.1 Workspace/Sandbox Creation
- **API**: Use Daytona Python or TypeScript SDK
- **Configuration**:
  - Language/runtime: Match project requirements
  - Resource allocation: CPU, memory, disk space
  - Network access: Required for git operations
- **Performance**: Sub-90ms sandbox creation time

#### 2.2 Repository Setup
- **Requirement**: Clone repository and checkout Linear-generated branch
- **Steps**:
  1. Initialize git in sandbox
  2. Configure git credentials (SSH key or token)
  3. Clone repository
  4. Checkout the Linear branch (create if doesn't exist)
  5. Ensure clean working directory

#### 2.3 Environment Configuration
- **Requirement**: Set up development environment in sandbox
- **Tasks**:
  - Install dependencies (npm install, pip install, etc.)
  - Configure environment variables
  - Set up database connections if needed
  - Run initialization scripts

#### 2.4 Persistence
- **Requirement**: Handle sandbox lifecycle
- **Considerations**:
  - Sandbox timeout/TTL
  - Save work before sandbox termination
  - Option to keep sandbox alive for review
  - Cleanup after successful completion

### 3. Claude Code Integration

#### 3.1 Programmatic Execution
- **Method**: Claude Code SDK (CLI or Python/TypeScript SDK)
- **Mode**: Headless/automated mode for CI/CD integration
- **Authentication**: Claude API key or local Claude Code installation

#### 3.2 Task Prompt Construction
Build comprehensive prompt including:
- Linear ticket title and description
- Acceptance criteria from ticket
- Repository and branch context
- Link to Weave trace (if present)
- Codebase context/relevant files
- Testing requirements
- Commit message guidelines

#### 3.3 Weave Trace Access
- **URL Format**: `https://wandb.ai/[entity]/[project]/weave/calls/[trace-id]`
- **Extraction**: Parse Weave URL from Linear ticket description/comments
- **Provision to Claude**:
  - Include trace URL in prompt
  - Potentially fetch trace data via Weave API
  - Allow Claude to analyze trace for debugging context

#### 3.4 Autonomy Boundaries
Define what Claude Code can/cannot do:
- **Allowed**:
  - Read codebase
  - Modify code files
  - Run tests
  - Create commits
  - Push to branch
- **Restricted** (requires approval):
  - Merge to main/master
  - Delete files
  - Modify CI/CD configurations
  - Access production credentials

#### 3.5 Output Capture
- **Requirement**: Stream and capture Claude Code output
- **Data to collect**:
  - Console output/logs
  - Files modified
  - Tests run and results
  - Commits created
  - Errors encountered
  - Final status (success/failure/needs-review)

### 4. Integration Service (Orchestrator)

#### 4.1 Webhook Handler
- **Stack**: Python/Node.js web service
- **Framework**: FastAPI, Express, or similar
- **Responsibilities**:
  - Receive Linear webhooks
  - Validate webhook signatures
  - Filter for bot user assignments
  - Queue processing jobs

#### 4.2 Job Queue
- **Purpose**: Handle async processing of tickets
- **Options**: Redis Queue, Celery, Bull, AWS SQS
- **Features**:
  - Retry logic for failures
  - Job status tracking
  - Prioritization
  - Rate limiting

#### 4.3 Orchestration Logic
Main workflow coordinator:
```
1. Receive webhook → validate → extract data
2. Create Daytona sandbox → wait for ready
3. Clone repo and checkout branch in sandbox
4. Construct Claude Code prompt
5. Execute Claude Code in sandbox
6. Monitor progress and capture output
7. Handle completion (success/failure/blocked)
8. Update Linear ticket with results
9. Cleanup sandbox (optional)
```

#### 4.4 State Management
- **Requirement**: Track job state across async operations
- **Data to store**:
  - Job ID
  - Linear issue ID
  - Sandbox ID
  - Status (pending/running/completed/failed)
  - Start/end timestamps
  - Logs and artifacts
  - Error messages

### 5. Feedback Loop

#### 5.1 Linear Updates
Post updates back to Linear ticket:
- **Initial**: "🤖 Bot assigned - creating workspace..."
- **Progress**: "🔨 Working on implementation..."
- **Completion**: "✅ Changes committed to branch `xyz`"
- **Failure**: "❌ Encountered error: [details]"
- **Review needed**: "👀 Changes ready for review"

#### 5.2 PR Creation (Optional)
- **Requirement**: Automatically create pull request
- **Tool**: GitHub CLI or API
- **Content**:
  - Link to Linear ticket
  - Summary of changes
  - Test results
  - Weave trace reference if applicable

#### 5.3 Notifications
- **Channels**: Slack, email, Linear notifications
- **Events**:
  - Bot started working
  - Bot completed successfully
  - Bot needs help/clarification
  - Bot failed with errors

### 6. Security & Access Control

#### 6.1 Credentials Management
- **Linear**: API key with appropriate scopes
- **Daytona**: API key for workspace creation
- **Claude**: API key or local authentication
- **Git**: SSH keys or personal access tokens
- **Storage**: Use secrets manager (AWS Secrets Manager, HashiCorp Vault)

#### 6.2 Sandbox Isolation
- **Network**: Restrict outbound connections
- **File system**: Read-only base image
- **Secrets**: Inject only necessary credentials
- **Execution limits**: Timeout and resource caps

#### 6.3 Audit Trail
- **Logging**: All actions by Claude Code
- **Git history**: Clear commit messages
- **Job records**: Detailed execution logs
- **Access logs**: Who triggered what

### 7. Configuration & Setup

#### 7.1 Environment Variables
```
LINEAR_WEBHOOK_SECRET
LINEAR_API_KEY
LINEAR_BOT_USER_ID
DAYTONA_API_KEY
DAYTONA_BASE_URL
CLAUDE_API_KEY
GIT_SSH_KEY or GIT_TOKEN
WEBHOOK_URL
REPO_URL
DEFAULT_BASE_BRANCH
```

#### 7.2 Linear Ticket Template
Provide template for developers:
```markdown
## Description
[Describe the task]

## Acceptance Criteria
- [ ] Criterion 1
- [ ] Criterion 2

## Weave Trace
[Paste Weave trace URL if applicable]
https://wandb.ai/team/project/weave/calls/trace-id

## Additional Context
[Any other relevant information]
```

#### 7.3 Bot Instructions
Document in repository (e.g., `.claude/bot-instructions.md`):
- Coding standards
- Testing requirements
- Commit message format
- When to ask for help

### 8. Error Handling & Edge Cases

#### 8.1 Common Failures
- Linear branch doesn't exist → create it
- Sandbox creation timeout → retry with backoff
- Claude Code encounters blockers → comment on ticket
- Tests fail → provide test output in comment
- Merge conflicts → request human intervention

#### 8.2 Timeout Handling
- Set maximum execution time (e.g., 30 minutes)
- Graceful shutdown with progress saved
- Update Linear ticket with timeout status

#### 8.3 Rollback
- Keep sandbox alive for debugging on failure
- Option to revert commits if requested
- Manual intervention procedures

### 9. Monitoring & Observability

#### 9.1 Metrics
- Job success/failure rate
- Average execution time
- Sandbox creation time
- Cost per job (Daytona usage)
- Claude Code API usage

#### 9.2 Alerting
- Failed jobs beyond threshold
- Service downtime
- API rate limits hit
- Security anomalies

#### 9.3 Dashboards
- Real-time job status
- Historical performance
- Cost tracking
- Error analysis

### 10. Testing Strategy

#### 10.1 Unit Tests
- Webhook payload parsing
- Prompt construction
- Error handling logic

#### 10.2 Integration Tests
- End-to-end flow with test ticket
- Daytona sandbox lifecycle
- Claude Code execution
- Linear API interactions

#### 10.3 Staging Environment
- Test with non-production Linear workspace
- Isolated Daytona sandbox pool
- Test repository

## Technical Stack Recommendations

### Option A: Python-based
- **Webhook service**: FastAPI
- **Job queue**: Celery + Redis
- **Daytona SDK**: Python SDK
- **Claude Code**: Python SDK or CLI
- **Linear API**: gql (GraphQL client)

### Option B: TypeScript-based
- **Webhook service**: Express or Fastify
- **Job queue**: Bull (Redis-backed)
- **Daytona SDK**: TypeScript SDK
- **Claude Code**: TypeScript SDK or CLI
- **Linear API**: @linear/sdk

## Implementation Phases

### Phase 1: Minimal Viable Integration
- Linear webhook → log to console
- Manual Daytona sandbox creation
- Manual Claude Code execution
- Test with simple ticket

### Phase 2: Basic Automation
- Automated sandbox creation
- Automated Claude Code invocation
- Basic error handling
- Linear comment updates

### Phase 3: Full Features
- Job queue for async processing
- Comprehensive error handling
- PR creation
- Weave trace integration
- Full monitoring

### Phase 4: Optimization
- Performance tuning
- Cost optimization
- Advanced retry logic
- Multi-tenant support

## Open Questions & Design Decisions

1. **Sandbox Reuse**: Create fresh sandbox each time or reuse existing ones?
2. **Concurrency**: How many jobs can run simultaneously?
3. **Branch Strategy**: Auto-merge or always require human review?
4. **Cost Management**: Budget caps for Daytona and Claude API usage?
5. **Claude Code Limits**: What guardrails to prevent infinite loops or destructive actions?
6. **Weave Integration**: Fetch trace data via API or just pass URL to Claude?
7. **Output Format**: How should Claude Code format its findings (JSON, markdown, etc.)?
8. **Ticket Updates**: How frequently to update Linear with progress?

## Success Criteria

- Bot successfully picks up assigned tickets within 1 minute
- 80%+ success rate for straightforward tasks
- Average completion time under 15 minutes
- Clear feedback in Linear for all outcomes
- No security incidents
- Positive developer feedback

## Future Enhancements

- Multi-repository support
- Custom bot personas for different task types
- Learning from previous executions
- Integration with other tools (Jira, GitHub Issues)
- Human-in-the-loop for complex decisions
- Code review suggestions before committing
- Automatic test generation
- Performance benchmarking

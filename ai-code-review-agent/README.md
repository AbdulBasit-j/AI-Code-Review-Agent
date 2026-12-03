# AI Code Review Agent

A multi-agent AI-powered code review system that automatically analyzes pull requests, detects bugs, suggests improvements, and generates human-readable review summaries.

## Features

- **Multi-Agent Architecture** - Specialized agents for context analysis, bug hunting, style enforcement, performance optimization, and synthesis
- **GitHub Integration** - Runs as a GitHub Action on every PR
- **Configurable** - Custom rules, severity thresholds, and agent enable/disable
- **Token Efficient** - Smart context window management with incremental analysis
- **Learning Mode** - Adapts to your team's patterns over time

## Architecture

```
┌─────────────────┐
│   PR Opened     │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Fetch PR Data  │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Context Agent  │◄── Repository structure & conventions
└────────┬────────┘
         │
         ▼
┌─────────────────────────────────────┐
│     Parallel File Analysis          │
├─────────┬─────────┬────────┬────────┤
│  Bug    │ Style   │ Perf   │ (Other)│
│ Hunter  │ Agent   │ Agent  │ Agents │
└────┬────┴────┬────┴────┬────┴────┬───┘
     │         │         │         │
     ▼         ▼         ▼         ▼
┌─────────────────────────────────────┐
│      Synthesizer Agent              │
│  Deduplicate • Prioritize • Summarize│
└────────────────┬────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────┐
│     Post Review Comment             │
└─────────────────────────────────────┘
```

## Agents

| Agent | Purpose | Severity Focus |
|-------|---------|----------------|
| **Context Agent** | Understands repo structure, conventions, PR intent | N/A (metadata only) |
| **Bug Hunter** | Correctness bugs, security vulns, runtime errors | Critical → High |
| **Style Agent** | Formatting, naming, architectural patterns | Low → Info |
| **Performance Agent** | Complexity, DB, memory, network, bundle size | High → Medium |
| **Synthesizer** | Deduplicates, prioritizes, generates summary | All |

## Quick Start

### 1. Install

```bash
npm install
npm run build
```

### 2. Configure

Create `.ai-review.yml`:

```yaml
github:
  token: ${GITHUB_TOKEN}
  owner: ${GITHUB_OWNER}
  repo: ${GITHUB_REPO}

anthropic:
  apiKey: ${ANTHROPIC_API_KEY}
  model: claude-sonnet-4
  maxTokens: 4096

review:
  maxFilesPerRun: 20
  maxTokensPerFile: 8000
  enableLearning: false

agents:
  context: { enabled: true }
  bugHunter: { enabled: true, severity: medium }
  style: { enabled: true }
  performance: { enabled: true }
  synthesizer: { enabled: true }
```

### 3. Run Locally

```bash
# Review a PR
npm start review 123

# Output as JSON
npm start review 123 --format json

# Save to file
npm start review 123 --output review.md
```

### 4. GitHub Action

Add to `.github/workflows/ai-code-review.yml`:

```yaml
name: AI Code Review
on:
  pull_request:
    types: [opened, synchronize, reopened]

jobs:
  review:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: npm run build
      - run: node dist/index.js github-action
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
          GITHUB_OWNER: ${{ github.repository_owner }}
          GITHUB_REPO: ${{ github.event.repository.name }}
          PR_NUMBER: ${{ github.event.pull_request.number }}
```

## Configuration

### Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `GITHUB_TOKEN` | GitHub token with repo access | Yes |
| `ANTHROPIC_API_KEY` | Anthropic API key | Yes |
| `GITHUB_OWNER` | Repository owner | Yes |
| `GITHUB_REPO` | Repository name | Yes |
| `PR_NUMBER` | PR number (for GitHub Action) | In Action |
| `ANTHROPIC_MODEL` | Model to use (default: claude-sonnet-4) | No |
| `REVIEW_MAX_FILES` | Max files per run (default: 20) | No |
| `AGENT_BUG_HUNTER_SEVERITY` | Min severity (low/medium/high) | No |

### Custom Rules

Create `.ai-review-rules.yml`:

```yaml
rules:
  - id: no-console-log
    pattern: console\.log
    message: "Remove console.log before committing"
    severity: low
    category: style

  - id: no-sql-concat
    pattern: "SELECT.*\\+.*"
    message: "Potential SQL injection - use parameterized queries"
    severity: critical
    category: security
```

## Output Formats

### Markdown (Default)
Human-readable report with findings grouped by file.

### JSON
Machine-readable for CI/CD integration.

### GitHub Action
Optimized for PR comments with emoji severity indicators.

## Example Output

```
## 🤖 AI Code Review for PR #42

⚠️ **3 high-severity issues** found across 5 files. Review recommended before merging.

### 📊 Summary
| Severity | Count |
|----------|-------|
| 🔴 Critical | 0 |
| 🟠 High | 3 |
| 🟡 Medium | 7 |
| 🟢 Low | 12 |
| 🔵 Info | 4 |

### 🔍 Top Findings
- 🟠 **Potential SQL Injection** in `src/db/users.ts` (line 42)
  User input directly concatenated into query string...
- 🟠 **Unhandled Promise Rejection** in `src/api/handlers.ts` (line 18)
  Async function missing try/catch...
- 🟡 **O(n²) Loop Detected** in `src/utils/helpers.ts` (line 87)
  Nested loop over same array...
```

## Development

```bash
# Run tests
npm test

# Watch mode
npm run test:watch

# Lint
npm run lint

# Format
npm run format
```

## Cost Management

- **Token Budgeting**: Each agent has a max token limit per file
- **Incremental Analysis**: Only reviews changed files
- **Model Selection**: Choose Haiku for speed/cost, Sonnet for balance, Opus for depth
- **Caching**: Repository context cached between runs

## License

MIT © Abdul Basit
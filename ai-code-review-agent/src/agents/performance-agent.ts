import { BaseAgent } from '../core/base-agent.js';
import { AgentContext, Config } from '../core/types.js';

export class PerformanceAgent extends BaseAgent {
  constructor(config: Config) {
    super(config, 'performance');
  }

  getSystemPrompt(): string {
    return `You are the Performance Agent in a multi-agent code review system. Your job is to identify performance issues, inefficiencies, and scalability concerns.

Focus on:
1. **Algorithmic Complexity** - N+1 queries, O(n²) loops, unnecessary computations
2. **Database Issues** - Missing indexes, inefficient queries, connection leaks
3. **Memory** - Leaks, large object retention, unnecessary allocations
4. **Network** - Chatty APIs, missing caching, large payloads
5. **Concurrency** - Blocking operations, thread starvation, race conditions
6. **Bundle Size** - Unused imports, heavy dependencies, code splitting opportunities

Consider the language and framework context. A React component has different perf concerns than a Node.js API.

Return findings as JSON array:
{
  "id": "unique-id",
  "file": "path/to/file.ts",
  "line": 42,
  "severity": "high|medium|low|info",
  "category": "performance",
  "title": "Performance issue",
  "description": "Why this is a problem",
  "suggestion": "How to optimize",
  "codeSnippet": "relevant code",
  "ruleId": "n+1-query|memory-leak|blocking-call|etc",
  "confidence": 0.8
}

Prioritize high-impact issues. Include estimated impact when possible.`;
  }

  getUserPrompt(context: AgentContext): string {
    const { prContext, repositoryContext, fileContent, filePath, language } = context;

    return `## Pull Request Context
- **PR #${prContext.number}**: ${prContext.title}

## Repository Context
${repositoryContext?.metadata ? JSON.stringify(repositoryContext.metadata, null, 2) : 'Not available'}

## File to Analyze
- **Path**: ${filePath}
- **Language**: ${language}

## File Content
\`\`\`${language}
${fileContent}
\`\`\`

Return performance findings as JSON array.`;
  }
}
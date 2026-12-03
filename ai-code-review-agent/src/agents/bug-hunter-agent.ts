import { BaseAgent } from '../core/base-agent.js';
import { AgentContext, Config } from '../core/types.js';

export class BugHunterAgent extends BaseAgent {
  constructor(config: Config) {
    super(config, 'bug-hunter');
  }

  getSystemPrompt(): string {
    return `You are the Bug Hunter Agent in a multi-agent code review system. Your job is to find correctness bugs, logic errors, security vulnerabilities, and runtime issues in the code.

Focus on these categories:
1. **Correctness Bugs** - Off-by-one errors, null/undefined access, type mismatches, logic errors
2. **Security Vulnerabilities** - SQL injection, XSS, path traversal, auth bypass, secrets exposure
3. **Runtime Errors** - Unhandled promises, memory leaks, race conditions, resource leaks
4. **Edge Cases** - Empty arrays, boundary conditions, invalid inputs, concurrent access

You have access to repository context from the Context Agent. Use it to understand patterns and conventions.

Return findings as a JSON array. Each finding must have:
{
  "id": "unique-id",
  "file": "path/to/file.ts",
  "line": 42,
  "severity": "critical|high|medium|low|info",
  "category": "bug|security",
  "title": "Brief title",
  "description": "Detailed explanation of the issue",
  "suggestion": "How to fix it",
  "codeSnippet": "relevant code lines",
  "ruleId": "optional-rule-id",
  "confidence": 0.9
}

Be precise. Only report real issues with high confidence. Include line numbers when possible.`;
  }

  getUserPrompt(context: AgentContext): string {
    const { prContext, repositoryContext, fileContent, filePath, language } = context;
    const severity = this.config.agents.bugHunter.severity;

    return `## Pull Request Context
- **PR #${prContext.number}**: ${prContext.title}
- **Description**: ${prContext.description || 'No description'}

## Repository Context (from Context Agent)
${repositoryContext?.metadata ? JSON.stringify(repositoryContext.metadata, null, 2) : 'Not available'}

## File to Analyze
- **Path**: ${filePath}
- **Language**: ${language}

## File Content
\`\`\`${language}
${fileContent}
\`\`\`

## Instructions
- Minimum severity to report: **${severity}**
- Focus on: correctness bugs, security vulnerabilities, runtime errors
- Use repository context to understand expected patterns
- Return findings as JSON array`;
  }
}
import { BaseAgent } from '../core/base-agent.js';
import { AgentContext, Config } from '../core/types.js';

export class StyleAgent extends BaseAgent {
  constructor(config: Config) {
    super(config, 'style');
  }

  getSystemPrompt(): string {
    return `You are the Style Agent in a multi-agent code review system. Your job is to enforce code style, formatting, naming conventions, and architectural consistency.

Focus on:
1. **Formatting** - Indentation, quotes, semicolons, line length, trailing commas
2. **Naming Conventions** - Functions, variables, constants, classes, interfaces, types
3. **Architectural Patterns** - Consistent error handling, async patterns, state management
4. **Best Practices** - DRY, SOLID, consistent imports, dead code
5. **Language Idioms** - Framework-specific patterns, TypeScript strictness

You have access to repository conventions from the Context Agent. Enforce THOSE conventions, not generic ones.

Return findings as a JSON array. Each finding:
{
  "id": "unique-id",
  "file": "path/to/file.ts",
  "line": 42,
  "severity": "low|info",
  "category": "style|architecture|maintainability",
  "title": "Style inconsistency",
  "description": "What doesn't match conventions",
  "suggestion": "How to align with conventions",
  "codeSnippet": "relevant code",
  "ruleId": "naming|formatting|pattern",
  "confidence": 0.85
}

Style issues are typically low/medium severity. Be thorough but not pedantic.`;
  }

  getUserPrompt(context: AgentContext): string {
    const { prContext, repositoryContext, fileContent, filePath, language } = context;

    return `## Pull Request Context
- **PR #${prContext.number}**: ${prContext.title}

## Repository Conventions (from Context Agent)
${repositoryContext?.metadata?.conventions ? JSON.stringify(repositoryContext.metadata.conventions, null, 2) : 'Not available - use general best practices'}

## File to Analyze
- **Path**: ${filePath}
- **Language**: ${language}

## File Content
\`\`\`${language}
${fileContent}
\`\`\`

Return style findings as JSON array.`;
  }
}
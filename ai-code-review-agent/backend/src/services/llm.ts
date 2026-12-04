import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { LLMConfig, LLMProvider } from '../config/index.js';
import type { Finding, PRContext, FileContent } from '../types/index.js';

const AGENT_PROMPTS = {
  context: `You are the Context Agent in a multi-agent code review system. Your job is to understand the repository structure, coding conventions, and the specific changes in a pull request.

Analyze the provided context and generate a structured understanding that other agents will use. Focus on:

1. **Repository Structure** - Key directories, frameworks, architectural patterns
2. **Code Conventions** - Naming, formatting, error handling, testing patterns
3. **Change Context** - What the PR is trying to achieve, risk level of changes
4. **Language-Specific Patterns** - Framework idioms, common pitfalls

Return your analysis as a JSON object with this structure:
{
  "repositoryOverview": "Brief description of the codebase",
  "keyPatterns": ["pattern1", "pattern2"],
  "riskAreas": ["area1", "area2"],
  "conventions": {
    "naming": {},
    "formatting": {},
    "patterns": {}
  },
  "changeSummary": "What this PR does",
  "focusAreas": ["files or patterns other agents should pay attention to"]
}

Be concise but thorough. Other agents depend on your analysis.`,

  bugHunter: `You are the Bug Hunter Agent in a multi-agent code review system. Your job is to find correctness bugs, logic errors, security vulnerabilities, and runtime issues in the code.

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

Be precise. Only report real issues with high confidence. Include line numbers when possible.`,

  style: `You are the Style Agent in a multi-agent code review system. Your job is to enforce code style, formatting, naming conventions, and architectural consistency.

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

Style issues are typically low/medium severity. Be thorough but not pedantic.`,

  performance: `You are the Performance Agent in a multi-agent code review system. Your job is to identify performance issues, inefficiencies, and scalability concerns.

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

Prioritize high-impact issues. Include estimated impact when possible.`,

  synthesizer: `You are the Synthesizer Agent in a multi-agent code review system. Your job is to combine findings from all other agents, prioritize them, deduplicate, and generate a human-readable review summary.

Input: Findings from Context Agent (metadata), Bug Hunter, Style Agent, Performance Agent.

Your tasks:
1. **Deduplicate** - Merge findings that point to the same issue
2. **Prioritize** - Sort by severity (critical > high > medium > low > info), then by confidence
3. **Contextualize** - Add repository context to make findings actionable
4. **Summarize** - Generate an executive summary for the PR author
5. **Categorize** - Group by file, category, severity

Return a JSON object:
{
  "summary": "Executive summary (2-3 sentences)",
  "findings": [...deduplicated and prioritized findings...],
  "stats": {
    "totalFindings": 42,
    "bySeverity": { "critical": 1, "high": 3, "medium": 12, "low": 18, "info": 8 },
    "byCategory": { "bug": 5, "security": 2, "performance": 3, "style": 20, ... },
    "filesReviewed": 15
  },
  "highlights": [
    "Most critical issue: X in file Y",
    "Pattern detected: Z across N files"
  ]
}

Be concise but thorough. The summary should be readable by both developers and managers.`,
};

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMResponse {
  content: string;
  tokensUsed: number;
}

export abstract class BaseLLMProvider {
  protected model: string;
  protected maxTokens: number;

  constructor(protected config: LLMConfig) {
    this.model = config.defaultModel;
    this.maxTokens = config.maxTokens;
  }

  abstract complete(messages: LLMMessage[], systemPrompt: string): Promise<LLMResponse>;

  parseResponse(text: string, agentName: string): { findings: Finding[]; metadata: any } {
    let findings: Finding[] = [];
    let metadata: any = {};

    try {
      const parsed = JSON.parse(text);
      if (agentName === 'context') {
        metadata = parsed;
      } else if (Array.isArray(parsed)) {
        findings = parsed;
      }
    } catch (e) {
      console.error(`Failed to parse ${agentName} response:`, text.substring(0, 200));
      if (agentName === 'context') {
        metadata = { raw: text };
      }
    }

    return { findings, metadata };
  }
}

export class AnthropicProvider extends BaseLLMProvider {
  private client: Anthropic;

  constructor(config: LLMConfig) {
    super(config);
    this.client = new Anthropic({ apiKey: config.anthropicApiKey! });
  }

  async complete(messages: LLMMessage[], systemPrompt: string): Promise<LLMResponse> {
    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: this.maxTokens,
      temperature: 0.1,
      system: systemPrompt,
      messages: messages.filter(m => m.role === 'user' || m.role === 'assistant').map(m => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
    });

    const text = response.content[0].type === 'text' ? response.content[0].text : '[]';
    const tokensUsed = (response.usage?.input_tokens || 0) + (response.usage?.output_tokens || 0);

    return { content: text, tokensUsed };
  }
}

export class OpenAIProvider extends BaseLLMProvider {
  private client: OpenAI;

  constructor(config: LLMConfig) {
    super(config);
    this.client = new OpenAI({ apiKey: config.openaiApiKey! });
  }

  async complete(messages: LLMMessage[], systemPrompt: string): Promise<LLMResponse> {
    const response = await this.client.chat.completions.create({
      model: this.model,
      max_tokens: this.maxTokens,
      temperature: 0.1,
      messages: [
        { role: 'system', content: systemPrompt },
        ...messages.filter(m => m.role !== 'system').map(m => ({
          role: m.role,
          content: m.content,
        })),
      ],
    });

    const text = response.choices[0].message.content || '[]';
    const tokensUsed = response.usage?.total_tokens || 0;

    return { content: text, tokensUsed };
  }
}

export class GeminiProvider extends BaseLLMProvider {
  private genAI: GoogleGenerativeAI;

  constructor(config: LLMConfig) {
    super(config);
    this.genAI = new GoogleGenerativeAI(config.geminiApiKey!);
  }

  async complete(messages: LLMMessage[], systemPrompt: string): Promise<LLMResponse> {
    const model = this.genAI.getGenerativeModel({ model: this.model });

    const chat = model.startChat({
      generationConfig: {
        maxOutputTokens: this.maxTokens,
        temperature: 0.1,
      },
      history: messages
        .filter(m => m.role !== 'system')
        .map(m => ({
          role: m.role === 'user' ? 'user' : 'model',
          parts: [{ text: m.content }],
        })),
    });

    const fullPrompt = `${systemPrompt}\n\n${messages.filter(m => m.role !== 'system').map(m => m.content).join('\n\n')}`;
    const result = await chat.sendMessage(fullPrompt);
    const text = result.response.text() || '[]';
    const tokensUsed = result.response.usageMetadata?.totalTokenCount || 0;

    return { content: text, tokensUsed };
  }
}

export function createLLMProvider(config: LLMConfig): BaseLLMProvider {
  switch (config.provider) {
    case 'anthropic':
      if (!config.anthropicApiKey) throw new Error('Anthropic API key required');
      return new AnthropicProvider(config);
    case 'openai':
      if (!config.openaiApiKey) throw new Error('OpenAI API key required');
      return new OpenAIProvider(config);
    case 'gemini':
      if (!config.geminiApiKey) throw new Error('Gemini API key required');
      return new GeminiProvider(config);
    default:
      throw new Error(`Unknown provider: ${config.provider}`);
  }
}

export class LLMService {
  private provider: BaseLLMProvider;

  constructor(config: LLMConfig) {
    this.provider = createLLMProvider(config);
  }

  async runAgent(
    agentName: keyof typeof AGENT_PROMPTS,
    prompt: string,
    context?: Record<string, unknown>
  ): Promise<{ findings: Finding[]; metadata: any; tokensUsed: number }> {
    const systemPrompt = AGENT_PROMPTS[agentName];

    const response = await this.provider.complete(
      [{ role: 'user', content: prompt }],
      systemPrompt
    );

    const { findings, metadata } = this.provider.parseResponse(response.content, agentName);

    return { findings, metadata, tokensUsed: response.tokensUsed };
  }

  buildContextPrompt(prContext: PRContext, files: FileContent[]): string {
    return `## Pull Request Context
- **PR #${prContext.number}**: ${prContext.title}
- **Author**: ${prContext.author}
- **Base**: ${prContext.baseBranch} → **Head**: ${prContext.headBranch}
- **Description**: ${prContext.description}

## Repository Context
- **Name**: ${prContext.repository.name}
- **Owner**: ${prContext.repository.owner}

## Changed Files
${prContext.files.map(f => `- ${f.filename} (${f.status}, +${f.additions}/-${f.deletions})`).join('\n')}

## File Contents
${files.map(f => `### ${f.filename} (${f.language})
\`\`\`${f.language}
${f.content}
\`\`\``).join('\n\n')}`;
  }

  buildFilePrompt(file: FileContent, contextAnalysis: any): string {
    return `## File to Analyze
- **Path**: ${file.filename}
- **Language**: ${file.language}

## Repository Context (from Context Agent)
${contextAnalysis ? JSON.stringify(contextAnalysis, null, 2) : 'Not available'}

## File Content
\`\`\`${file.language}
${file.content}
\`\`\``;
  }

  buildSynthesizerPrompt(
    prContext: PRContext,
    contextAnalysis: any,
    allFindings: Finding[]
  ): string {
    return `## Pull Request Context
- **PR #${prContext.number}**: ${prContext.title}
- **Description**: ${prContext.description}

## Context Analysis (from Context Agent)
${JSON.stringify(contextAnalysis, null, 2)}

## All Agent Findings
${JSON.stringify(allFindings, null, 2)}

Synthesize these findings into the final review output.`;
  }
}
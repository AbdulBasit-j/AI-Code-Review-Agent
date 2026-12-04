import { z } from 'zod';

export const LLMProviderSchema = z.enum(['anthropic', 'openai', 'gemini']);
export type LLMProvider = z.infer<typeof LLMProviderSchema>;

export const LLMConfigSchema = z.object({
  provider: LLMProviderSchema.default('anthropic'),
  anthropicApiKey: z.string().optional(),
  openaiApiKey: z.string().optional(),
  geminiApiKey: z.string().optional(),
  defaultModel: z.string().default('claude-3-5-sonnet-20241022'),
  maxTokens: z.coerce.number().default(4096),
  reviewTimeoutMs: z.coerce.number().default(300000),
});

export type LLMConfig = z.infer<typeof LLMConfigSchema>;

export const ReviewRequestSchema = z.object({
  prNumber: z.number().int().positive(),
  githubToken: z.string().min(1),
  githubOwner: z.string().min(1),
  githubRepo: z.string().min(1),
  llmProvider: LLMProviderSchema.optional(),
  model: z.string().optional(),
  maxTokens: z.number().optional(),
  anthropicKey: z.string().optional(),
  openaiKey: z.string().optional(),
  geminiKey: z.string().optional(),
}).refine(
  (data) => !!(data.anthropicKey || data.openaiKey || data.geminiKey),
  { message: 'At least one LLM API key must be provided', path: ['llmProvider'] }
);

export type ReviewRequest = z.infer<typeof ReviewRequestSchema>;

export const FindingSchema = z.object({
  id: z.string(),
  file: z.string(),
  line: z.number().int().nonnegative().optional(),
  severity: z.enum(['critical', 'high', 'medium', 'low', 'info']),
  category: z.enum(['bug', 'security', 'performance', 'style', 'architecture', 'documentation', 'testing', 'maintainability']),
  title: z.string(),
  description: z.string(),
  suggestion: z.string().optional(),
  codeSnippet: z.string().optional(),
  confidence: z.number().min(0).max(1),
  ruleId: z.string().optional(),
});

export type Finding = z.infer<typeof FindingSchema>;

export const ReviewResponseSchema = z.object({
  prNumber: z.number(),
  timestamp: z.string(),
  summary: z.string(),
  findings: z.array(FindingSchema),
  stats: z.object({
    totalFindings: z.number(),
    bySeverity: z.record(z.number()),
    byCategory: z.record(z.number()),
    filesReviewed: z.number(),
    tokensUsed: z.number(),
    durationMs: z.number(),
  }),
  agentResults: z.array(z.object({
    agentName: z.string(),
    findings: z.array(FindingSchema),
    metadata: z.record(z.unknown()),
    tokensUsed: z.number(),
    durationMs: z.number(),
  })).optional(),
});

export type ReviewResponse = z.infer<typeof ReviewResponseSchema>;

export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded', 'down']),
  version: z.string(),
  uptime: z.number(),
  dependencies: z.object({
    database: z.enum(['connected', 'disconnected', 'unconfigured']),
    redis: z.enum(['connected', 'disconnected', 'unconfigured']),
    github: z.enum(['configured', 'unconfigured']),
    anthropic: z.enum(['configured', 'unconfigured']),
  }),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const WebhookEventSchema = z.object({
  action: z.enum(['opened', 'synchronize', 'reopened', 'closed']),
  number: z.number(),
  pull_request: z.object({
    number: z.number(),
    title: z.string(),
    body: z.string().nullable(),
    head: z.object({ ref: z.string(), sha: z.string() }),
    base: z.object({ ref: z.string(), sha: z.string() }),
    user: z.object({ login: z.string() }),
  }),
  repository: z.object({
    full_name: z.string(),
    owner: z.object({ login: z.string() }),
    name: z.string(),
  }),
});

export type WebhookEvent = z.infer<typeof WebhookEventSchema>;

export interface PRFile {
  filename: string;
  status: 'added' | 'modified' | 'removed' | 'renamed';
  additions: number;
  deletions: number;
  patch?: string;
  previousFilename?: string;
}

export interface PRContext {
  number: number;
  title: string;
  description: string;
  author: string;
  baseBranch: string;
  headBranch: string;
  headSha: string;
  files: PRFile[];
  repository: {
    name: string;
    owner: string;
    defaultBranch: string;
  };
}

export interface FileContent {
  filename: string;
  content: string;
  language: string;
}

export interface AgentResult {
  agentName: string;
  findings: Finding[];
  metadata: Record<string, unknown>;
  tokensUsed: number;
  durationMs: number;
}

export interface QueuedReviewJob {
  id: string;
  prNumber: number;
  owner: string;
  repo: string;
  githubToken: string;
  anthropicKey: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  result?: ReviewResponse;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
}
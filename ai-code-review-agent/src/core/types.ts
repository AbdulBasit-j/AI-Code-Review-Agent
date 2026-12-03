import { z } from 'zod';

// Configuration schema
export const ConfigSchema = z.object({
  github: z.object({
    token: z.string(),
    owner: z.string(),
    repo: z.string(),
  }),
  anthropic: z.object({
    apiKey: z.string(),
    model: z.enum(['claude-opus-4', 'claude-sonnet-4', 'claude-haiku-3-5']).default('claude-sonnet-4'),
    maxTokens: z.number().default(4096),
  }),
  review: z.object({
    maxFilesPerRun: z.number().default(20),
    maxTokensPerFile: z.number().default(8000),
    enableLearning: z.boolean().default(false),
    customRulesPath: z.string().optional(),
  }),
  agents: z.object({
    context: z.object({ enabled: z.boolean().default(true) }),
    bugHunter: z.object({ enabled: z.boolean().default(true), severity: z.enum(['low', 'medium', 'high']).default('medium') }),
    style: z.object({ enabled: z.boolean().default(true) }),
    performance: z.object({ enabled: z.boolean().default(true) }),
    synthesizer: z.object({ enabled: z.boolean().default(true) }),
  }),
});

export type Config = z.infer<typeof ConfigSchema>;

// PR context types
export interface PRContext {
  number: number;
  title: string;
  description: string;
  author: string;
  baseBranch: string;
  headBranch: string;
  files: PRFile[];
  repository: {
    name: string;
    owner: string;
    defaultBranch: string;
    languages: Record<string, number>;
  };
}

export interface PRFile {
  filename: string;
  status: 'added' | 'modified' | 'removed' | 'renamed';
  additions: number;
  deletions: number;
  patch?: string;
  previousFilename?: string;
}

// Review finding types
export const FindingSeveritySchema = z.enum(['critical', 'high', 'medium', 'low', 'info']);
export type FindingSeverity = z.infer<typeof FindingSeveritySchema>;

export const FindingCategorySchema = z.enum([
  'bug',
  'security',
  'performance',
  'style',
  'architecture',
  'documentation',
  'testing',
  'maintainability',
]);
export type FindingCategory = z.infer<typeof FindingCategorySchema>;

export interface Finding {
  id: string;
  file: string;
  line?: number;
  column?: number;
  severity: FindingSeverity;
  category: FindingCategory;
  title: string;
  description: string;
  suggestion?: string;
  codeSnippet?: string;
  ruleId?: string;
  confidence: number; // 0-1
}

export interface AgentResult {
  agentName: string;
  findings: Finding[];
  metadata: Record<string, unknown>;
  tokensUsed: number;
  durationMs: number;
}

export interface ReviewResult {
  prNumber: number;
  timestamp: string;
  summary: string;
  findings: Finding[];
  stats: {
    totalFindings: number;
    bySeverity: Record<FindingSeverity, number>;
    byCategory: Record<FindingCategory, number>;
    filesReviewed: number;
    tokensUsed: number;
    durationMs: number;
  };
  agentResults: AgentResult[];
}

// Agent prompt context
export interface AgentContext {
  config: Config;
  prContext: PRContext;
  fileContent: string;
  filePath: string;
  language: string;
  repositoryContext?: RepositoryContext;
  metadata?: Record<string, unknown>;
}

export interface RepositoryContext {
  structure: FileTreeNode[];
  conventions: CodeConventions;
  recentCommits: CommitSummary[];
  metadata?: Record<string, unknown>;
}

export interface FileTreeNode {
  name: string;
  path: string;
  type: 'file' | 'directory';
  children?: FileTreeNode[];
  language?: string;
}

export interface CodeConventions {
  naming: NamingConventions;
  formatting: FormattingConventions;
  patterns: PatternConventions;
}

export interface NamingConventions {
  functions: string;
  variables: string;
  constants: string;
  classes: string;
  interfaces: string;
  types: string;
}

export interface FormattingConventions {
  indentation: 'tabs' | 'spaces';
  indentSize: number;
  quotes: 'single' | 'double';
  semicolons: boolean;
  trailingCommas: boolean;
  maxLineLength: number;
}

export interface PatternConventions {
  errorHandling: string;
  asyncPattern: 'async/await' | 'promises' | 'callbacks';
  stateManagement: string;
  testingPattern: string;
}

export interface CommitSummary {
  hash: string;
  message: string;
  author: string;
  date: string;
  filesChanged: number;
}
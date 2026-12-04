export type LLMProvider = 'anthropic' | 'openai' | 'gemini';

export interface Finding {
  id: string;
  file: string;
  line?: number;
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info';
  category: 'bug' | 'security' | 'performance' | 'style' | 'architecture' | 'documentation' | 'testing' | 'maintainability';
  title: string;
  description: string;
  suggestion?: string;
  codeSnippet?: string;
  confidence: number;
  ruleId?: string;
}

export interface ReviewStats {
  totalFindings: number;
  bySeverity: Record<string, number>;
  byCategory: Record<string, number>;
  filesReviewed: number;
  tokensUsed: number;
  durationMs: number;
}

export interface AgentResult {
  agentName: string;
  findings: Finding[];
  metadata: Record<string, unknown>;
  tokensUsed: number;
  durationMs: number;
}

export interface ReviewResponse {
  prNumber: number;
  timestamp: string;
  summary: string;
  findings: Finding[];
  stats: ReviewStats;
  agentResults?: AgentResult[];
}

export interface ReviewRequest {
  prNumber: number;
  githubToken: string;
  githubOwner: string;
  githubRepo: string;
  llmProvider?: LLMProvider;
  model?: string;
  maxTokens?: number;
  anthropicKey?: string;
  openaiKey?: string;
  geminiKey?: string;
}

export interface Credentials {
  githubToken: string;
  githubOwner: string;
  githubRepo: string;
  llmProvider: LLMProvider;
  anthropicKey?: string;
  openaiKey?: string;
  geminiKey?: string;
  model?: string;
  maxTokens?: number;
}

export interface HealthResponse {
  status: 'ok' | 'degraded' | 'down';
  version: string;
  uptime: number;
  dependencies: {
    database: 'connected' | 'disconnected' | 'unconfigured';
    redis: 'connected' | 'disconnected' | 'unconfigured';
    github: 'configured' | 'unconfigured';
    llm: 'configured' | 'unconfigured';
  };
}
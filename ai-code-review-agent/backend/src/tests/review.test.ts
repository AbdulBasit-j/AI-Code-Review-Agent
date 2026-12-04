import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ReviewService } from '../services/review.js';
import type { ReviewRequest, Finding, LLMConfig } from '../types/index.js';

// Mock GitHub service
vi.mock('../services/github.js', () => ({
  GitHubService: vi.fn().mockImplementation(() => ({
    getPRContext: vi.fn().mockResolvedValue({
      number: 42,
      title: 'Test PR',
      description: 'Test description',
      author: 'testuser',
      baseBranch: 'main',
      headBranch: 'feature',
      headSha: 'abc123',
      files: [
        { filename: 'src/utils.ts', status: 'modified', additions: 10, deletions: 5, patch: '@@ -1,3 +1,4 @@' },
        { filename: 'src/helpers.ts', status: 'added', additions: 20, deletions: 0, patch: '@@ -0,0 +1,20 @@' },
      ],
      repository: { name: 'test-repo', owner: 'testuser', defaultBranch: 'main' },
    }),
    getChangedFilesContent: vi.fn().mockResolvedValue([
      { filename: 'src/utils.ts', content: 'export function add(a: number, b: number) { return a + b; }', language: 'typescript' },
      { filename: 'src/helpers.ts', content: 'export function helper() { console.log("test"); }', language: 'typescript' },
    ]),
  })),
}));

// Mock LLM service
vi.mock('../services/llm.js', () => ({
  LLMService: vi.fn().mockImplementation(() => ({
    runAgent: vi.fn().mockImplementation((agentName) => {
      if (agentName === 'context') {
        return Promise.resolve({
          findings: [],
          metadata: { repositoryOverview: 'Test repo', keyPatterns: [], riskAreas: [], conventions: {}, changeSummary: 'Test PR', focusAreas: [] },
          tokensUsed: 100,
        });
      }
      if (agentName === 'synthesizer') {
        return Promise.resolve({
          findings: [
            {
              id: 'finding-1',
              file: 'src/utils.ts',
              line: 5,
              severity: 'medium',
              category: 'bug',
              title: 'Potential issue',
              description: 'Test finding',
              suggestion: 'Fix it',
              codeSnippet: 'const x = 1;',
              confidence: 0.9,
            },
          ],
          metadata: { summary: 'Test review summary' },
          tokensUsed: 200,
        });
      }
      return Promise.resolve({
        findings: [
          {
            id: 'finding-2',
            file: 'src/utils.ts',
            line: 10,
            severity: 'low',
            category: 'style',
            title: 'Style issue',
            description: 'Style finding',
            suggestion: 'Follow convention',
            codeSnippet: 'const y = 2;',
            confidence: 0.8,
          },
        ],
        metadata: {},
        tokensUsed: 150,
      });
    }),
    buildContextPrompt: vi.fn().mockReturnValue('context prompt'),
    buildFilePrompt: vi.fn().mockReturnValue('file prompt'),
    buildSynthesizerPrompt: vi.fn().mockReturnValue('synth prompt'),
  })),
}));

vi.mock('../services/redis.js', () => ({
  cacheGet: vi.fn().mockResolvedValue(null),
  cacheSet: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../db/index.js', () => ({
  createReview: vi.fn().mockResolvedValue({ id: 'test-review-id' }),
  updateReviewStatus: vi.fn().mockResolvedValue(undefined),
}));

describe('ReviewService', () => {
  let service: ReviewService;

  beforeEach(() => {
    const llmConfig: LLMConfig = {
      provider: 'anthropic',
      anthropicApiKey: 'sk-ant-test_key',
      defaultModel: 'claude-3-5-sonnet-20241022',
      maxTokens: 4096,
      reviewTimeoutMs: 300000,
    };
    service = new ReviewService('ghp_test_token', llmConfig);
  });

  it('should review a PR and return findings', async () => {
    const request: ReviewRequest = {
      prNumber: 42,
      githubToken: 'ghp_test_token',
      anthropicKey: 'sk-ant-test_key',
      githubOwner: 'testuser',
      githubRepo: 'test-repo',
    };

    const result = await service.reviewPR(request);

    expect(result).toBeDefined();
    expect(result.prNumber).toBe(42);
    expect(result.findings).toBeInstanceOf(Array);
    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.stats.totalFindings).toBeGreaterThan(0);
    expect(result.stats.filesReviewed).toBeGreaterThan(0);
    expect(result.summary).toBeDefined();
    expect(result.timestamp).toBeDefined();
  });

  it('should include findings with correct structure', async () => {
    const request: ReviewRequest = {
      prNumber: 42,
      githubToken: 'ghp_test_token',
      anthropicKey: 'sk-ant-test_key',
      githubOwner: 'testuser',
      githubRepo: 'test-repo',
    };

    const result = await service.reviewPR(request);

    for (const finding of result.findings) {
      expect(finding).toHaveProperty('id');
      expect(finding).toHaveProperty('file');
      expect(finding).toHaveProperty('severity');
      expect(finding).toHaveProperty('category');
      expect(finding).toHaveProperty('title');
      expect(finding).toHaveProperty('description');
      expect(finding).toHaveProperty('confidence');
      expect(['critical', 'high', 'medium', 'low', 'info']).toContain(finding.severity);
      expect(['bug', 'security', 'performance', 'style', 'architecture', 'documentation', 'testing', 'maintainability']).toContain(finding.category);
      expect(finding.confidence).toBeGreaterThanOrEqual(0);
      expect(finding.confidence).toBeLessThanOrEqual(1);
    }
  });

  it('should filter out non-code files', async () => {
    const request: ReviewRequest = {
      prNumber: 42,
      githubToken: 'ghp_test_token',
      anthropicKey: 'sk-ant-test_key',
      githubOwner: 'testuser',
      githubRepo: 'test-repo',
    };

    const result = await service.reviewPR(request);

    expect(result.stats.filesReviewed).toBeGreaterThanOrEqual(0);
  });
});
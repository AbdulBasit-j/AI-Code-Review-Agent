import crypto from 'crypto';
import { GitHubService } from './github.js';
import { LLMService } from './llm.js';
import { getRedis, cacheGet, cacheSet } from './redis.js';
import { createReview, updateReviewStatus, getReview } from '../db/index.js';
import { getConfig } from '../config/index.js';
import type { ReviewRequest, ReviewResponse, Finding, PRContext, FileContent, AgentResult, LLMConfig } from '../types/index.js';

export class ReviewService {
  private github: GitHubService;
  private llm: LLMService;

  constructor(githubToken: string, llmConfig: LLMConfig) {
    this.github = new GitHubService(githubToken);
    this.llm = new LLMService(llmConfig);
  }

  async reviewPR(request: ReviewRequest): Promise<ReviewResponse> {
    const config = getConfig();
    const cacheKey = `review:${request.githubOwner}/${request.githubRepo}#${request.prNumber}`;

    // Check cache first
    const cached = await cacheGet<ReviewResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    // Create DB record
    const tokenHash = crypto.createHash('sha256').update(request.githubToken).digest('hex');
    const keyHash = crypto.createHash('sha256').update(request.anthropicKey || request.openaiKey || request.geminiKey || '').digest('hex');
    const { id: reviewId } = await createReview({
      prNumber: request.prNumber,
      owner: request.githubOwner,
      repo: request.githubRepo,
      githubTokenHash: tokenHash,
      anthropicKeyHash: keyHash,
    });

    await updateReviewStatus(reviewId, 'processing');

    // Build LLM config from request
    const llmConfig = {
      provider: request.llmProvider || config.llm?.provider || 'anthropic',
      anthropicApiKey: request.anthropicKey,
      openaiApiKey: request.openaiKey,
      geminiApiKey: request.geminiKey,
      defaultModel: request.model || config.llm?.defaultModel || 'claude-3-5-sonnet-20241022',
      maxTokens: request.maxTokens || config.llm?.maxTokens || 4096,
      reviewTimeoutMs: config.llm?.reviewTimeoutMs || 300000,
    };

    // Recreate LLM service with request-specific config
    const { LLMService } = await import('./llm.js');
    this.llm = new LLMService(llmConfig);

    try {
      // 1. Fetch PR context
      const prContext = await this.github.getPRContext(
        request.githubOwner,
        request.githubRepo,
        request.prNumber
      );

      // 2. Fetch changed files content
      const files = await this.github.getChangedFilesContent(
        request.githubOwner,
        request.githubRepo,
        request.prNumber,
        prContext.headSha
      );

      // Filter files to review
      const filesToReview = this.filterFiles(files);
      console.log(`Reviewing ${filesToReview.length} files for PR #${request.prNumber}`);

      // 3. Run Context Agent (once per PR)
      let contextAnalysis: any = {};
      const contextPrompt = this.llm.buildContextPrompt(prContext, filesToReview);
      const contextResult = await this.llm.runAgent('context', contextPrompt);
      contextAnalysis = contextResult.metadata;
      console.log('Context Agent complete');

      // 4. Run file-level agents in parallel batches
      const allAgentResults: AgentResult[] = [];
      const batchSize = 3;

      for (let i = 0; i < filesToReview.length; i += batchSize) {
        const batch = filesToReview.slice(i, i + batchSize);
        const batchResults = await Promise.all(
          batch.map((file) => this.runFileAgents(file, contextAnalysis, prContext))
        );
        allAgentResults.push(...batchResults.flat());
      }

      // 5. Run Synthesizer
      const allFindings = allAgentResults.flatMap(r => r.findings);
      const synthPrompt = this.llm.buildSynthesizerPrompt(prContext, contextAnalysis, allFindings);
      const synthResult = await this.llm.runAgent('synthesizer', synthPrompt);

      // Build final response
      const response: ReviewResponse = {
        prNumber: request.prNumber,
        timestamp: new Date().toISOString(),
        summary: synthResult.metadata.summary || `Review of PR #${request.prNumber}`,
        findings: synthResult.findings,
        stats: {
          totalFindings: synthResult.findings.length,
          bySeverity: this.countBySeverity(synthResult.findings),
          byCategory: this.countByCategory(synthResult.findings),
          filesReviewed: filesToReview.length,
          tokensUsed: allAgentResults.reduce((sum, r) => sum + r.tokensUsed, 0) + synthResult.tokensUsed,
          durationMs: allAgentResults.reduce((sum, r) => sum + r.durationMs, 0) + synthResult.metadata.durationMs || 0,
        },
        agentResults: allAgentResults,
      };

      // Cache result
      await cacheSet(cacheKey, response, 3600);

      // Update DB
      await updateReviewStatus(reviewId, 'completed', response);

      return response;
    } catch (error) {
      await updateReviewStatus(reviewId, 'failed', undefined, error instanceof Error ? error.message : 'Unknown error');
      throw error;
    }
  }

  private async runFileAgents(
    file: FileContent,
    contextAnalysis: any,
    prContext: PRContext
  ): Promise<AgentResult[]> {
    const filePrompt = this.llm.buildFilePrompt(file, contextAnalysis);
    const agents = ['bugHunter', 'style', 'performance'] as const;

    const results = await Promise.all(
      agents.map(async (agent) => {
        const startTime = Date.now();
        const result = await this.llm.runAgent(agent, filePrompt, { contextAnalysis });
        return {
          agentName: agent,
          findings: result.findings,
          metadata: { contextAnalysis },
          tokensUsed: result.tokensUsed,
          durationMs: Date.now() - startTime,
        };
      })
    );

    return results;
  }

  private filterFiles(files: FileContent[]): FileContent[] {
    const skipPatterns = [
      /\.(md|txt|json|yaml|yml|lock)$/i,
      /^(dist|build|node_modules|\.git)/,
      /\.(min|bundle)\.js$/i,
      /__snapshots__/i,
      /\.d\.ts$/i,
    ];

    return files.filter((file) => {
      return !skipPatterns.some((pattern) => pattern.test(file.filename));
    }).slice(0, 20); // Limit for token budget
  }

  private countBySeverity(findings: Finding[]): Record<string, number> {
    const counts: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
    for (const f of findings) {
      counts[f.severity] = (counts[f.severity] || 0) + 1;
    }
    return counts;
  }

  private countByCategory(findings: Finding[]): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const f of findings) {
      counts[f.category] = (counts[f.category] || 0) + 1;
    }
    return counts;
  }
}
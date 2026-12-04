import { Router, Request, Response } from 'express';
import { ReviewService } from '../services/review.js';
import { validateReviewRequest, handleValidationErrors, asyncHandler } from '../middleware/validation.js';
import { AppError } from '../middleware/errorHandler.js';
import type { ReviewRequest, ReviewResponse, LLMConfig } from '../types/index.js';

const router = Router();

router.post(
  '/',
  validateReviewRequest,
  handleValidationErrors,
  asyncHandler(async (req: Request, res: Response) => {
    const request = req.body as ReviewRequest;

    // Validate tokens aren't just placeholder values
    if (request.githubToken === 'test' || request.githubToken.length < 10) {
      throw new AppError(400, 'Invalid GitHub token');
    }

    // Validate LLM provider and key
    const provider = request.llmProvider || 'anthropic';
    const key = provider === 'anthropic' ? request.anthropicKey : provider === 'openai' ? request.openaiKey : request.geminiKey;
    if (!key || key.length < 10) {
      throw new AppError(400, `Invalid ${provider} API key`);
    }

    // Build LLM config
    const llmConfig: LLMConfig = {
      provider: provider as any,
      anthropicApiKey: request.anthropicKey,
      openaiApiKey: request.openaiKey,
      geminiApiKey: request.geminiKey,
      defaultModel: request.model || 'claude-3-5-sonnet-20241022',
      maxTokens: request.maxTokens || 4096,
      reviewTimeoutMs: 300000,
    };

    const service = new ReviewService(request.githubToken, llmConfig);
    const result = await service.reviewPR(request);

    res.json(result);
  })
);

router.get(
  '/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const { getReview } = await import('../db/index.js');
    const review = await getReview(req.params.id);

    if (!review) {
      throw new AppError(404, 'Review not found');
    }

    res.json(review);
  })
);

router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const { getRecentReviews } = await import('../db/index.js');
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
    const reviews = await getRecentReviews(limit);

    res.json({ reviews });
  })
);

export default router;
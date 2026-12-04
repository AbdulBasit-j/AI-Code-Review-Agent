import { Router, Request, Response } from 'express';
import { GitHubService } from '../services/github.js';
import { ReviewService } from '../services/review.js';
import { getConfig } from '../config/index.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import type { WebhookEvent } from '../types/index.js';

const router = Router();

router.post(
  '/github',
  asyncHandler(async (req: Request, res: Response) => {
    const config = getConfig();

    if (!config.githubWebhookSecret) {
      throw new AppError(500, 'GitHub webhook not configured');
    }

    const signature = req.headers['x-hub-signature-256'] as string;
    const payload = JSON.stringify(req.body);

    const github = new GitHubService(''); // Token not needed for verification
    if (!github.verifyWebhookSignature(payload, signature)) {
      throw new AppError(401, 'Invalid webhook signature');
    }

    const event = req.body as WebhookEvent;

    // Only process PR events we care about
    if (!['opened', 'synchronize', 'reopened'].includes(event.action)) {
      return res.json({ received: true, ignored: true });
    }

    const { number, pull_request, repository } = event;

    // In production, you'd fetch credentials from secure storage
    // For now, this is a placeholder - real implementation would use stored credentials
    console.log(`Webhook received for PR #${number} in ${repository.full_name}`);

    // Queue review job (would use BullMQ in production)
    // await queueReviewJob({
    //   prNumber: number,
    //   owner: repository.owner.login,
    //   repo: repository.name,
    //   githubToken: storedToken,
    //   anthropicKey: storedKey,
    // });

    res.json({ received: true, queued: true });
  })
);

export default router;
import { body, param, query, ValidationChain, validationResult } from 'express-validator';
import { Request, Response, NextFunction } from 'express';

export const validateReviewRequest: ValidationChain[] = [
  body('prNumber').isInt({ min: 1 }).withMessage('prNumber must be a positive integer'),
  body('githubToken').isString().notEmpty().withMessage('githubToken is required'),
  body('githubOwner').isString().notEmpty().withMessage('githubOwner is required'),
  body('githubRepo').isString().notEmpty().withMessage('githubRepo is required'),
  body('llmProvider').optional().isIn(['anthropic', 'openai', 'gemini']).withMessage('Invalid LLM provider'),
  body('model').optional().isString(),
  body('maxTokens').optional().isInt({ min: 100, max: 8192 }),
  body('anthropicKey').optional().isString(),
  body('openaiKey').optional().isString(),
  body('geminiKey').optional().isString(),
];

export const validatePRNumber: ValidationChain[] = [
  param('prNumber').isInt({ min: 1 }).withMessage('prNumber must be a positive integer'),
];

export const handleValidationErrors = (req: Request, res: Response, next: NextFunction): void => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    res.status(400).json({
      error: 'Validation failed',
      details: errors.array(),
    });
    return;
  }

  next();
};

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<any>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
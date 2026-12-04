import { useState } from 'react';
import { GitBranch, Play, Loader2 } from 'lucide-react';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from './ui/Card';
import { Badge } from './ui/Badge';
import { useAuthStore } from '../store/authStore';
import { apiService } from '../services/api';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import type { ReviewResponse, ReviewRequest, LLMProvider } from '../types';

interface ReviewFormProps {
  onReviewComplete?: (result: ReviewResponse) => void;
}

export function ReviewForm({ onReviewComplete }: ReviewFormProps) {
  const { credentials, getLLMKey } = useAuthStore();
  const queryClient = useQueryClient();
  const [recentReviews, setRecentReviews] = useState<ReviewResponse[]>([]);
  const [prNumber, setPrNumber] = useState('');

  const getLLMKeyForProvider = (provider: LLMProvider) => {
    return getLLMKey(provider) ||
      (provider === 'anthropic' ? credentials?.anthropicKey
        : provider === 'openai' ? credentials?.openaiKey
        : credentials?.geminiKey);
  };

  const reviewMutation = useMutation({
    mutationFn: (prNum: number) => {
      const provider = credentials?.llmProvider || 'anthropic';
      const request: ReviewRequest = {
        prNumber: prNum,
        githubToken: credentials!.githubToken,
        githubOwner: credentials!.githubOwner,
        githubRepo: credentials!.githubRepo,
        llmProvider: provider,
        model: credentials?.model,
        maxTokens: credentials?.maxTokens,
        [provider === 'anthropic' ? 'anthropicKey' : provider === 'openai' ? 'openaiKey' : 'geminiKey']: getLLMKeyForProvider(provider)!,
      };
      return apiService.reviewPR(request);
    },
    onSuccess: (result) => {
      toast.success(`Review completed — found ${result.stats.totalFindings} issues`);
      queryClient.invalidateQueries({ queryKey: ['reviews'] });
      setRecentReviews(prev => [result, ...prev.slice(0, 9)]);
      onReviewComplete?.(result);
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prNumber.trim()) return;
    reviewMutation.mutate(parseInt(prNumber, 10));
  };

  return (
    <div className="space-y-6">
      <Card variant="outlined" padding="lg">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Review a Pull Request</CardTitle>
              <CardDescription>Enter a PR number to start the AI code review</CardDescription>
            </div>
            <Badge variant="info">Multi-Agent Review</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Input
                type="number"
                label="PR Number"
                placeholder="e.g., 42"
                value={prNumber}
                onChange={(e) => setPrNumber(e.target.value)}
                required
                error={prNumber && isNaN(parseInt(prNumber)) ? 'Must be a number' : undefined}
              />
            </div>
            <div className="flex items-end">
              <Button
                type="submit"
                size="lg"
                loading={reviewMutation.isPending}
                disabled={!prNumber.trim() || reviewMutation.isPending}
              >
                <GitBranch className="w-4 h-4" />
                {reviewMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Reviewing...
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    Start Review
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {recentReviews.length > 0 && (
        <Card variant="outlined" padding="lg">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Recent Reviews</CardTitle>
                <CardDescription>Click to view previous review results</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {recentReviews.map((review) => (
                <div
                  key={review.prNumber}
                  className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                  onClick={() => onReviewComplete?.(review)}
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-lg bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
                      <GitBranch className="w-5 h-5 text-primary-600 dark:text-primary-400" />
                    </div>
                    <div>
                      <p className="font-medium text-slate-900 dark:text-slate-100">PR #{review.prNumber}</p>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        {review.stats.totalFindings} issues • {review.stats.filesReviewed} files
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={review.stats.bySeverity.critical > 0 ? 'critical' : review.stats.bySeverity.high > 0 ? 'high' : review.stats.bySeverity.medium > 0 ? 'medium' : 'low'}>
                      {review.stats.totalFindings} findings
                    </Badge>
                    <span className="text-sm text-slate-500 dark:text-slate-400">
                      {new Date(review.timestamp).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
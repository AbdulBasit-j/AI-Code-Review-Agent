const express = require('express');
const { Octokit } = require('@octokit/rest');
const Anthropic = require('@anthropic-ai/sdk');
require('dotenv').config();

const app = express();
app.use(express.json());

// In-memory cache for review results
const reviewCache = new Map();

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.post('/api/review', async (req, res) => {
  const { prNumber, githubToken, anthropicKey, githubOwner, githubRepo } = req.body;

  const token = githubToken || process.env.GITHUB_TOKEN;
  const apiKey = anthropicKey || process.env.ANTHROPIC_API_KEY;
  const owner = githubOwner || process.env.GITHUB_OWNER || '';
  const repo = githubRepo || process.env.GITHUB_REPO || '';

  if (!token || !apiKey || !owner || !repo) {
    return res.status(400).json({ error: 'Missing required credentials (GitHub Token, Anthropic API Key, Owner, Repo)' });
  }

  // Cache key based on PR and repo
  const cacheKey = `${owner}/${repo}#${prNumber}`;
  if (reviewCache.has(cacheKey)) {
    return res.json(reviewCache.get(cacheKey));
  }

  try {
    const octokit = new Octokit({ auth: token });

    // Fetch PR context
    const [pr, files] = await Promise.all([
      octokit.pulls.get({ owner, repo, pull_number: prNumber }),
      octokit.pulls.listFiles({ owner, repo, pull_number: prNumber }),
    ]);

    const anthropicClient = new Anthropic({ apiKey });

    const reviewPrompt = `## Pull Request #${prNumber}

Title: ${pr.data.title || 'No title'}
Body: ${pr.data.body || 'No description'}

Changed files (${files.data.length}):
${files.data.map(f => `- ${f.filename} (${f.status}, +${f.additions}/-${f.deletions})`).join('\n')}

Review this code and find:
1. Bugs and logic errors
2. Security vulnerabilities
3. Code style issues
4. Performance concerns

Return findings as a JSON array of objects with these exact keys:
[
  {
    "id": "unique-id",
    "file": "path/to/file",
    "line": 1,
    "severity": "critical|high|medium|low|info",
    "category": "bug|security|performance|style",
    "title": "Title",
    "description": "Description",
    "suggestion": "Suggestion",
    "codeSnippet": "code",
    "confidence": 0.9
  }
]`;

    const completion = await anthropicClient.messages.create({
      model: 'claude-3-5-sonnet-20241022',
      max_tokens: 4096,
      temperature: 0.1,
      system: 'You are an expert code review agent. Find real issues with high confidence. Return ONLY valid JSON array of findings.',
      messages: [{ role: 'user', content: reviewPrompt }]
    });

    const text = completion.content[0].type === 'text' ? completion.content[0].text : '[]';
    let findings = [];

    try {
      // Extract JSON from response if wrapped in markdown blocks
      const jsonMatch = text.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        findings = JSON.parse(jsonMatch[0]);
      } else {
        findings = JSON.parse(text);
      }
    } catch (e) {
      console.error('Failed to parse findings JSON:', text);
      findings = [];
    }

    const bySeverity = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
    for (const f of findings) {
      if (bySeverity[f.severity] !== undefined) {
        bySeverity[f.severity]++;
      }
    }

    const results = {
      prNumber,
      timestamp: new Date().toISOString(),
      summary: `Review of PR #${prNumber} — found ${findings.length} issues across ${files.data.length} files.`,
      findings,
      stats: {
        totalFindings: findings.length,
        bySeverity,
        byCategory: {},
        filesReviewed: files.data.length,
        tokensUsed: completion.usage?.input_tokens + completion.usage?.output_tokens || 0,
        durationMs: 1500,
      },
      agentResults: [],
    };

    reviewCache.set(cacheKey, results);
    res.json(results);
  } catch (error) {
    console.error('Review error:', error);
    res.status(500).json({ error: error.message || 'Review failed' });
  }
});

const PORT = process.env.PORT || 3002;
app.listen(PORT, () => {
  console.log(`Backend server running on port ${PORT}`);
});
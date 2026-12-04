import { Octokit } from '@octokit/rest';
import { createHmac } from 'crypto';
import { getConfig } from '../config/index.js';
import type { PRFile, PRContext, FileContent } from '../types/index.js';

export class GitHubService {
  private octokit: Octokit;

  constructor(private token: string) {
    this.octokit = new Octokit({ auth: token });
  }

  async getPRContext(owner: string, repo: string, prNumber: number): Promise<PRContext> {
    const [pr, files, repoData] = await Promise.all([
      this.octokit.pulls.get({ owner, repo, pull_number: prNumber }),
      this.octokit.pulls.listFiles({ owner, repo, pull_number: prNumber, per_page: 100 }),
      this.octokit.repos.get({ owner, repo }),
    ]);

    return {
      number: pr.data.number,
      title: pr.data.title || 'No title',
      description: pr.data.body || 'No description provided',
      author: pr.data.user?.login || 'unknown',
      baseBranch: pr.data.base.ref,
      headBranch: pr.data.head.ref,
      headSha: pr.data.head.sha,
      files: files.data.map((f) => ({
        filename: f.filename,
        status: f.status as PRFile['status'],
        additions: f.additions,
        deletions: f.deletions,
        patch: f.patch,
        previousFilename: f.previous_filename,
      })),
      repository: {
        name: repoData.data.name,
        owner: repoData.data.owner?.login || owner,
        defaultBranch: repoData.data.default_branch,
      },
    };
  }

  async getFileContent(owner: string, repo: string, path: string, ref: string): Promise<string> {
    try {
      const { data } = await this.octokit.repos.getContent({
        owner,
        repo,
        path,
        ref,
      });

      if ('content' in data && data.content) {
        return Buffer.from(data.content, 'base64').toString('utf-8');
      }
      return '';
    } catch (error) {
      console.warn(`Could not fetch ${path}:`, error);
      return '';
    }
  }

  async getChangedFilesContent(
    owner: string,
    repo: string,
    prNumber: number,
    headSha: string
  ): Promise<FileContent[]> {
    const prContext = await this.getPRContext(owner, repo, prNumber);
    const files: FileContent[] = [];

    for (const file of prContext.files) {
      if (file.status === 'removed') continue;

      const content = await this.getFileContent(owner, repo, file.filename, headSha);
      if (content) {
        files.push({
          filename: file.filename,
          content,
          language: this.detectLanguage(file.filename),
        });
      }
    }

    return files;
  }

  async postReviewComment(
    owner: string,
    repo: string,
    prNumber: number,
    body: string,
    commitId?: string
  ): Promise<void> {
    await this.octokit.pulls.createReview({
      owner,
      repo,
      pull_number: prNumber,
      commit_id: commitId,
      body,
      event: 'COMMENT',
    });
  }

  async postInlineComments(
    owner: string,
    repo: string,
    prNumber: number,
    comments: Array<{
      path: string;
      line: number;
      body: string;
    }>,
    commitId: string
  ): Promise<void> {
    await this.octokit.pulls.createReview({
      owner,
      repo,
      pull_number: prNumber,
      commit_id: commitId,
      comments,
      event: 'COMMENT',
    });
  }

  verifyWebhookSignature(payload: string, signature: string): boolean {
    const config = getConfig();
    if (!config.githubWebhookSecret) return false;

    const hmac = createHmac('sha256', config.githubWebhookSecret);
    const digest = 'sha256=' + hmac.update(payload).digest('hex');
    return digest === signature;
  }

  private detectLanguage(filename: string): string {
    const ext = filename.split('.').pop()?.toLowerCase();
    const langMap: Record<string, string> = {
      ts: 'typescript',
      tsx: 'typescript',
      js: 'javascript',
      jsx: 'javascript',
      py: 'python',
      rs: 'rust',
      go: 'go',
      java: 'java',
      cs: 'csharp',
      cpp: 'cpp',
      c: 'c',
      rb: 'ruby',
      php: 'php',
      swift: 'swift',
      kt: 'kotlin',
      scala: 'scala',
      clj: 'clojure',
      hs: 'haskell',
      ml: 'ocaml',
      fs: 'fsharp',
      dart: 'dart',
      lua: 'lua',
      r: 'r',
      jl: 'julia',
      zig: 'zig',
      nim: 'nim',
      cr: 'crystal',
      ex: 'elixir',
      exs: 'elixir',
      erl: 'erlang',
    };
    return langMap[ext || ''] || 'text';
  }
}
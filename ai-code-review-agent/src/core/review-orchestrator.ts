import { Config, ConfigManager } from './config.js';
import { ContextAgent } from '../agents/context-agent.js';
import { BugHunterAgent } from '../agents/bug-hunter-agent.js';
import { StyleAgent } from '../agents/style-agent.js';
import { PerformanceAgent } from '../agents/performance-agent.js';
import { SynthesizerAgent } from '../agents/synthesizer-agent.js';
import {
  PRContext,
  PRFile,
  ReviewResult,
  AgentResult,
  AgentContext,
  RepositoryContext,
} from './types.js';
import { Octokit } from '@octokit/rest';
import * as path from 'path';

export class ReviewOrchestrator {
  private config: Config;
  private octokit: Octokit;
  private contextAgent: ContextAgent;
  private bugHunterAgent: BugHunterAgent;
  private styleAgent: StyleAgent;
  private performanceAgent: PerformanceAgent;
  private synthesizerAgent: SynthesizerAgent;

  constructor(configManager: ConfigManager) {
    this.config = configManager.getConfig();
    this.octokit = new Octokit({ auth: this.config.github.token });

    this.contextAgent = new ContextAgent(this.config);
    this.bugHunterAgent = new BugHunterAgent(this.config);
    this.styleAgent = new StyleAgent(this.config);
    this.performanceAgent = new PerformanceAgent(this.config);
    this.synthesizerAgent = new SynthesizerAgent(this.config);
  }

  async reviewPR(prNumber: number): Promise<ReviewResult> {
    console.log(`🔍 Starting review for PR #${prNumber}...`);

    // 1. Fetch PR context
    const prContext = await this.fetchPRContext(prNumber);
    console.log(`📋 Fetched PR context: ${prContext.files.length} files changed`);

    // 2. Fetch repository context (structure, conventions)
    const repositoryContext = await this.fetchRepositoryContext(prContext);
    console.log(`🏗️  Repository context loaded`);

    // 3. Filter files to review
    const filesToReview = this.filterFiles(prContext.files);
    console.log(`📝 Reviewing ${filesToReview.length} files`);

    // 4. Run Context Agent first (once per PR)
    let contextAnalysis: any = {};
    if (this.config.agents.context.enabled) {
      console.log(`🧠 Running Context Agent...`);
      const contextResult = await this.runContextAgent(prContext, repositoryContext);
      contextAnalysis = contextResult.metadata;
      console.log(`✅ Context Agent complete`);
    }

    // 5. Run other agents on each file (in parallel batches)
    const allAgentResults: AgentResult[] = [];

    for (const file of filesToReview) {
      console.log(`📄 Analyzing ${file.filename}...`);

      const fileContent = await this.fetchFileContent(prContext, file);
      const language = this.detectLanguage(file.filename);

      const agentContext: AgentContext = {
        config: this.config,
        prContext,
        fileContent,
        filePath: file.filename,
        language,
        repositoryContext,
        metadata: {
          contextAnalysis,
        },
      };

      // Run agents in parallel
      const fileResults = await this.runFileAgents(agentContext);
      allAgentResults.push(...fileResults);
    }

    // 6. Synthesize results
    console.log(`🔮 Synthesizing results...`);
    const synthesis = await this.synthesizerAgent.synthesize(allAgentResults, prContext);
    console.log(`✅ Synthesis complete`);

    // 7. Build final result
    const result: ReviewResult = {
      prNumber,
      timestamp: new Date().toISOString(),
      summary: synthesis.summary,
      findings: synthesis.findings,
      stats: {
        ...synthesis.stats,
        tokensUsed: allAgentResults.reduce((sum, r) => sum + r.tokensUsed, 0),
        durationMs: allAgentResults.reduce((sum, r) => sum + r.durationMs, 0),
      },
      agentResults: allAgentResults,
    };

    return result;
  }

  private async fetchPRContext(prNumber: number): Promise<PRContext> {
    const { data: pr } = await this.octokit.pulls.get({
      owner: this.config.github.owner,
      repo: this.config.github.repo,
      pull_number: prNumber,
    });

    const { data: files } = await this.octokit.pulls.listFiles({
      owner: this.config.github.owner,
      repo: this.config.github.repo,
      pull_number: prNumber,
    });

    const { data: repo } = await this.octokit.repos.get({
      owner: this.config.github.owner,
      repo: this.config.github.repo,
    });

    return {
      number: pr.number,
      title: pr.title,
      description: pr.body || '',
      author: pr.user?.login || 'unknown',
      baseBranch: pr.base.ref,
      headBranch: pr.head.ref,
      files: files.map(f => ({
        filename: f.filename,
        status: f.status as PRFile['status'],
        additions: f.additions,
        deletions: f.deletions,
        patch: f.patch,
        previousFilename: f.previous_filename,
      })),
      repository: {
        name: repo.name,
        owner: repo.owner?.login || '',
        defaultBranch: repo.default_branch,
        languages: {}, // Would need separate API call
      },
    };
  }

  private async fetchRepositoryContext(prContext: PRContext): Promise<RepositoryContext | undefined> {
    try {
      // Fetch repository tree
      const { data: tree } = await this.octokit.git.getTree({
        owner: this.config.github.owner,
        repo: this.config.github.repo,
        tree_sha: prContext.baseBranch,
        recursive: 'true',
      });

      const structure = this.buildFileTree(tree.tree);

      // Fetch a few recent commits for pattern analysis
      const { data: commits } = await this.octokit.repos.listCommits({
        owner: this.config.github.owner,
        repo: this.config.github.repo,
        per_page: 10,
      });

      return {
        structure,
        conventions: await this.inferConventions(prContext),
        recentCommits: commits.map(c => ({
          hash: c.sha,
          message: c.commit.message.split('\n')[0],
          author: c.commit.author?.name || 'unknown',
          date: c.commit.author?.date || '',
          filesChanged: 0, // Would need separate call
        })),
      };
    } catch (error) {
      console.warn(`⚠️  Could not fetch repository context: ${error}`);
      return undefined;
    }
  }

  private buildFileTree(treeItems: any[]): any[] {
    const root: any[] = [];
    const pathMap = new Map<string, any>();

    // Create all nodes
    for (const item of treeItems) {
      if (item.type === 'tree') continue; // Skip directories in flat list

      const parts = item.path.split('/');
      let currentPath = '';

      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        currentPath = currentPath ? `${currentPath}/${part}` : part;
        const isFile = i === parts.length - 1;

        if (!pathMap.has(currentPath)) {
          const node = {
            name: part,
            path: currentPath,
            type: isFile ? 'file' : 'directory',
            children: [] as any[],
            language: isFile ? this.detectLanguage(part) : undefined,
          };
          pathMap.set(currentPath, node);

          // Add to parent
          const parentPath = currentPath.substring(0, currentPath.lastIndexOf('/'));
          if (parentPath) {
            const parent = pathMap.get(parentPath);
            if (parent) parent.children.push(node);
          } else {
            root.push(node);
          }
        }
      }
    }

    return root.slice(0, 100); // Limit for token budget
  }

  private async inferConventions(prContext: PRContext): Promise<any> {
    // Fetch a few key files to infer conventions
    const keyFiles = ['package.json', 'tsconfig.json', '.eslintrc.js', '.prettierrc'];
    const conventions: any = {
      naming: {},
      formatting: {},
      patterns: {},
    };

    for (const keyFile of keyFiles) {
      try {
        const { data } = await this.octokit.repos.getContent({
          owner: this.config.github.owner,
          repo: this.config.github.repo,
          path: keyFile,
          ref: prContext.baseBranch,
        });

        if ('content' in data) {
          const content = Buffer.from(data.content, 'base64').toString('utf-8');
          // Parse and extract conventions
          if (keyFile === 'package.json') {
            const pkg = JSON.parse(content);
            conventions.framework = this.detectFramework(pkg);
          }
        }
      } catch {
        // File doesn't exist, continue
      }
    }

    return conventions;
  }

  private detectFramework(pkg: any): string {
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    if (deps.react) return 'React';
    if (deps.vue) return 'Vue';
    if (deps.astro) return 'Astro';
    if (deps.next) return 'Next.js';
    if (deps.express) return 'Express';
    if (deps.fastify) return 'Fastify';
    return 'Unknown';
  }

  private filterFiles(files: PRFile[]): PRFile[] {
    return files
      .filter(f => f.status !== 'removed')
      .filter(f => this.shouldReviewFile(f.filename))
      .slice(0, this.config.review.maxFilesPerRun);
  }

  private shouldReviewFile(filename: string): boolean {
    const skipPatterns = [
      /\.(md|txt|json|yaml|yml|lock)$/,
      /^(dist|build|node_modules|\.git)/,
      /\.(min|bundle)\.js$/,
      /__snapshots__/,
      /\.d\.ts$/,
    ];

    return !skipPatterns.some(p => p.test(filename));
  }

  private async fetchFileContent(prContext: PRContext, file: PRFile): Promise<string> {
    try {
      const { data } = await this.octokit.repos.getContent({
        owner: this.config.github.owner,
        repo: this.config.github.repo,
        path: file.filename,
        ref: prContext.headBranch,
      });

      if ('content' in data) {
        return Buffer.from(data.content, 'base64').toString('utf-8');
      }
    } catch (error) {
      console.warn(`⚠️  Could not fetch ${file.filename}: ${error}`);
    }
    return '';
  }

  private detectLanguage(filename: string): string {
    const ext = path.extname(filename).toLowerCase();
    const langMap: Record<string, string> = {
      '.ts': 'typescript',
      '.tsx': 'typescript',
      '.js': 'javascript',
      '.jsx': 'javascript',
      '.py': 'python',
      '.rs': 'rust',
      '.go': 'go',
      '.java': 'java',
      '.cs': 'csharp',
      '.cpp': 'cpp',
      '.c': 'c',
      '.rb': 'ruby',
      '.php': 'php',
      '.swift': 'swift',
      '.kt': 'kotlin',
      '.scala': 'scala',
      '.clj': 'clojure',
      '.hs': 'haskell',
      '.ml': 'ocaml',
      '.fs': 'fsharp',
      '.dart': 'dart',
      '.lua': 'lua',
      '.r': 'r',
      '.jl': 'julia',
      '.zig': 'zig',
      '.nim': 'nim',
      '.cr': 'crystal',
      '.ex': 'elixir',
      '.exs': 'elixir',
      '.erl': 'erlang',
      '.hrl': 'erlang',
    };
    return langMap[ext] || 'text';
  }

  private async runContextAgent(prContext: PRContext, repositoryContext: RepositoryContext | undefined): Promise<AgentResult> {
    // Use first file as sample for context analysis
    const sampleFile = prContext.files.find(f => this.shouldReviewFile(f.filename));
    if (!sampleFile) {
      return { agentName: 'context', findings: [], metadata: {}, tokensUsed: 0, durationMs: 0 };
    }

    const fileContent = await this.fetchFileContent(prContext, sampleFile);
    const language = this.detectLanguage(sampleFile.filename);

    return this.contextAgent.analyze({
      config: this.config,
      prContext,
      fileContent,
      filePath: sampleFile.filename,
      language,
      repositoryContext,
    });
  }

  private async runFileAgents(context: AgentContext): Promise<AgentResult[]> {
    const agents = [];

    if (this.config.agents.bugHunter.enabled) {
      agents.push(this.bugHunterAgent.analyze(context));
    }
    if (this.config.agents.style.enabled) {
      agents.push(this.styleAgent.analyze(context));
    }
    if (this.config.agents.performance.enabled) {
      agents.push(this.performanceAgent.analyze(context));
    }

    const results = await Promise.all(agents);

    // Add context metadata to each result for synthesizer
    return results.map(r => ({
      ...r,
      metadata: {
        ...r.metadata,
        contextAnalysis: context.metadata?.contextAnalysis,
      },
    }));
  }
}
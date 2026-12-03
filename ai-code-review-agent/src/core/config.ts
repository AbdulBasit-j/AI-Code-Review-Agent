import { Config, ConfigSchema } from './types.js';
export type { Config } from './types.js';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as yaml from 'yaml';

export class ConfigManager {
  private config: Config | null = null;
  private configPath: string;

  constructor(configPath?: string) {
    this.configPath = configPath || path.resolve(process.cwd(), '.ai-review.yml');
  }

  async load(): Promise<Config> {
    if (this.config) {
      return this.config;
    }

    try {
      const content = await fs.readFile(this.configPath, 'utf-8');
      const parsed = yaml.parse(content);
      this.config = ConfigSchema.parse(parsed);
      return this.config;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new Error(`Config file not found at ${this.configPath}. Run 'ai-review init' to create one.`);
      }
      throw new Error(`Failed to parse config: ${error}`);
    }
  }

  async loadFromEnv(): Promise<Config> {
    const config: Config = {
      github: {
        token: process.env.GITHUB_TOKEN || '',
        owner: process.env.GITHUB_OWNER || '',
        repo: process.env.GITHUB_REPO || '',
      },
      anthropic: {
        apiKey: process.env.ANTHROPIC_API_KEY || '',
        model: (process.env.ANTHROPIC_MODEL as Config['anthropic']['model']) || 'claude-sonnet-4',
        maxTokens: parseInt(process.env.ANTHROPIC_MAX_TOKENS || '4096', 10),
      },
      review: {
        maxFilesPerRun: parseInt(process.env.REVIEW_MAX_FILES || '20', 10),
        maxTokensPerFile: parseInt(process.env.REVIEW_MAX_TOKENS || '8000', 10),
        enableLearning: process.env.REVIEW_ENABLE_LEARNING === 'true',
        customRulesPath: process.env.REVIEW_CUSTOM_RULES,
      },
      agents: {
        context: { enabled: process.env.AGENT_CONTEXT !== 'false' },
        bugHunter: {
          enabled: process.env.AGENT_BUG_HUNTER !== 'false',
          severity: (process.env.AGENT_BUG_HUNTER_SEVERITY as Config['agents']['bugHunter']['severity']) || 'medium',
        },
        style: { enabled: process.env.AGENT_STYLE !== 'false' },
        performance: { enabled: process.env.AGENT_PERFORMANCE !== 'false' },
        synthesizer: { enabled: process.env.AGENT_SYNTHESIZER !== 'false' },
      },
    };

    this.config = ConfigSchema.parse(config);
    return this.config;
  }

  getConfig(): Config {
    if (!this.config) {
      throw new Error('Config not loaded. Call load() or loadFromEnv() first.');
    }
    return this.config;
  }

  async createDefaultConfig(outputPath?: string): Promise<void> {
    const defaultConfig = {
      github: {
        token: '${GITHUB_TOKEN}',
        owner: '${GITHUB_OWNER}',
        repo: '${GITHUB_REPO}',
      },
      anthropic: {
        apiKey: '${ANTHROPIC_API_KEY}',
        model: 'claude-sonnet-4',
        maxTokens: 4096,
      },
      review: {
        maxFilesPerRun: 20,
        maxTokensPerFile: 8000,
        enableLearning: false,
        customRulesPath: '.ai-review-rules.yml',
      },
      agents: {
        context: { enabled: true },
        bugHunter: { enabled: true, severity: 'medium' },
        style: { enabled: true },
        performance: { enabled: true },
        synthesizer: { enabled: true },
      },
    };

    const targetPath = outputPath || this.configPath;
    await fs.writeFile(targetPath, yaml.stringify(defaultConfig), 'utf-8');
  }
}
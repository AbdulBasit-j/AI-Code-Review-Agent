import { z } from 'zod';

export const LLMProviderSchema = z.enum(['anthropic', 'openai', 'gemini']);
export type LLMProvider = z.infer<typeof LLMProviderSchema>;

export const LLMConfigSchema = z.object({
  provider: LLMProviderSchema.default('anthropic'),
  anthropicApiKey: z.string().optional(),
  openaiApiKey: z.string().optional(),
  geminiApiKey: z.string().optional(),
  defaultModel: z.string().default('claude-3-5-sonnet-20241022'),
  maxTokens: z.coerce.number().default(4096),
  reviewTimeoutMs: z.coerce.number().default(300000),
});

export const configSchema = z.object({
  port: z.coerce.number().default(3002),
  nodeEnv: z.enum(['development', 'production', 'test']).default('development'),
  logLevel: z.enum(['debug', 'info', 'warn', 'error']).default('info'),

  // Database
  databaseUrl: z.string().url().optional(),
  redisUrl: z.string().url().optional(),

  // GitHub
  githubWebhookSecret: z.string().optional(),

  // Rate limiting
  rateLimitWindowMs: z.coerce.number().default(15 * 60 * 1000),
  rateLimitMaxRequests: z.coerce.number().default(100),

  // LLM Configuration (optional, will use defaults if not provided)
  llm: LLMConfigSchema.optional(),

  // CORS
  corsOrigin: z.string().default('http://localhost:5173'),
});

export type Config = z.infer<typeof configSchema>;
export type LLMConfig = z.infer<typeof LLMConfigSchema>;

let config: Config | null = null;

export function loadConfig(): Config {
  if (config) return config;

  const parsed = configSchema.safeParse(process.env);
  if (!parsed.success) {
    console.warn('Config validation warnings:', parsed.error.flatten().fieldErrors);
  }

  const baseConfig = parsed.data ?? configSchema.parse({});
  // Ensure llm config has defaults
  config = {
    ...baseConfig,
    llm: baseConfig.llm ?? {
      provider: 'anthropic',
      defaultModel: 'claude-3-5-sonnet-20241022',
      maxTokens: 4096,
      reviewTimeoutMs: 300000,
    },
  };
  return config;
}

export function getConfig(): Config {
  if (!config) return loadConfig();
  return config;
}
export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'AI Code Review Agent API',
    version: '2.0.0',
    description: 'Multi-agent AI-powered code review system for GitHub pull requests',
    contact: {
      name: 'API Support',
      email: 'support@example.com',
    },
    license: {
      name: 'MIT',
    },
  },
  servers: [
    {
      url: 'http://localhost:3002',
      description: 'Development server',
    },
    {
      url: 'https://api.example.com',
      description: 'Production server',
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      ReviewRequest: {
        type: 'object',
        required: ['prNumber', 'githubToken', 'anthropicKey', 'githubOwner', 'githubRepo'],
        properties: {
          prNumber: { type: 'integer', minimum: 1, example: 42 },
          githubToken: { type: 'string', format: 'password', example: 'ghp_xxx' },
          anthropicKey: { type: 'string', format: 'password', example: 'sk-ant-xxx' },
          githubOwner: { type: 'string', example: 'octocat' },
          githubRepo: { type: 'string', example: 'Hello-World' },
          model: { type: 'string', example: 'claude-3-5-sonnet-20241022' },
          maxTokens: { type: 'integer', minimum: 100, maximum: 8192, example: 4096 },
        },
      },
      Finding: {
        type: 'object',
        properties: {
          id: { type: 'string', example: 'finding-123' },
          file: { type: 'string', example: 'src/utils/helpers.ts' },
          line: { type: 'integer', minimum: 0, example: 42 },
          severity: { type: 'string', enum: ['critical', 'high', 'medium', 'low', 'info'] },
          category: { type: 'string', enum: ['bug', 'security', 'performance', 'style', 'architecture', 'documentation', 'testing', 'maintainability'] },
          title: { type: 'string', example: 'Potential SQL Injection' },
          description: { type: 'string', example: 'User input directly concatenated into query string...' },
          suggestion: { type: 'string', example: 'Use parameterized queries instead' },
          codeSnippet: { type: 'string', example: 'const query = "SELECT * FROM users WHERE id = " + userId' },
          confidence: { type: 'number', minimum: 0, maximum: 1, example: 0.95 },
          ruleId: { type: 'string', example: 'sql-injection' },
        },
      },
      ReviewResponse: {
        type: 'object',
        properties: {
          prNumber: { type: 'integer', example: 42 },
          timestamp: { type: 'string', format: 'date-time' },
          summary: { type: 'string', example: 'Review of PR #42 — found 5 issues across 3 files.' },
          findings: { type: 'array', items: { $ref: '#/components/schemas/Finding' } },
          stats: {
            type: 'object',
            properties: {
              totalFindings: { type: 'integer', example: 5 },
              bySeverity: { type: 'object', example: { critical: 0, high: 1, medium: 2, low: 2, info: 0 } },
              byCategory: { type: 'object', example: { bug: 2, security: 1, performance: 1, style: 1 } },
              filesReviewed: { type: 'integer', example: 3 },
              tokensUsed: { type: 'integer', example: 12543 },
              durationMs: { type: 'integer', example: 45230 },
            },
          },
          agentResults: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                agentName: { type: 'string', example: 'bugHunter' },
                findings: { type: 'array', items: { $ref: '#/components/schemas/Finding' } },
                metadata: { type: 'object' },
                tokensUsed: { type: 'integer' },
                durationMs: { type: 'integer' },
              },
            },
          },
        },
      },
      HealthResponse: {
        type: 'object',
        properties: {
          status: { type: 'string', enum: ['ok', 'degraded', 'down'] },
          version: { type: 'string' },
          uptime: { type: 'integer' },
          dependencies: {
            type: 'object',
            properties: {
              database: { type: 'string', enum: ['connected', 'disconnected', 'unconfigured'] },
              redis: { type: 'string', enum: ['connected', 'disconnected', 'unconfigured'] },
              github: { type: 'string', enum: ['configured', 'unconfigured'] },
              anthropic: { type: 'string', enum: ['configured', 'unconfigured'] },
            },
          },
        },
      },
      Error: {
        type: 'object',
        properties: {
          error: { type: 'string' },
          code: { type: 'string' },
          details: { type: 'array' },
        },
      },
    },
  },
  paths: {
    '/api/health': {
      get: {
        summary: 'Health check',
        tags: ['Health'],
        responses: {
          '200': { description: 'Service is healthy', content: { 'application/json': { schema: { $ref: '#/components/schemas/HealthResponse' } } } },
          '503': { description: 'Service is degraded', content: { 'application/json': { schema: { $ref: '#/components/schemas/HealthResponse' } } } },
        },
      },
    },
    '/api/health/ready': {
      get: {
        summary: 'Readiness check',
        tags: ['Health'],
        responses: {
          '200': { description: 'Service is ready', content: { 'application/json': { schema: { type: 'object', properties: { ready: { type: 'boolean' } } } } } },
          '503': { description: 'Service not ready', content: { 'application/json': { schema: { type: 'object', properties: { ready: { type: 'boolean' } } } } } },
        },
      },
    },
    '/api/review': {
      post: {
        summary: 'Review a pull request',
        tags: ['Review'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ReviewRequest' },
            },
          },
        },
        responses: {
          '200': { description: 'Review completed', content: { 'application/json': { schema: { $ref: '#/components/schemas/ReviewResponse' } } } },
          '400': { description: 'Invalid request', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
          '500': { description: 'Review failed', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        },
      },
      get: {
        summary: 'List recent reviews',
        tags: ['Review'],
        parameters: [
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
        ],
        responses: {
          '200': { description: 'List of reviews', content: { 'application/json': { schema: { type: 'object', properties: { reviews: { type: 'array', items: { type: 'object' } } } } } } },
        },
      },
    },
    '/api/review/{id}': {
      get: {
        summary: 'Get a specific review by ID',
        tags: ['Review'],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': { description: 'Review found', content: { 'application/json': { schema: { $ref: '#/components/schemas/ReviewResponse' } } } },
          '404': { description: 'Review not found', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        },
      },
    },
    '/api/webhook/github': {
      post: {
        summary: 'GitHub webhook endpoint',
        tags: ['Webhook'],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { type: 'object' } },
          },
        },
        responses: {
          '200': { description: 'Webhook received' },
          '401': { description: 'Invalid signature' },
        },
      },
    },
  },
};
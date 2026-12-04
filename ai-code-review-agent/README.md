# AI Code Review Agent

A production-ready, multi-agent AI-powered code review system for GitHub pull requests. Built with TypeScript, React, Node.js, and Anthropic's Claude.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Frontend (React + Vite)                   │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐  │
│  │ Credentials │  │ Review Form │  │ Results Dashboard       │  │
│  │ Form        │  │             │  │ - Search & Filter       │  │
│  │             │  │             │  │ - File Grouping         │  │
│  │             │  │             │  │ - Diff View             │  │
│  └─────────────┘  └─────────────┘  └─────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
                              │
                    HTTP/REST API (Proxy via Vite)
                              │
┌─────────────────────────────────────────────────────────────────┐
│                       Backend (Express + TypeScript)             │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐  │
│  │ Review API  │  │ Webhook API │  │ Health & Docs           │  │
│  │ POST /review│  │ POST /webhook│  │ GET /health             │  │
│  │ GET /review │  │             │  │ GET /docs (Swagger)     │  │
│  └─────────────┘  └─────────────┘  └─────────────────────────┘  │
│                              │                                   │
│  ┌─────────────────────────────────────────────────────────────┐ │
│  │                    Review Service                            │ │
│  │  ┌──────────┐ ┌──────────┐ ┌────────┐ ┌────────────────┐   │ │
│  │  │ Context  │ │ Bug      │ │ Style  │ │ Performance    │   │ │
│  │  │ Agent    │ │ Hunter   │ │ Agent  │ │ Agent          │   │ │
│  │  └──────────┘ └──────────┘ └────────┘ └────────────────┘   │ │
│  │                              │                               │ │
│  │  ┌──────────────────────────────────────────────────────┐   │ │
│  │  │                   Synthesizer Agent                   │   │ │
│  │  └──────────────────────────────────────────────────────┘   │ │
│  └─────────────────────────────────────────────────────────────┘ │
│                              │                                   │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐    │
│  │ GitHub   │  │ Anthropic│  │ PostgreSQL│ │ Redis Cache  │    │
│  │ Service  │  │ Service  │  │ (Persist) │  │ (Cache)      │    │
│  └──────────┘  └──────────┘  └──────────┘  └──────────────┘    │
└─────────────────────────────────────────────────────────────────┘
```

## Features

### Multi-Agent Review System
- **Context Agent** - Understands repository structure, conventions, and PR intent
- **Bug Hunter Agent** - Finds correctness bugs, security vulnerabilities, runtime errors
- **Style Agent** - Enforces code style, naming conventions, architectural patterns
- **Performance Agent** - Identifies performance issues, complexity, memory leaks
- **Synthesizer Agent** - Deduplicates, prioritizes, and generates executive summary

### Production-Ready Backend
- **Express.js** with TypeScript, strict mode
- **Input validation** with Zod schemas
- **Rate limiting** and security headers (Helmet)
- **PostgreSQL** persistence for review history
- **Redis** caching for repeated reviews
- **GitHub webhook** support for auto-review
- **OpenAPI/Swagger** documentation
- **Docker** multi-stage builds
- **Comprehensive tests** with Vitest

### Modern Frontend
- **React 18** with TypeScript and Vite
- **Tailwind CSS** with dark mode
- **React Query** for server state management
- **React Hook Form** with Zod validation
- **Zustand** for auth state persistence
- **Component library** (Button, Input, Card, Badge)
- **Accessible** (ARIA, keyboard navigation)
- **Responsive** design

### DevOps
- **GitHub Actions** CI/CD pipeline
- **Docker Compose** for local development
- **Multi-stage Dockerfiles** for production
- **ESLint + Prettier** for code quality
- **TypeScript strict mode** throughout

## Quick Start

### Prerequisites
- Node.js 20+
- PostgreSQL 16+ (optional, for persistence)
- Redis 7+ (optional, for caching)
- GitHub Personal Access Token with `repo` scope
- Anthropic API Key

### Local Development

```bash
# Clone and install
git clone <repo>
cd ai-code-review-agent

# Backend
cd backend
cp .env.example .env
# Edit .env with your credentials
npm install
npm run dev

# Frontend (in new terminal)
cd frontend
npm install
npm run dev
```

Visit `http://localhost:5173` for the frontend, API at `http://localhost:3002`.

### Docker (Recommended)

```bash
# Copy and configure environment
cp backend/.env.example backend/.env
# Edit backend/.env with your values

# Start all services
docker compose up -d --build

# Frontend: http://localhost
# Backend API: http://localhost:3002
# API Docs: http://localhost:3002/api/docs
```

## Configuration

### Backend Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PORT` | No | 3002 | Server port |
| `NODE_ENV` | No | development | Environment |
| `DATABASE_URL` | No | - | PostgreSQL connection string |
| `REDIS_URL` | No | - | Redis connection string |
| `GITHUB_WEBHOOK_SECRET` | No | - | GitHub webhook secret |
| `RATE_LIMIT_WINDOW_MS` | No | 900000 | Rate limit window |
| `RATE_LIMIT_MAX_REQUESTS` | No | 100 | Max requests per window |
| `CORS_ORIGIN` | No | http://localhost:5173 | CORS origin |
| `DEFAULT_MODEL` | No | claude-3-5-sonnet-20241022 | Claude model |
| `MAX_TOKENS` | No | 4096 | Max tokens per request |

### Frontend Proxy

The frontend proxies `/api/*` requests to the backend. Configure in `vite.config.ts`:

```typescript
server: {
  proxy: {
    '/api': {
      target: 'http://localhost:3002',
      changeOrigin: true,
    },
  },
}
```

## API Reference

### Review a Pull Request

```bash
POST /api/review
Content-Type: application/json

{
  "prNumber": 42,
  "githubToken": "ghp_xxx",
  "anthropicKey": "sk-ant-xxx",
  "githubOwner": "octocat",
  "githubRepo": "Hello-World",
  "model": "claude-3-5-sonnet-20241022",
  "maxTokens": 4096
}
```

Response:
```json
{
  "prNumber": 42,
  "timestamp": "2024-01-15T10:30:00.000Z",
  "summary": "Review of PR #42 — found 5 issues across 3 files.",
  "findings": [
    {
      "id": "finding-1",
      "file": "src/utils.ts",
      "line": 42,
      "severity": "high",
      "category": "security",
      "title": "Potential SQL Injection",
      "description": "User input directly concatenated into query string...",
      "suggestion": "Use parameterized queries",
      "codeSnippet": "const query = \"SELECT * FROM users WHERE id = \" + userId",
      "confidence": 0.95,
      "ruleId": "sql-injection"
    }
  ],
  "stats": {
    "totalFindings": 5,
    "bySeverity": { "critical": 0, "high": 1, "medium": 2, "low": 2, "info": 0 },
    "byCategory": { "bug": 2, "security": 1, "performance": 1, "style": 1 },
    "filesReviewed": 3,
    "tokensUsed": 12543,
    "durationMs": 45230
  }
}
```

### Health Check

```bash
GET /api/health
GET /api/health/ready
```

### API Documentation

Swagger UI available at `/api/docs`

## GitHub Webhook Setup

1. Configure `GITHUB_WEBHOOK_SECRET` in backend
2. Add webhook in GitHub repo settings:
   - Payload URL: `https://your-domain/api/webhook/github`
   - Content type: `application/json`
   - Secret: Same as `GITHUB_WEBHOOK_SECRET`
   - Events: Pull requests (opened, synchronize, reopened)

## Project Structure

```
ai-code-review-agent/
├── backend/
│   ├── src/
│   │   ├── config/         # Configuration (Zod validated)
│   │   ├── db/             # PostgreSQL pool & queries
│   │   ├── docs/           # OpenAPI spec
│   │   ├── middleware/     # Validation, error handling
│   │   ├── routes/         # API routes
│   │   ├── services/       # GitHub, Anthropic, Redis, Review
│   │   ├── types/          # TypeScript types
│   │   ├── tests/          # Unit tests
│   │   └── index.ts        # App entry point
│   ├── package.json
│   ├── tsconfig.json
│   ├── Dockerfile
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/     # React components
│   │   │   ├── ui/         # Reusable UI components
│   │   ├── services/       # API client
│   │   ├── store/          # Zustand stores
│   │   ├── types/          # TypeScript types
│   │   ├── tests/          # Component tests
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   ├── Dockerfile
│   └── nginx.conf
├── docker-compose.yml
├── .github/workflows/ci.yml
└── README.md
```

## Development

### Running Tests

```bash
# Backend
cd backend && npm run test

# Frontend
cd frontend && npm run test
```

### Linting

```bash
# Backend
cd backend && npm run lint

# Frontend
cd frontend && npm run lint
```

### Type Checking

```bash
# Backend
cd backend && npx tsc --noEmit

# Frontend
cd frontend && npx tsc --noEmit
```

## Deployment

### Production Checklist

- [ ] Set `NODE_ENV=production`
- [ ] Configure `DATABASE_URL` (managed PostgreSQL recommended)
- [ ] Configure `REDIS_URL` (managed Redis recommended)
- [ ] Set `GITHUB_WEBHOOK_SECRET`
- [ ] Use strong `CORS_ORIGIN` (your domain)
- [ ] Enable HTTPS (reverse proxy: nginx, Cloudflare, ALB)
- [ ] Set up monitoring (logs, metrics, alerts)
- [ ] Configure backup for PostgreSQL

### Deploy to Fly.io

```bash
fly launch --dockerfile backend/Dockerfile --name ai-review-backend
fly launch --dockerfile frontend/Dockerfile --name ai-review-frontend
```

### Deploy to Railway

```bash
railway login
railway init
railway up
```

## License

MIT License - see LICENSE file for details.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run tests and linting
5. Submit a pull request

---

Built with ❤️ using TypeScript, React, Node.js, and Anthropic's Claude.
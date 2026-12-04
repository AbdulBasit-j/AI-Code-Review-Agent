import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import swaggerUi from 'swagger-ui-express';

import { getConfig } from './config/index.js';
import { initializeDatabase, closePool } from './db/index.js';
import { connectRedis, closeRedis } from './services/redis.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import reviewRouter from './routes/review.js';
import webhookRouter from './routes/webhook.js';
import healthRouter from './routes/health.js';
import { openApiSpec } from './docs/openapi.js';

const app = express();
const config = getConfig();

// Trust proxy for rate limiting behind reverse proxy
app.set('trust proxy', 1);

// Security middleware
app.use(helmet({
  contentSecurityPolicy: config.nodeEnv === 'production',
  crossOriginEmbedderPolicy: false,
}));

// CORS
app.use(cors({
  origin: config.corsOrigin,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: config.rateLimitWindowMs,
  max: config.rateLimitMaxRequests,
  message: { error: 'Too many requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

// Logging
app.use(morgan(config.nodeEnv === 'production' ? 'combined' : 'dev'));

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Health checks (before rate limiting for k8s probes)
app.use('/api/health', healthRouter);

// API routes
app.use('/api/review', reviewRouter);
app.use('/api/webhook', webhookRouter);

// API documentation
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec, {
  customCss: '.swagger-ui .topbar { display: none }',
  customSiteTitle: 'AI Code Review Agent API',
}));

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    name: 'AI Code Review Agent API',
    version: '2.0.0',
    docs: '/api/docs',
    health: '/api/health',
  });
});

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

// Graceful shutdown
let server: ReturnType<typeof app.listen>;

async function start(): Promise<void> {
  try {
    // Initialize database
    if (config.databaseUrl) {
      await initializeDatabase();
      console.log('Database initialized');
    }

    // Connect Redis
    if (config.redisUrl) {
      await connectRedis();
      console.log('Redis connected');
    }

    server = app.listen(config.port, () => {
      console.log(`🚀 Server running on port ${config.port}`);
      console.log(`📚 API docs: http://localhost:${config.port}/api/docs`);
      console.log(`🏥 Health: http://localhost:${config.port}/api/health`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

async function shutdown(signal: string): Promise<void> {
  console.log(`\n${signal} received, shutting down gracefully...`);

  if (server) {
    server.close();
  }

  await closePool();
  await closeRedis();

  console.log('Shutdown complete');
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

start();

export { app };
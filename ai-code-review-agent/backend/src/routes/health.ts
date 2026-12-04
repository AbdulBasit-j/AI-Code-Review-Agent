import { Router, Response } from 'express';
import { getPool } from '../db/index.js';
import { getRedis } from '../services/redis.js';
import { getConfig } from '../config/index.js';
import { HealthResponse } from '../types/index.js';

const router = Router();
const startTime = Date.now();

router.get(
  '/',
  async (req: import('express').Request, res: Response) => {
    const config = getConfig();

    // Check database
    let dbStatus: 'connected' | 'disconnected' | 'unconfigured' = 'unconfigured';
    if (config.databaseUrl) {
      try {
        const pool = getPool();
        await pool.query('SELECT 1');
        dbStatus = 'connected';
      } catch {
        dbStatus = 'disconnected';
      }
    }

    // Check Redis
    let redisStatus: 'connected' | 'disconnected' | 'unconfigured' = 'unconfigured';
    const redis = getRedis();
    if (redis) {
      try {
        await redis.ping();
        redisStatus = 'connected';
      } catch {
        redisStatus = 'disconnected';
      }
    }

    const response: HealthResponse = {
      status: dbStatus === 'connected' || dbStatus === 'unconfigured' ? 'ok' : 'degraded',
      version: '2.0.0',
      uptime: Math.floor((Date.now() - startTime) / 1000),
      dependencies: {
        database: dbStatus,
        redis: redisStatus,
        github: config.githubWebhookSecret ? 'configured' : 'unconfigured',
        anthropic: 'configured',
      },
    };

    const statusCode = response.status === 'ok' ? 200 : 503;
    res.status(statusCode).json(response);
  }
);

router.get(
  '/ready',
  async (req: import('express').Request, res: Response) => {
    const config = getConfig();
    let ready = true;

    if (config.databaseUrl) {
      try {
        const pool = getPool();
        await pool.query('SELECT 1');
      } catch {
        ready = false;
      }
    }

    if (config.redisUrl) {
      const redis = getRedis();
      if (redis) {
        try {
          await redis.ping();
        } catch {
          ready = false;
        }
      }
    }

    res.status(ready ? 200 : 503).json({ ready });
  }
);

export default router;
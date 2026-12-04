import Redis from 'ioredis';
import { getConfig } from '../config/index.js';

let redis: Redis | null = null;

export function getRedis(): Redis | null {
  if (redis) return redis;

  const config = getConfig();
  if (!config.redisUrl) {
    console.warn('REDIS_URL not configured - caching disabled');
    return null;
  }

  redis = new Redis(config.redisUrl, {
    maxRetriesPerRequest: 3,
    retryStrategy: (times) => Math.min(times * 50, 2000),
    enableReadyCheck: true,
    lazyConnect: true,
  });

  redis.on('error', (err) => {
    console.error('Redis error:', err);
  });

  redis.on('connect', () => {
    console.log('Redis connected');
  });

  return redis;
}

export async function connectRedis(): Promise<Redis | null> {
  const client = getRedis();
  if (!client) return null;

  if (client.status === 'wait') {
    await client.connect();
  }
  return client;
}

export async function closeRedis(): Promise<void> {
  if (redis) {
    await redis.quit();
    redis = null;
  }
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const client = getRedis();
  if (!client) return null;

  try {
    const data = await client.get(key);
    return data ? JSON.parse(data) : null;
  } catch {
    return null;
  }
}

export async function cacheSet(key: string, value: any, ttlSeconds = 3600): Promise<void> {
  const client = getRedis();
  if (!client) return;

  try {
    await client.setex(key, ttlSeconds, JSON.stringify(value));
  } catch (err) {
    console.error('Cache set error:', err);
  }
}

export async function cacheDel(key: string): Promise<void> {
  const client = getRedis();
  if (!client) return;

  try {
    await client.del(key);
  } catch (err) {
    console.error('Cache del error:', err);
  }
}
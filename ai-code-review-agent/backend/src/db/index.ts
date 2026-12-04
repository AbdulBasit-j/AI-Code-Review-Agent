import pg from 'pg';
import { getConfig } from '../config/index.js';

const { Pool } = pg;

let pool: pg.Pool | null = null;

export function getPool(): pg.Pool {
  if (pool) return pool;

  const config = getConfig();
  if (!config.databaseUrl) {
    throw new Error('DATABASE_URL not configured');
  }

  pool = new Pool({
    connectionString: config.databaseUrl,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
  });

  pool.on('error', (err) => {
    console.error('Unexpected pool error:', err);
  });

  return pool;
}

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params?: any[]): Promise<pg.QueryResult<T>> {
  const pool = getPool();
  const start = Date.now();
  const result = await pool.query<T>(text, params);
  const duration = Date.now() - start;
  if (duration > 100) {
    console.warn(`Slow query (${duration}ms):`, text.substring(0, 100));
  }
  return result;
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

export async function initializeDatabase(): Promise<void> {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS reviews (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        pr_number INTEGER NOT NULL,
        owner VARCHAR(255) NOT NULL,
        repo VARCHAR(255) NOT NULL,
        github_token_hash VARCHAR(64) NOT NULL,
        anthropic_key_hash VARCHAR(64) NOT NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'pending',
        result JSONB,
        error TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_reviews_pr ON reviews (owner, repo, pr_number);
      CREATE INDEX IF NOT EXISTS idx_reviews_status ON reviews (status);
      CREATE INDEX IF NOT EXISTS idx_reviews_created ON reviews (created_at DESC);

      CREATE TABLE IF NOT EXISTS review_feedback (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        review_id UUID NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
        finding_id VARCHAR(255) NOT NULL,
        helpful BOOLEAN NOT NULL,
        comment TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS api_keys (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(255) NOT NULL,
        github_token_hash VARCHAR(64) NOT NULL,
        anthropic_key_hash VARCHAR(64) NOT NULL,
        owner VARCHAR(255),
        repo VARCHAR(255),
        rate_limit INTEGER DEFAULT 100,
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_used_at TIMESTAMPTZ
      );

      CREATE TABLE IF NOT EXISTS webhook_events (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        delivery_id VARCHAR(255) UNIQUE NOT NULL,
        event_type VARCHAR(100) NOT NULL,
        payload JSONB NOT NULL,
        processed BOOLEAN DEFAULT false,
        error TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  } finally {
    client.release();
  }
}

export async function createReview(data: {
  prNumber: number;
  owner: string;
  repo: string;
  githubTokenHash: string;
  anthropicKeyHash: string;
}): Promise<{ id: string }> {
  const result = await query<{ id: string }>(
    `INSERT INTO reviews (pr_number, owner, repo, github_token_hash, anthropic_key_hash)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [data.prNumber, data.owner, data.repo, data.githubTokenHash, data.anthropicKeyHash]
  );
  return result.rows[0];
}

export async function updateReviewStatus(
  id: string,
  status: 'processing' | 'completed' | 'failed',
  result?: any,
  error?: string
): Promise<void> {
  await query(
    `UPDATE reviews SET status = $1, result = $2, error = $3, updated_at = NOW() WHERE id = $4`,
    [status, result ? JSON.stringify(result) : null, error, id]
  );
}

export async function getReview(id: string): Promise<any> {
  const result = await query('SELECT * FROM reviews WHERE id = $1', [id]);
  return result.rows[0] || null;
}

export async function getRecentReviews(limit = 20): Promise<any[]> {
  const result = await query(
    'SELECT * FROM reviews ORDER BY created_at DESC LIMIT $1',
    [limit]
  );
  return result.rows;
}
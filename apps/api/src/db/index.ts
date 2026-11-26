import { Pool } from 'pg';

const isServerless = Boolean(process.env.VERCEL);

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: isServerless ? 5 : 20,
  idleTimeoutMillis: isServerless ? 10000 : 30000,
});

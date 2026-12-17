import path from 'node:path';

export const ENV = {
  PORT: Number(process.env.PORT || 3000),
  NODE_ENV: process.env.NODE_ENV || 'development',
  IS_PROD: process.env.NODE_ENV === 'production',
  JWT_SECRET: process.env.JWT_SECRET || 'truykich-v2-dev-jwt-secret-change-in-prod-2026',
  SQLITE_PATH: process.env.SQLITE_PATH || path.resolve(process.cwd(), 'data', 'truykich_v2.db'),
  ACCESS_TTL_SEC: 60 * 15, // 15 minutes
  REFRESH_TTL_SEC: 60 * 60 * 24 * 7, // 7 days
};

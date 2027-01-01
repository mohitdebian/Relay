import express from 'express';
import request from 'supertest';
import analyticsRouter from '../analytics';
import { pool } from '../../db';

jest.mock('../../db', () => ({ pool: { query: jest.fn() } }));
jest.mock('../../middleware/auth', () => ({
  authMiddleware: (
    req: express.Request & { user?: { id: number } },
    _res: express.Response,
    next: express.NextFunction
  ) => {
    req.user = { id: 1 };
    next();
  },
}));
jest.mock('../../utils/rate-limit', () => ({
  apiRateLimit: (_req: express.Request, _res: express.Response, next: express.NextFunction) =>
    next(),
}));

describe('workspace analytics ranges', () => {
  const app = express();
  app.use('/analytics', analyticsRouter);
  const query = pool.query as jest.Mock;

  beforeEach(() => {
    query.mockReset();
    query.mockImplementation((sql: string) => {
      if (sql.includes('workspace_members')) return Promise.resolve({ rows: [{ '?column?': 1 }] });
      if (sql.includes('total_requests')) {
        return Promise.resolve({
          rows: [{ total_requests: '0', total_errors: '0', average_latency: '0' }],
        });
      }
      return Promise.resolve({ rows: [] });
    });
  });

  it.each([
    ['all_time', null],
    ['24h', '24 hours'],
    ['7d', '7 days'],
    ['30d', '30 days'],
  ])('uses the %s interval for all four queries', async (range, interval) => {
    const res = await request(app).get('/analytics/overview').query({ workspaceId: 42, range });
    expect(res.status).toBe(200);
    expect(query.mock.calls.slice(1).map((call) => call[1])).toEqual(
      Array.from({ length: 4 }, () => [42, interval])
    );
  });

  it('preserves legacy overview and breakdown defaults without a range', async () => {
    const res = await request(app).get('/analytics/overview').query({ workspaceId: 42 });
    expect(res.status).toBe(200);
    expect(query.mock.calls.slice(1).map((call) => call[1])).toEqual([
      [42, '24 hours'],
      [42, '24 hours'],
      [42, null],
      [42, null],
    ]);
  });

  it.each(['unknown', '__proto__'])('rejects an unsupported range: %s', async (range) => {
    const res = await request(app).get('/analytics/overview').query({ workspaceId: 42, range });
    expect(res.status).toBe(400);
    expect(query).toHaveBeenCalledTimes(1);
  });
});

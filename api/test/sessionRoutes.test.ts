import { describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';
import type { Pool } from 'mysql2';
import type { PrismaDb } from '../src/config/database';
import sessionRoutes from '../src/routes/session.routes';

// Every session route must sit behind requireClassModerator. The middleware has
// its own tests; these catch a route that loses it, which would let any
// professor start or end a session in a class they do not teach.

const ROUTES = [
  ['POST', '/101/start'],
  ['POST', '/101/end'],
  ['GET', '/101/live'],
  ['POST', '/101/7/release-results'],
  ['GET', '/101'],
] as const;

function setup(teachesTheClass: boolean) {
  const query = vi.fn(async () => [teachesTheClass ? [{ 1: 1 }] : []]);
  const db = { promise: () => ({ query }) } as unknown as Pool;
  const sessions = {
    create: vi.fn(async () => ({
      id: 1,
      class_id: 101,
      status: 'live',
      mode: 'self',
      started_at: new Date(),
      ended_at: null,
    })),
    updateMany: vi.fn(async () => ({ count: 1 })),
    findFirst: vi.fn(async () => null),
    findMany: vi.fn(async () => []),
  };
  const prisma = { class_Sessions: sessions } as unknown as PrismaDb;
  return { router: sessionRoutes(db, prisma), sessions };
}

async function call(router: ReturnType<typeof sessionRoutes>, method: string, url: string) {
  const req = {
    method,
    url,
    headers: {},
    body: { mode: 'self' },
    isAuthenticated: () => true,
    user: { email: 'prof@northeastern.edu', affiliation: 'admin' },
  };
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  await new Promise<void>((resolve) => {
    res.json.mockImplementation(() => resolve());
    router.handle(req as never, res as unknown as Response, () => resolve());
  });
  return res;
}

describe('session routes', () => {
  it.each(ROUTES)('%s %s refuses a professor who does not teach the class', async (method, url) => {
    const { router, sessions } = setup(false);
    const res = await call(router, method, url);
    expect(res.status).toHaveBeenCalledWith(403);
    for (const query of Object.values(sessions)) expect(query).not.toHaveBeenCalled();
  });

  it('reaches the repository for a professor who does', async () => {
    const { router, sessions } = setup(true);
    const res = await call(router, 'POST', '/101/start');
    expect(res.status).toHaveBeenCalledWith(201);
    expect(sessions.create).toHaveBeenCalledOnce();
  });
});

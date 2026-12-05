import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import type { PrismaDb } from '../src/config/database';
import screeningRoutes from '../src/routes/screening.routes';
import type { ClassScreening, ScreeningResult } from '../src/models/Screening';
import type { User } from '../src/models/User';
import { fakeScreens } from './fakeScreens';

// The teacher's class view and retry, through the real router and
// requireClassModerator, with the session user and the repository faked.

const PROF: Partial<User> = { id: 1, email: 'prof@northeastern.edu', affiliation: 'admin' };
const STUDENT: Partial<User> = {
  id: 9,
  email: 's@northeastern.edu',
  affiliation: 'student',
  class: 101,
  group_id: 3,
};

const result = (resumeId: number, jobId: number, fields: Partial<ScreeningResult>) => ({
  class: 101,
  job_id: jobId,
  resume_id: resumeId,
  status: 'pending' as const,
  score: null,
  matched_keywords: [],
  listed_keywords: [],
  missed_keywords: [],
  ai_summary: null,
  is_sample: 1 as const,
  ...fields,
});

const CLASS: ClassScreening = {
  jobs: [
    { id: 7, title: 'Carbonite', keywords: ['C#', 'SQL'], groups: [1, 2, 3] },
    { id: 8, title: 'Cygilant', keywords: ['Linux'], groups: [] },
  ],
  resumes: [
    { id: 40, name: 'Priya Raman', file_path: 'uploads/resumes/sample-pack-1.pdf' },
    { id: 41, name: null, file_path: 'uploads/resumes/upload.pdf' },
  ],
  results: [
    result(40, 7, {
      status: 'done',
      score: 75,
      matched_keywords: ['C#'],
      listed_keywords: ['SQL'],
      ai_summary: JSON.stringify({ strengths: ['a'], gaps: ['b'], score_explanation: 'c' }),
    }),
    result(41, 7, { status: 'refused' }),
    result(40, 8, { status: 'failed' }),
  ],
};

let user: Partial<User> | null = PROF;
let teaches = true;
const fake = fakeScreens();
let server: Server;
let base: string;

beforeAll(async () => {
  // requireClassModerator asks Prisma's Moderator table whether the caller teaches the class.
  const prisma = {
    moderator: { findFirst: async () => (teaches ? { id: 1 } : null) },
  } as unknown as PrismaDb;
  const app = express();
  app.use((req, _res, next) => {
    Object.assign(req, { isAuthenticated: () => user !== null, user: user ?? undefined });
    next();
  });
  app.use('/screening', screeningRoutes(prisma, fake.screens));
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/screening`;
});

afterAll(() => new Promise((resolve) => server.close(resolve)));

beforeEach(() => {
  user = PROF;
  teaches = true;
  fake.classScreening.mockReset().mockResolvedValue(CLASS);
  fake.retryFailed.mockReset().mockResolvedValue(2);
  fake.wake.mockClear();
});

const call = async (method: 'GET' | 'POST', path: string) => {
  const res = await fetch(`${base}${path}`, { method });
  return { status: res.status, body: await res.json() };
};

describe('GET /screening/class/:classId', () => {
  it("gives a professor each posting's groups, progress and results, with candidates' names", async () => {
    const { status, body } = await call('GET', '/class/101');
    expect(status).toBe(200);
    expect(fake.classScreening).toHaveBeenCalledWith(101);
    expect(body).toHaveLength(2);
    expect(body[0]).toMatchObject({
      job_id: 7,
      title: 'Carbonite',
      keywords: ['C#', 'SQL'],
      groups: [1, 2, 3],
      counts: { pending: 0, done: 1, failed: 0, refused: 1, total: 2 },
    });
    expect(body[0].results).toEqual([
      {
        job_id: 7,
        resume_id: 40,
        status: 'done',
        score: 75,
        matched_keywords: ['C#'],
        listed_keywords: ['SQL'],
        missed_keywords: [],
        summary: { strengths: ['a'], gaps: ['b'], score_explanation: 'c' },
        name: 'Priya Raman',
        file_path: 'uploads/resumes/sample-pack-1.pdf',
      },
      expect.objectContaining({ resume_id: 41, status: 'refused', name: 'Resume 41' }),
    ]);
    expect(body[1]).toMatchObject({
      job_id: 8,
      groups: [],
      counts: { failed: 1, total: 1 },
    });
  });

  it('never sends the raw reply or whether a resume is sample data', async () => {
    const { body } = await call('GET', '/class/101');
    for (const job of body) {
      for (const each of job.results) {
        expect(each).not.toHaveProperty('ai_summary');
        expect(each).not.toHaveProperty('is_sample');
      }
    }
  });

  it('refuses a student, and a professor who does not teach the class', async () => {
    user = STUDENT;
    expect((await call('GET', '/class/101')).status).toBe(403);
    user = PROF;
    teaches = false;
    expect((await call('GET', '/class/101')).status).toBe(403);
    expect(fake.classScreening).not.toHaveBeenCalled();
  });

  it('answers a fixed message when the database fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fake.classScreening.mockRejectedValue(new Error('ER_LOCK_WAIT_TIMEOUT: detail'));
    expect(await call('GET', '/class/101')).toEqual({
      status: 500,
      body: { error: 'Could not load the screener results' },
    });
  });
});

describe('POST /screening/class/:classId/jobs/:jobId/retry', () => {
  it('queues the posting’s failed screens again and wakes the worker', async () => {
    expect(await call('POST', '/class/101/jobs/7/retry')).toEqual({
      status: 200,
      body: { job_id: 7, requeued: 2 },
    });
    expect(fake.retryFailed).toHaveBeenCalledWith(101, 7);
    expect(fake.wake).toHaveBeenCalled();
  });

  it('does not wake the worker when nothing had failed', async () => {
    fake.retryFailed.mockResolvedValue(0);
    expect((await call('POST', '/class/101/jobs/7/retry')).body).toEqual({
      job_id: 7,
      requeued: 0,
    });
    expect(fake.wake).not.toHaveBeenCalled();
  });

  it('answers 404 for a posting in another class, and 400 for a bad id', async () => {
    fake.retryFailed.mockResolvedValue(null);
    expect((await call('POST', '/class/101/jobs/99/retry')).status).toBe(404);
    expect((await call('POST', '/class/101/jobs/x/retry')).status).toBe(400);
  });

  it('refuses a student, and a professor who does not teach the class', async () => {
    user = STUDENT;
    expect((await call('POST', '/class/101/jobs/7/retry')).status).toBe(403);
    user = PROF;
    teaches = false;
    expect((await call('POST', '/class/101/jobs/7/retry')).status).toBe(403);
    expect(fake.retryFailed).not.toHaveBeenCalled();
  });
});

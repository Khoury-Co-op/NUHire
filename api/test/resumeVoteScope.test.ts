import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Response } from 'express';
import type { Pool } from 'mysql2';
import { ResumeController } from '../src/controller/resume.controller';
import { requireStep } from '../src/middleware/step.middleware';
import candidateRoutes from '../src/routes/candidate.routes';
import type { PrismaDb } from '../src/config/database';
import type { Screens } from '../src/config/screeningQueue';
import type { AuthRequest } from '../src/models/AuthRequest';
import { createProgressRepository } from '../src/repository/progress.repository';

// Since OAS-366 a group's resume votes decide its interview candidates, so:
// a vote is filed under the session's student, not the body's; votes stop once
// the resume step is over; and the ranking stays hidden until interviews.

const student = { id: 8, email: 's8@example.test', group_id: 3, class: 42, affiliation: 'student' };

function fakeRes() {
  const out: { status: number } = { status: 200 };
  const res = {
    status(code: number) {
      out.status = code;
      return res;
    },
    json: () => res,
  } as unknown as Response;
  return { res, out };
}

describe('POST /resume/vote', () => {
  it("files a student's vote under their session, whatever the body names", async () => {
    const calls: unknown[][] = [];
    const db = {
      promise: () => ({
        query: async (_sql: string, params: unknown[]) => {
          calls.push(params);
          return [{ affectedRows: 1 }];
        },
      }),
    } as unknown as Pool;
    const { res, out } = fakeRes();
    const req = {
      user: student,
      body: { student_id: 99, group_id: 7, class: 1, timespent: 5, resume_number: 4, vote: 'yes' },
    } as unknown as AuthRequest;

    await new ResumeController(db, {} as Screens).submitVote(req, res);

    expect(out.status).toBe(200);
    expect(calls[0]).toEqual([8, 3, 42, 5, 4, 'yes']);
  });

  it('lets a professor file no vote for a group, whatever the body names', async () => {
    const query = vi.fn();
    const db = { promise: () => ({ query }) } as unknown as Pool;
    const { res, out } = fakeRes();
    const req = {
      user: { id: 1, email: 'prof@example.test', group_id: null, class: 42, affiliation: 'admin' },
      body: { student_id: 8, group_id: 3, class: 42, timespent: 5, resume_number: 4, vote: 'yes' },
    } as unknown as AuthRequest;

    await new ResumeController(db, {} as Screens).submitVote(req, res);

    expect(out.status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });
});

function stepPrisma(step: string) {
  return { progress: { findFirst: vi.fn(async () => ({ step })) } } as unknown as PrismaDb;
}

async function runStep(step: string, min: string, max?: string) {
  const { res, out } = fakeRes();
  const next = vi.fn() as unknown as NextFunction;
  await requireStep(createProgressRepository(stepPrisma(step)), min, max)(
    { user: student } as unknown as AuthRequest,
    res,
    next
  );
  return { out, next };
}

describe('requireStep with a last step', () => {
  it('lets a vote through during the resume screen', async () => {
    const { next } = await runStep('res_1', 'res_1', 'res_1');
    expect(next).toHaveBeenCalled();
  });

  it('refuses a vote once the group has moved on to interviews', async () => {
    const { next, out } = await runStep('interview', 'res_1', 'res_1');
    expect(next).not.toHaveBeenCalled();
    expect(out.status).toBe(409);
  });

  it('without a last step, still allows any later step', async () => {
    const { next } = await runStep('offer', 'res_1');
    expect(next).toHaveBeenCalled();
  });
});

describe('GET /candidates/shortlist', () => {
  it('is refused to a student still on the resume screen', async () => {
    const query = vi.fn();
    const db = { query, promise: () => ({ query }) } as unknown as Pool;
    const router = candidateRoutes(db, stepPrisma('res_1'));
    const { res, out } = fakeRes();
    await new Promise<void>((resolve) => {
      (res as unknown as { json: () => void }).json = () => resolve();
      router.handle(
        {
          method: 'GET',
          url: '/shortlist',
          headers: {},
          isAuthenticated: () => true,
          user: student,
        } as never,
        res,
        () => resolve()
      );
    });
    expect(out.status).toBe(409);
    expect(query).not.toHaveBeenCalled();
  });
});

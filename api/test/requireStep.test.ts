import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Response } from 'express';
import { requireStep } from '../src/middleware/step.middleware';
import type { AuthRequest } from '../src/models/AuthRequest';
import { createProgressRepository } from '../src/repository/progress.repository';
import type { DbClient } from '../src/config/database';

// A student acts on a step only once their group has reached it, and only by
// the Progress row for the class and group their session has now.

const STUDENT = { email: 's@northeastern.edu', affiliation: 'student', class: 101, group_id: 3 };

function fakeProgress(row: { step: string | null } | null) {
  const findFirst = vi.fn(async () => row);
  const db = { progress: { findFirst } } as unknown as DbClient;
  return { progress: createProgressRepository(db), findFirst };
}

function fakeRes() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res as unknown as Response & {
    status: ReturnType<typeof vi.fn>;
    json: ReturnType<typeof vi.fn>;
  };
}

async function run(row: { step: string | null } | null, user: object, minStep = 'interview') {
  const { progress, findFirst } = fakeProgress(row);
  const res = fakeRes();
  const next = vi.fn() as unknown as NextFunction;
  const req = { user } as unknown as AuthRequest;
  await requireStep(progress, minStep)(req, res, next);
  return { next, res, findFirst };
}

describe('requireStep', () => {
  it("reads the student's row for their own class and group", async () => {
    const { next, findFirst } = await run({ step: 'interview' }, STUDENT);
    expect(next).toHaveBeenCalled();
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: STUDENT.email, crn: 101, group_id: 3 } })
    );
  });

  it('lets a student past a step their group has gone beyond', async () => {
    const { next } = await run({ step: 'employer' }, STUDENT);
    expect(next).toHaveBeenCalled();
  });

  it('answers 409 with the stored step when the group is not there yet', async () => {
    const { next, res } = await run({ step: 'res_2' }, STUDENT);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({ error: 'Step not reached yet', currentStep: 'res_2' });
  });

  it.each([
    ['no row in this group', null],
    ['a row with no step', { step: null }],
  ])("counts %s as 'none'", async (_, row) => {
    const { next, res } = await run(row, STUDENT, 'job_description');
    expect(next).not.toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith({ error: 'Step not reached yet', currentStep: 'none' });
  });

  it('answers 409 without reading for a student not in a group', async () => {
    const { next, res, findFirst } = await run(
      { step: 'employer' },
      { ...STUDENT, group_id: null }
    );
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(409);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('lets a professor through without reading', async () => {
    const { next, findFirst } = await run(null, {
      email: 'p@northeastern.edu',
      affiliation: 'admin',
    });
    expect(next).toHaveBeenCalled();
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('answers 500 when the read fails', async () => {
    const progress = {
      stepIn: async () => {
        throw new Error('db down');
      },
    };
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = fakeRes();
    const next = vi.fn() as unknown as NextFunction;
    await requireStep(progress, 'interview')(
      { user: STUDENT } as unknown as AuthRequest,
      res,
      next
    );
    error.mockRestore();
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(500);
  });
});

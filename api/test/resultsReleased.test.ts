import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Response } from 'express';
import { requireResultsReleased } from '../src/middleware/results.middleware';
import type { AuthRequest } from '../src/models/AuthRequest';
import type { ClassSession } from '../src/models/ClassSession';
import type { SessionRepository } from '../src/repository/session.repository';

// Students see a session's results only after the professor releases them.

const SESSION: ClassSession = {
  id: 7,
  classId: 101,
  status: 'ended',
  mode: 'self',
  startedAt: new Date('2026-12-02T15:00:00Z'),
  endedAt: new Date('2026-12-02T16:00:00Z'),
  resultsReleasedAt: null,
};

async function run(
  findLatest: SessionRepository['findLatest'] = async () => SESSION,
  classId: number | null = 101
) {
  const lookup = vi.fn(findLatest);
  const sessions = { findLatest: lookup } as unknown as SessionRepository;
  const req = { user: { class: classId } } as unknown as AuthRequest;
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  const next = vi.fn() as NextFunction;
  await requireResultsReleased(sessions)(req, res as unknown as Response, next);
  return { findLatest: lookup, res, next };
}

describe('requireResultsReleased', () => {
  it("lets the student through once the class's newest session is released", async () => {
    const { findLatest, next, res } = await run(async () => ({
      ...SESSION,
      resultsReleasedAt: new Date(),
    }));
    expect(findLatest).toHaveBeenCalledWith(101);
    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('answers "results not released yet" before the release', async () => {
    const { next, res } = await run();
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      error: 'Results not released yet',
      resultsReleased: false,
    });
  });

  it('keeps results hidden for a class that has never had a session', async () => {
    const { next, res } = await run(async () => null);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(409);
  });

  it('counts a student with no class as nothing released, without a lookup', async () => {
    const { findLatest, next, res } = await run(undefined, null);
    expect(findLatest).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      error: 'Results not released yet',
      resultsReleased: false,
    });
  });

  it('hides a database error behind a fixed message', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { next, res } = await run(async () => {
      throw new Error('ER_SECRET at 10.0.0.5');
    });
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      error: 'Could not check whether results are released',
    });
  });
});

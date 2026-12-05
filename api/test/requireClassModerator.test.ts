import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Response } from 'express';
import { requireClassModerator } from '../src/middleware/auth.middleware';
import type { AuthRequest } from '../src/models/AuthRequest';
import type { ModeratorRepository } from '../src/repository/moderator.repository';

// One professor must not be able to read another section's students.

const PROF = 'prof@northeastern.edu';

function fakeModerators(teachesIt: boolean) {
  const teaches = vi.fn<ModeratorRepository['teaches']>(async () => teachesIt);
  return { moderators: { teaches }, teaches };
}

function fakeReq(affiliation: string, classId: string) {
  return {
    isAuthenticated: () => true,
    user: { email: PROF, affiliation },
    params: { class_id: classId },
  } as unknown as AuthRequest;
}

function fakeRes() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res as unknown as Response & { status: ReturnType<typeof vi.fn> };
}

async function run(moderators: ModeratorRepository, req: AuthRequest, res: Response) {
  const next = vi.fn() as unknown as NextFunction;
  requireClassModerator(moderators)(req, res, next);
  await new Promise((resolve) => setImmediate(resolve));
  return next;
}

describe('requireClassModerator', () => {
  it('lets a professor into a class they teach', async () => {
    const { moderators, teaches } = fakeModerators(true);
    const next = await run(moderators, fakeReq('admin', '101'), fakeRes());
    expect(next).toHaveBeenCalled();
    expect(teaches).toHaveBeenCalledWith(PROF, 101);
  });

  it("blocks a professor from another professor's class", async () => {
    const { moderators } = fakeModerators(false);
    const res = fakeRes();
    const next = await run(moderators, fakeReq('admin', '202'), res);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('blocks students before touching the database', async () => {
    const { moderators, teaches } = fakeModerators(true);
    const res = fakeRes();
    const next = await run(moderators, fakeReq('student', '101'), res);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(teaches).not.toHaveBeenCalled();
  });

  // Prisma drops an undefined filter, so asking with no email would match
  // whoever teaches the class.
  it('blocks an admin session with no email without asking the database', async () => {
    const { moderators, teaches } = fakeModerators(true);
    const res = fakeRes();
    const req = { ...fakeReq('admin', '101'), user: { affiliation: 'admin' } } as AuthRequest;
    const next = await run(moderators, req, res);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(teaches).not.toHaveBeenCalled();
  });

  it('checks a class id sent in the body, for routes without it in the URL', async () => {
    const { moderators, teaches } = fakeModerators(false);
    const res = fakeRes();
    const req = {
      ...fakeReq('admin', '101'),
      params: {},
      body: { class_id: 202 },
    } as unknown as AuthRequest;
    const next = await run(moderators, req, res);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(teaches).toHaveBeenCalledWith(PROF, 202);
  });

  it('rejects a class id that is not a number', async () => {
    const { moderators, teaches } = fakeModerators(true);
    const res = fakeRes();
    const next = await run(moderators, fakeReq('admin', 'abc'), res);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
    expect(teaches).not.toHaveBeenCalled();
  });

  it('answers 500 when the check itself fails', async () => {
    const moderators: ModeratorRepository = {
      teaches: async () => {
        throw new Error('db down');
      },
    };
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = fakeRes();
    const next = await run(moderators, fakeReq('admin', '101'), res);
    error.mockRestore();
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(500);
  });
});

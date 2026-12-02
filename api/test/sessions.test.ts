import { describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';
import { SessionController } from '../src/controller/session.controller';
import { Prisma } from '../src/generated/prisma/client';
import type { ClassSession } from '../src/models/ClassSession';
import type { AuthRequest } from '../src/models/AuthRequest';
import {
  createSessionRepository,
  type SessionRepository,
} from '../src/repository/session.repository';
import type { DbClient } from '../src/config/database';

// A class has at most one live session. The routes sit behind
// requireClassModerator, so these tests cover what happens after that check.

const SESSION: ClassSession = {
  id: 7,
  classId: 101,
  status: 'live',
  mode: 'self',
  startedAt: new Date('2026-12-02T15:00:00Z'),
  endedAt: null,
  resultsReleasedAt: null,
};

function fakeRepo() {
  return {
    start: vi.fn<SessionRepository['start']>(async () => SESSION),
    end: vi.fn<SessionRepository['end']>(async () => true),
    findLive: vi.fn<SessionRepository['findLive']>(async () => SESSION),
    list: vi.fn<SessionRepository['list']>(async () => [SESSION]),
    findLatest: vi.fn<SessionRepository['findLatest']>(async () => SESSION),
    releaseResults: vi.fn<SessionRepository['releaseResults']>(async () => 'released'),
  };
}

function fakeReq(body?: object, params: Record<string, string> = {}) {
  return { params: { classId: '101', ...params }, body } as unknown as AuthRequest;
}

function fakeRes() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res as unknown as Response & {
    status: ReturnType<typeof vi.fn>;
    json: ReturnType<typeof vi.fn>;
  };
}

describe('start', () => {
  it('starts a session for the class in the URL and answers 201', async () => {
    const repo = fakeRepo();
    const res = fakeRes();
    await new SessionController(repo).start(fakeReq({ mode: 'instructor' }), res);
    expect(repo.start).toHaveBeenCalledWith(101, 'instructor');
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(SESSION);
  });

  it('refuses a second live session with 409', async () => {
    const repo = fakeRepo();
    repo.start.mockResolvedValueOnce(null);
    const res = fakeRes();
    await new SessionController(repo).start(fakeReq({ mode: 'self' }), res);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({ error: 'This class already has a live session' });
  });

  it.each([{}, { mode: 'fast' }, { mode: 5 }, undefined])(
    'answers 400 without touching the database for body %j',
    async (body) => {
      const repo = fakeRepo();
      const res = fakeRes();
      await new SessionController(repo).start(fakeReq(body), res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(repo.start).not.toHaveBeenCalled();
    }
  );

  it('hides a database error behind a fixed message', async () => {
    const repo = fakeRepo();
    repo.start.mockRejectedValueOnce(new Error('ER_SECRET at 10.0.0.5'));
    const res = fakeRes();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await new SessionController(repo).start(fakeReq({ mode: 'self' }), res);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: 'Failed to start session' });
  });
});

describe('end', () => {
  it('ends the live session', async () => {
    const repo = fakeRepo();
    const res = fakeRes();
    await new SessionController(repo).end(fakeReq(), res);
    expect(repo.end).toHaveBeenCalledWith(101);
    expect(res.json).toHaveBeenCalledWith({ message: 'Session ended' });
  });

  it('answers 404 when the class has no live session', async () => {
    const repo = fakeRepo();
    repo.end.mockResolvedValueOnce(false);
    const res = fakeRes();
    await new SessionController(repo).end(fakeReq(), res);
    expect(res.status).toHaveBeenCalledWith(404);
  });
});

describe('getLive and list', () => {
  it('returns the live session, or null when there is none', async () => {
    const repo = fakeRepo();
    const found = fakeRes();
    await new SessionController(repo).getLive(fakeReq(), found);
    expect(found.json).toHaveBeenCalledWith(SESSION);

    repo.findLive.mockResolvedValueOnce(null);
    const missing = fakeRes();
    await new SessionController(repo).getLive(fakeReq(), missing);
    expect(missing.status).not.toHaveBeenCalled();
    expect(missing.json).toHaveBeenCalledWith(null);
  });

  it("lists the class's sessions, past ones included", async () => {
    const ended: ClassSession = { ...SESSION, id: 6, status: 'ended', endedAt: new Date() };
    const repo = fakeRepo();
    repo.list.mockResolvedValueOnce([SESSION, ended]);
    const res = fakeRes();
    await new SessionController(repo).list(fakeReq(), res);
    expect(repo.list).toHaveBeenCalledWith(101);
    expect(res.json).toHaveBeenCalledWith([SESSION, ended]);
  });
});

describe('releaseResults', () => {
  it("releases the session in the URL for the URL's class", async () => {
    const repo = fakeRepo();
    const res = fakeRes();
    await new SessionController(repo).releaseResults(fakeReq({}, { sessionId: '7' }), res);
    expect(repo.releaseResults).toHaveBeenCalledWith(101, 7);
    expect(res.json).toHaveBeenCalledWith({ message: 'Results released' });
  });

  it('answers 404 for a session the class does not have', async () => {
    const repo = fakeRepo();
    repo.releaseResults.mockResolvedValueOnce('missing');
    const res = fakeRes();
    await new SessionController(repo).releaseResults(fakeReq({}, { sessionId: '8' }), res);
    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('answers 409 for a session that is not the newest, since students would still see nothing', async () => {
    const repo = fakeRepo();
    repo.releaseResults.mockResolvedValueOnce('not_latest');
    const res = fakeRes();
    await new SessionController(repo).releaseResults(fakeReq({}, { sessionId: '6' }), res);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      error: "Only the newest session's results can be released",
    });
  });

  it('answers 400 for a session id that is not a number', async () => {
    const repo = fakeRepo();
    const res = fakeRes();
    await new SessionController(repo).releaseResults(fakeReq({}, { sessionId: 'x' }), res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(repo.releaseResults).not.toHaveBeenCalled();
  });
});

describe('createSessionRepository.releaseResults', () => {
  function repoWith(newestId: number | null, matching: number) {
    const findFirst = vi.fn(async () => (newestId === null ? null : { id: newestId }));
    const count = vi.fn(async () => matching);
    const updateMany = vi.fn(async () => ({ count: 1 }));
    const db = { class_Sessions: { findFirst, count, updateMany } } as unknown as DbClient;
    return { repo: createSessionRepository(db), findFirst, count, updateMany };
  }

  it("stamps the class's newest session, keeping the first release time", async () => {
    const { repo, findFirst, updateMany } = repoWith(7, 1);
    expect(await repo.releaseResults(101, 7)).toBe('released');
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { class_id: 101 } }));
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 7, class_id: 101, results_released_at: null },
      data: { results_released_at: expect.any(Date) },
    });
  });

  it('refuses an older session of the class without stamping it', async () => {
    const { repo, count, updateMany } = repoWith(9, 1);
    expect(await repo.releaseResults(101, 7)).toBe('not_latest');
    expect(count).toHaveBeenCalledWith({ where: { id: 7, class_id: 101 } });
    expect(updateMany).not.toHaveBeenCalled();
  });

  it("finds nothing for another class's session id", async () => {
    const { repo, updateMany } = repoWith(9, 0);
    expect(await repo.releaseResults(101, 7)).toBe('missing');
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('finds nothing for a class that has never had a session', async () => {
    const { repo, updateMany } = repoWith(null, 0);
    expect(await repo.releaseResults(101, 7)).toBe('missing');
    expect(updateMany).not.toHaveBeenCalled();
  });
});

describe('createSessionRepository.start', () => {
  const row = {
    id: 7,
    class_id: 101,
    status: 'live' as const,
    mode: 'self' as const,
    started_at: new Date(),
    ended_at: null,
    results_released_at: null,
  };

  function repoWith(create: () => Promise<unknown>) {
    return createSessionRepository({ class_Sessions: { create } } as unknown as DbClient);
  }

  it('returns null when the unique key says the class already has a live session', async () => {
    const duplicate = new Prisma.PrismaClientKnownRequestError('fake', {
      code: 'P2002',
      clientVersion: 'test',
    });
    const repo = repoWith(async () => {
      throw duplicate;
    });
    expect(await repo.start(101, 'self')).toBeNull();
  });

  it('lets any other error through, so a dead database is not reported as a duplicate', async () => {
    const repo = repoWith(async () => {
      throw new Error('connection lost');
    });
    await expect(repo.start(101, 'self')).rejects.toThrow('connection lost');
  });

  it('maps the row to a session', async () => {
    const repo = repoWith(async () => row);
    expect(await repo.start(101, 'self')).toMatchObject({ id: 7, classId: 101, status: 'live' });
  });
});

import { describe, expect, it, vi } from 'vitest';
import type { Pool } from 'mysql2';
import type { PrismaDb } from '../src/config/database';
import type { Response } from 'express';
import { decidedShortlist } from '../src/config/groupVoteState';
import { CandidateController } from '../src/controller/candidate.controller';
import type { CandidateRepository } from '../src/repository/candidate.repository';
import type { AuthRequest } from '../src/models/AuthRequest';
import candidateRoutes from '../src/routes/candidate.routes';

// With the group shortlist step gone, a group interviews what its resume vote
// decided or, with no vote, the four resumes its members voted yes on most. A
// wrong list here puts different candidates on different members' screens, or
// none at all.

type Round = { kind: string; attempt: number; round: number; status: string; winners: number[] };

// Answers by statement shape. `rounds` are Group_Vote_Round rows, `ranked` is
// what the yes-vote ranking returns, `teaches` the Moderator check.
function fakeDb(opts: { rounds?: Round[]; ranked?: number[]; teaches?: boolean } = {}) {
  const query = vi.fn(async (sql: string, params: unknown[] = []) => {
    if (sql.includes('FROM Moderator')) return [opts.teaches ? [{ 1: 1 }] : []];
    if (sql.includes('FROM Group_Vote_Round')) {
      const kind = params[2];
      return [
        (opts.rounds ?? [])
          .filter((r) => r.kind === kind)
          .map((r) => ({ ...r, options: [], tied: [], decided_by: null, deadline_at: null })),
      ];
    }
    if (sql.includes('LEFT JOIN Resume r')) return [(opts.ranked ?? []).map((id) => ({ id }))];
    throw new Error(`Unexpected query: ${sql}`);
  });
  return { db: { promise: () => ({ query }) } as unknown as Pool, query };
}

// The candidate lookup is the repository's; these tests are about which
// resumes it is asked for.
function controllerOn(db: Pool) {
  const listed = vi.fn(async (resumeIds: number[]) => resumeIds.map((id) => ({ id })));
  const candidates = { listed } as unknown as CandidateRepository;
  const controller = new CandidateController(candidates, (classId, groupId) =>
    decidedShortlist(db, classId, groupId)
  );
  return { controller, listed };
}

const ranking = (query: ReturnType<typeof fakeDb>['query']) =>
  query.mock.calls.find(([sql]) => sql.includes('LEFT JOIN Resume r'));

describe('decidedShortlist', () => {
  it("ranks the class's resumes by the group's yes votes when it never held a resume vote", async () => {
    const { db, query } = fakeDb({ ranked: [6, 2, 3, 5] });

    expect(await decidedShortlist(db, 101, 3)).toEqual([6, 2, 3, 5]);

    const [sql, params] = ranking(query)!;
    expect(sql).toMatch(/ORDER BY COUNT\(r\.id\) DESC, p\.id\s+LIMIT \?/);
    expect(sql).toContain("r.vote = 'yes'");
    expect(params).toEqual([3, 101, 101, 4]);
  });

  it('takes what a decided resume vote picked, without ranking', async () => {
    const { db, query } = fakeDb({
      rounds: [{ kind: 'resume_review', attempt: 1, round: 1, status: 'decided', winners: [7, 9] }],
    });

    expect(await decidedShortlist(db, 101, 3)).toEqual([7, 9]);
    expect(ranking(query)).toBeUndefined();
  });

  it('answers 409 while the resume vote is still open', async () => {
    const { db } = fakeDb({
      rounds: [{ kind: 'resume_review', attempt: 1, round: 1, status: 'open', winners: [] }],
    });

    expect(await decidedShortlist(db, 101, 3)).toEqual({
      status: 409,
      error: 'Your group has not finished voting on resumes',
    });
  });
});

function fakeRes() {
  const out: { status: number; body: unknown } = { status: 200, body: undefined };
  const res = {
    status(code: number) {
      out.status = code;
      return res;
    },
    json(body: unknown) {
      out.body = body;
      return res;
    },
  };
  return { res: res as unknown as Response, out };
}

const request = (user: object, params: object = {}) => ({ user, params }) as unknown as AuthRequest;

describe('GET /candidates/shortlist', () => {
  it("answers with the caller's own group's shortlist", async () => {
    const { db, query } = fakeDb({ ranked: [4, 1, 2, 3] });
    const { res, out } = fakeRes();

    await controllerOn(db).controller.getShortlist(request({ group_id: 3, class: 101 }), res);

    expect(out).toEqual({ status: 200, body: [4, 1, 2, 3] });
    expect(ranking(query)![1]).toEqual([3, 101, 101, 4]);
  });

  it('answers 400 to a student who is not in a group yet', async () => {
    const { db, query } = fakeDb();
    const { res, out } = fakeRes();

    await controllerOn(db).controller.getShortlist(request({ group_id: null, class: 101 }), res);

    expect(out).toEqual({ status: 400, body: { error: 'You are not assigned to a group yet' } });
    expect(query).not.toHaveBeenCalled();
  });

  it('answers 409 while the group is still voting on resumes', async () => {
    const { db } = fakeDb({
      rounds: [{ kind: 'resume_review', attempt: 1, round: 1, status: 'open', winners: [] }],
    });
    const { res, out } = fakeRes();

    await controllerOn(db).controller.getShortlist(request({ group_id: 3, class: 101 }), res);

    expect(out.status).toBe(409);
  });

  it('answers with a fixed message when a query fails', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const db = {
      promise: () => ({
        query: async () => {
          throw new Error("Unknown column 'checked'");
        },
      }),
    } as unknown as Pool;
    const { res, out } = fakeRes();

    await controllerOn(db).controller.getShortlist(request({ group_id: 3, class: 101 }), res);

    expect(out).toEqual({
      status: 500,
      body: { error: 'Failed to load the interview candidates' },
    });
    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });
});

describe('GET /candidates/by-groups', () => {
  it("lists the candidates on each group's shortlist once", async () => {
    const { db } = fakeDb({ ranked: [4, 2] });
    const { controller, listed } = controllerOn(db);
    const { res, out } = fakeRes();

    await controller.getCandidatesByGroups(request({}, { classId: '101', groupIds: '1,2' }), res);

    expect(listed).toHaveBeenCalledWith([4, 2]);
    expect(out.body).toEqual([{ id: 4 }, { id: 2 }]);
  });

  it('leaves out a group still voting on resumes', async () => {
    const { db } = fakeDb({
      rounds: [{ kind: 'resume_review', attempt: 1, round: 1, status: 'open', winners: [] }],
    });
    const { controller, listed } = controllerOn(db);
    const { res, out } = fakeRes();

    await controller.getCandidatesByGroups(request({}, { classId: '101', groupIds: '1' }), res);

    expect(listed).toHaveBeenCalledWith([]);
    expect(out.body).toEqual([]);
  });

  it('answers 400 for a group id that is not a number', async () => {
    const { db, query } = fakeDb();
    const { res, out } = fakeRes();

    await controllerOn(db).controller.getCandidatesByGroups(
      request({}, { classId: '101', groupIds: '1,abc' }),
      res
    );

    expect(out.status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });
});

describe('candidate routes', () => {
  // requireClassModerator asks Prisma's Moderator table whether the caller teaches the class;
  // `tables` adds what the handler itself reads.
  async function call(db: Pool, url: string, user: object, teaches = false, tables = {}) {
    const prisma = {
      moderator: { findFirst: async () => (teaches ? { id: 1 } : null) },
      ...tables,
    } as unknown as PrismaDb;
    const router = candidateRoutes(db, prisma);
    const req = { method: 'GET', url, headers: {}, isAuthenticated: () => true, user };
    const res = { status: vi.fn(), json: vi.fn() };
    res.status.mockReturnValue(res);
    await new Promise<void>((resolve) => {
      res.json.mockImplementation(() => resolve());
      router.handle(req as never, res as unknown as Response, () => resolve());
    });
    return res;
  }

  const professor = { email: 'prof@northeastern.edu', affiliation: 'admin' };
  const student = { email: 's@northeastern.edu', affiliation: 'student', group_id: 3, class: 101 };

  it.each([
    ['a student', student],
    ['a professor who does not teach the class', professor],
  ])("refuses %s the groups' candidates before reading any votes", async (_, user) => {
    const { db, query } = fakeDb({ teaches: false });
    const res = await call(db, '/by-groups/101/3', user);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(ranking(query)).toBeUndefined();
  });

  it.each([
    ['a student', student],
    ['a professor who does not teach the class', professor],
  ])("refuses %s the class's candidates", async (_, user) => {
    const { db } = fakeDb();
    const findMany = vi.fn(async () => []);
    const res = await call(db, '/by-class/101', user, false, { resume: { findMany } });
    expect(res.status).toHaveBeenCalledWith(403);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('answers a professor of the class its candidates', async () => {
    const { db } = fakeDb();
    const res = await call(db, '/by-class/101', professor, true, {
      resume: { findMany: async () => [] },
      candidates: { findMany: async () => [] },
    });
    expect(res.status).not.toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith([]);
  });

  it("refuses a professor a student's shortlist", async () => {
    const { db, query } = fakeDb({ teaches: true });
    const res = await call(db, '/shortlist', professor, true);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(query).not.toHaveBeenCalled();
  });
});

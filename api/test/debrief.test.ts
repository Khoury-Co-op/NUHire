import { describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';
import type { Pool } from 'mysql2';
import type { DbClient, PrismaDb } from '../src/config/database';
import { DebriefController } from '../src/controller/debrief.controller';
import debriefRoutes from '../src/routes/debrief.routes';
import type { AuthRequest } from '../src/models/AuthRequest';
import type { ClassDebrief } from '../src/models/Debrief';
import {
  createDebriefRepository,
  summarizeDebrief,
  type DebriefRows,
  type DebriefRepository,
} from '../src/repository/debrief.repository';

// The end-of-class debrief: each group's resume votes, interview totals and
// offer, read for the caller's own class only.

const rating = (group_id: number, candidate_id: number, q: number) => ({
  group_id,
  candidate_id,
  question1: q,
  question2: q,
  question3: q,
  question4: q,
});

function rows(overrides: Partial<DebriefRows> = {}): DebriefRows {
  return {
    students: [],
    votes: [],
    ratings: [],
    curveballs: [],
    offers: [],
    names: new Map(),
    ...overrides,
  };
}

describe('summarizeDebrief', () => {
  it('counts each group once per student, and skips students with no group', () => {
    const out = summarizeDebrief(
      101,
      rows({ students: [{ group_id: 2 }, { group_id: 1 }, { group_id: 2 }, { group_id: null }] })
    );
    expect(out.groups.map((g) => [g.groupId, g.students])).toEqual([
      [1, 1],
      [2, 2],
    ]);
  });

  it('tallies yes votes per resume, most first, and ignores unanswered ones', () => {
    const out = summarizeDebrief(
      101,
      rows({
        votes: [
          { group_id: 1, resume_number: 7, vote: 'no' },
          { group_id: 1, resume_number: 9, vote: 'yes' },
          { group_id: 1, resume_number: 9, vote: 'yes' },
          { group_id: 1, resume_number: 7, vote: 'yes' },
          { group_id: 1, resume_number: 8, vote: 'unanswered' },
        ],
        names: new Map([[9, 'Ada Lovelace']]),
      })
    );
    expect(out.groups[0].resumeVotes).toEqual([
      { candidateId: 9, name: 'Ada Lovelace', yes: 2, voters: 2 },
      { candidateId: 7, name: 'Candidate 7', yes: 1, voters: 2 },
    ]);
  });

  it('keeps one group out of another group’s tallies', () => {
    const out = summarizeDebrief(
      101,
      rows({
        votes: [
          { group_id: 1, resume_number: 9, vote: 'yes' },
          { group_id: 2, resume_number: 9, vote: 'no' },
        ],
      })
    );
    expect(out.groups.map((g) => g.resumeVotes[0].yes)).toEqual([1, 0]);
  });

  it('sums all four ratings over every rater, plus the group’s curveball', () => {
    const out = summarizeDebrief(
      101,
      rows({
        ratings: [rating(1, 9, 5), rating(1, 9, 3), rating(1, 7, 10)],
        curveballs: [rating(1, 9, -2)],
      })
    );
    expect(out.groups[0].interviews).toEqual([
      { candidateId: 7, name: 'Candidate 7', total: 40, raters: 1, noShow: false },
      { candidateId: 9, name: 'Candidate 9', total: 24, raters: 2, noShow: false },
    ]);
  });

  it('flags a No Show and ignores a curveball for a candidate nobody rated', () => {
    const out = summarizeDebrief(
      101,
      rows({
        ratings: [rating(1, 9, 5)],
        curveballs: [rating(1, 9, -10000), rating(1, 4, 3)],
      })
    );
    expect(out.groups[0].interviews).toHaveLength(1);
    expect(out.groups[0].interviews[0].noShow).toBe(true);
  });

  it('attaches the offer with its status, and leaves groups without one at null', () => {
    const out = summarizeDebrief(
      101,
      rows({
        students: [{ group_id: 1 }, { group_id: 2 }],
        offers: [{ group_id: 1, candidate_id: 9, status: 'accepted' }],
        names: new Map([[9, 'Ada Lovelace']]),
      })
    );
    expect(out.groups[0].offer).toEqual({
      candidateId: 9,
      name: 'Ada Lovelace',
      status: 'accepted',
    });
    expect(out.groups[1].offer).toBeNull();
  });
});

describe('debrief repository', () => {
  function fakeDb() {
    const empty = () => vi.fn(async () => []);
    const db = {
      users: { findMany: empty() },
      resume: { findMany: empty() },
      interviewPage: { findMany: empty() },
      interviewPopup: { findMany: empty() },
      offers: {
        findMany: vi.fn(async () => [{ group_id: 1, candidate_id: 9, status: 'pending' }]),
      },
      candidates: {
        findMany: vi.fn(async () => [{ resume_id: 9, f_name: 'Ada', l_name: 'Lovelace' }]),
      },
      resume_pdfs: { findMany: vi.fn(async () => [{ id: 9, title: 'resume9.pdf' }]) },
    };
    return db;
  }

  it('reads every table for the one class asked for', async () => {
    const db = fakeDb();
    await createDebriefRepository(db as unknown as DbClient).forClass(101);
    expect(db.users.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { class: 101, affiliation: 'student' } })
    );
    expect(db.resume.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { class: 101 } })
    );
    expect(db.interviewPage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { class: 101 } })
    );
    expect(db.interviewPopup.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { class: 101 } })
    );
    expect(db.offers.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { class_id: 101 } })
    );
  });

  it("prefers the candidate's name over the resume title", async () => {
    const out = await createDebriefRepository(fakeDb() as unknown as DbClient).forClass(101);
    expect(out.groups[0].offer?.name).toBe('Ada Lovelace');
  });
});

describe('getClassDebrief', () => {
  const DEBRIEF: ClassDebrief = { classId: 101, groups: [] };

  function setup(forClass: DebriefRepository['forClass'] = vi.fn(async () => DEBRIEF)) {
    const repo = { forClass: vi.fn(forClass) };
    const res = { status: vi.fn(), json: vi.fn() };
    res.status.mockReturnValue(res);
    return { repo, res, controller: new DebriefController(repo) };
  }

  const req = (user: object) => ({ user, params: { class_id: '202' } }) as unknown as AuthRequest;

  it("reads the caller's class from the session, not the URL", async () => {
    const { repo, res, controller } = setup();
    await controller.getClassDebrief(
      req({ affiliation: 'student', class: 101 }),
      res as unknown as Response
    );
    expect(repo.forClass).toHaveBeenCalledWith(101);
    expect(res.json).toHaveBeenCalledWith(DEBRIEF);
  });

  it('answers 409 for a student with no class', async () => {
    const { repo, res, controller } = setup();
    await controller.getClassDebrief(req({ affiliation: 'student' }), res as unknown as Response);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(repo.forClass).not.toHaveBeenCalled();
  });

  it('hides the database error behind a fixed message', async () => {
    const { res, controller } = setup(async () => {
      throw new Error("Unknown column 'secret' in 'field list'");
    });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await controller.getClassDebrief(
      req({ affiliation: 'student', class: 101 }),
      res as unknown as Response
    );
    expect(res.json).toHaveBeenCalledWith({ error: 'Failed to load the class results' });
  });
});

describe('getClassDebriefFor', () => {
  const DEBRIEF: ClassDebrief = { classId: 202, groups: [] };

  function setup() {
    const repo = { forClass: vi.fn(async () => DEBRIEF) };
    const res = { status: vi.fn(), json: vi.fn() };
    res.status.mockReturnValue(res);
    return { repo, res, controller: new DebriefController(repo) };
  }

  const req = (classId: string) =>
    ({ user: { affiliation: 'admin', class: 101 }, params: { classId } }) as unknown as AuthRequest;

  it('reads the class named in the URL, not the session', async () => {
    const { repo, res, controller } = setup();
    await controller.getClassDebriefFor(req('202'), res as unknown as Response);
    expect(repo.forClass).toHaveBeenCalledWith(202);
    expect(res.json).toHaveBeenCalledWith(DEBRIEF);
  });

  it.each(['abc', '0', '-3', '1.5', ''])('answers 400 for class id %j', async (classId) => {
    const { repo, res, controller } = setup();
    await controller.getClassDebriefFor(req(classId), res as unknown as Response);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(repo.forClass).not.toHaveBeenCalled();
  });
});

describe('GET /debrief/class/:classId', () => {
  // Runs the real router, so the test fails if the moderator guard is dropped.
  async function get(url: string, affiliation: string, moderatorRows: unknown[]) {
    const query = vi.fn(async () => [moderatorRows]);
    const pool = { promise: () => ({ query }) } as unknown as Pool;
    const prisma = {
      users: { findMany: vi.fn(async () => [{ group_id: 1 }]) },
      resume: { findMany: vi.fn(async () => []) },
      interviewPage: { findMany: vi.fn(async () => []) },
      interviewPopup: { findMany: vi.fn(async () => []) },
      offers: { findMany: vi.fn(async () => []) },
      candidates: { findMany: vi.fn(async () => []) },
      resume_pdfs: { findMany: vi.fn(async () => []) },
    };
    const router = debriefRoutes(pool, prisma as unknown as PrismaDb);
    const req = {
      method: 'GET',
      url,
      isAuthenticated: () => true,
      user: { email: 'prof@northeastern.edu', affiliation },
    };
    const done = new Promise<{ status: number; body: unknown }>((resolve) => {
      let status = 200;
      const res = {
        status: (code: number) => {
          status = code;
          return res;
        },
        json: (body: unknown) => resolve({ status, body }),
      };
      router(req as never, res as never, () => resolve({ status: 404, body: null }));
    });
    return { ...(await done), query, prisma };
  }

  it("returns the class's debrief to a professor who teaches it", async () => {
    const { status, body, prisma } = await get('/class/202', 'admin', [{ 1: 1 }]);
    expect(status).toBe(200);
    expect(body).toMatchObject({ classId: 202, groups: [{ groupId: 1 }] });
    expect(prisma.users.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { class: 202, affiliation: 'student' } })
    );
  });

  it("blocks a professor from another professor's class", async () => {
    const { status, prisma } = await get('/class/202', 'admin', []);
    expect(status).toBe(403);
    expect(prisma.users.findMany).not.toHaveBeenCalled();
  });

  it('blocks a student', async () => {
    const { status, query } = await get('/class/202', 'student', [{ 1: 1 }]);
    expect(status).toBe(403);
    expect(query).not.toHaveBeenCalled();
  });
});

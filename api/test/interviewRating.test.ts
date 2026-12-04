import { describe, expect, it, vi } from 'vitest';
import type { Pool } from 'mysql2';
import type { Response } from 'express';
import type { Server as SocketIOServer } from 'socket.io';
import type { DbClient } from '../src/config/database';
import { InterviewController, parseHeard } from '../src/controller/interview.controller';
import type { AuthRequest } from '../src/models/AuthRequest';
import {
  createInterviewRatingsRepository,
  VERDICT_SCORE,
  type InterviewRatingsRepository,
} from '../src/repository/interviewRatings.repository';

// The interview screen's Strong / Mixed / Weak call. The controller must file
// it under the session's student, group and class whatever the body says; the
// repository must make a re-save replace the earlier call and keep writing the
// numbers the offer page and the debrief still read.

const student8 = { id: 8, group_id: 3, class: 42 };
const rater8 = { studentId: 8, groupId: 3, classId: 42 };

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

function controllerWith(ratings: Partial<InterviewRatingsRepository> = {}) {
  const repo = {
    save: vi.fn<InterviewRatingsRepository['save']>(async () => {}),
    listMine: vi.fn<InterviewRatingsRepository['listMine']>(async () => []),
    ...ratings,
  };
  // The rating handlers never touch mysql2 or the socket server.
  const controller = new InterviewController({} as Pool, {} as SocketIOServer, repo);
  return { controller, repo };
}

const saveRequest = (body: unknown, user: object = student8) =>
  ({ body, user }) as unknown as AuthRequest;

describe('POST /interview/rating', () => {
  it('saves the call under the session student, not ids in the body', async () => {
    const { controller, repo } = controllerWith();
    const { res, out } = fakeRes();
    await controller.saveRating(
      saveRequest({
        candidate_id: 11,
        verdict: 'strong',
        heard: ['Team project experience'],
        student_id: 9,
        group_id: 5,
        class: 77,
      }),
      res
    );
    expect(repo.save).toHaveBeenCalledWith(rater8, {
      candidate_id: 11,
      verdict: 'strong',
      heard: ['Team project experience'],
    });
    expect(out).toEqual({ status: 200, body: { success: true } });
  });

  it('takes a call with no qualifications as none heard', async () => {
    const { controller, repo } = controllerWith();
    const { res } = fakeRes();
    await controller.saveRating(saveRequest({ candidate_id: 11, verdict: 'weak' }), res);
    expect(repo.save).toHaveBeenCalledWith(rater8, {
      candidate_id: 11,
      verdict: 'weak',
      heard: [],
    });
  });

  it.each([
    ['no candidate', { verdict: 'strong' }],
    ['a candidate id as text', { candidate_id: '11', verdict: 'strong' }],
    ['a verdict outside the three', { candidate_id: 11, verdict: 'great' }],
    ['a 1 to 10 score', { candidate_id: 11, verdict: 7 }],
    ['heard that is not a list', { candidate_id: 11, verdict: 'mixed', heard: 'Git' }],
    ['heard with a non-string', { candidate_id: 11, verdict: 'mixed', heard: [3] }],
  ])('answers 400 for %s and saves nothing', async (_label, body) => {
    const { controller, repo } = controllerWith();
    const { res, out } = fakeRes();
    await controller.saveRating(saveRequest(body), res);
    expect(out.status).toBe(400);
    expect(out.body).toEqual({ error: expect.any(String) });
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('refuses a caller with no group', async () => {
    const { controller, repo } = controllerWith();
    const { res, out } = fakeRes();
    await controller.saveRating(
      saveRequest({ candidate_id: 11, verdict: 'strong' }, { id: 1 }),
      res
    );
    expect(out.status).toBe(409);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('answers a failed save with a fixed message, not the database error', async () => {
    const { controller } = controllerWith({
      save: async () => {
        throw new Error("Unknown column 'verdict' in 'field list'");
      },
    });
    const { res, out } = fakeRes();
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    await controller.saveRating(saveRequest({ candidate_id: 11, verdict: 'strong' }), res);
    quiet.mockRestore();
    expect(out.status).toBe(500);
    expect(out.body).toEqual({ error: 'Failed to save your rating' });
  });
});

describe('GET /interview/my-votes', () => {
  it("lists the caller's own calls in their current group", async () => {
    const saved = [{ candidate_id: 11, verdict: 'mixed' as const, heard: [] }];
    const { controller, repo } = controllerWith({ listMine: vi.fn(async () => saved) });
    const { res, out } = fakeRes();
    await controller.getMyVotes({ user: student8 } as unknown as AuthRequest, res);
    expect(repo.listMine).toHaveBeenCalledWith(rater8);
    expect(out.body).toEqual(saved);
  });
});

describe('parseHeard', () => {
  it('drops repeats so a double click does not count a qualification twice', () => {
    expect(parseHeard(['Git', 'Git', 'SQL'])).toEqual(['Git', 'SQL']);
  });

  it('refuses an empty string and an overlong list', () => {
    expect(parseHeard([''])).toBeNull();
    expect(parseHeard(Array.from({ length: 31 }, (_, i) => `q${i}`))).toBeNull();
  });
});

describe('interview ratings repository', () => {
  function withRows(rows: unknown[] = []) {
    const upsert = vi.fn(async () => ({}));
    const findMany = vi.fn(async () => rows);
    const db = { interviewPage: { upsert, findMany } } as unknown as DbClient;
    return { ratings: createInterviewRatingsRepository(db), upsert, findMany };
  }

  it('upserts on the student and candidate, so a re-save replaces the call', async () => {
    const { ratings, upsert } = withRows();
    await ratings.save(rater8, { candidate_id: 11, verdict: 'mixed', heard: ['SQL'] });
    const numbers = { question1: 6, question2: 6, question3: 6, question4: 6 };
    expect(upsert).toHaveBeenCalledWith({
      where: { student_id_candidate_id: { student_id: 8, candidate_id: 11 } },
      create: {
        student_id: 8,
        candidate_id: 11,
        group_id: 3,
        class: 42,
        verdict: 'mixed',
        heard: ['SQL'],
        ...numbers,
      },
      // A student moved between groups keeps one row per candidate; it has to
      // follow them or the new group never sees the call.
      update: { group_id: 3, class: 42, verdict: 'mixed', heard: ['SQL'], ...numbers },
    });
  });

  it('writes the same score to all four numbers, highest for strong', async () => {
    expect(VERDICT_SCORE.strong).toBeGreaterThan(VERDICT_SCORE.mixed);
    expect(VERDICT_SCORE.mixed).toBeGreaterThan(VERDICT_SCORE.weak);
    for (const score of Object.values(VERDICT_SCORE)) {
      // Inside the 1 to 10 range the sliders wrote, so totals compare with old rows.
      expect(score).toBeGreaterThanOrEqual(1);
      expect(score).toBeLessThanOrEqual(10);
    }
  });

  it('retries a save that lost the race for the first insert', async () => {
    const { Prisma } = await import('../src/generated/prisma/client');
    const conflict = new Prisma.PrismaClientKnownRequestError('dup', {
      code: 'P2002',
      clientVersion: 'test',
    });
    const { ratings, upsert } = withRows();
    upsert.mockRejectedValueOnce(conflict);
    await ratings.save(rater8, { candidate_id: 11, verdict: 'strong', heard: [] });
    expect(upsert).toHaveBeenCalledTimes(2);
  });

  it("reads only the student's rows in their current group and class", async () => {
    const { ratings, findMany } = withRows([
      { candidate_id: 11, verdict: 'strong', heard: ['Git'] },
      // A rating from before verdicts existed: numbers only.
      { candidate_id: 12, verdict: null, heard: null },
    ]);
    expect(await ratings.listMine(rater8)).toEqual([
      { candidate_id: 11, verdict: 'strong', heard: ['Git'] },
      { candidate_id: 12, verdict: null, heard: [] },
    ]);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { student_id: 8, group_id: 3, class: 42 } })
    );
  });
});

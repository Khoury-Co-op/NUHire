import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Response } from 'express';
import type { Pool } from 'mysql2';
import {
  CLASS_CODE_ALPHABET,
  CLASS_CODE_LENGTH,
  generateClassCode,
  normalizeClassCode,
} from '../src/config/classCode';
import type { PrismaDb } from '../src/config/database';
import type { ModeratorRepository } from '../src/repository/moderator.repository';
import { ClassCodeController } from '../src/controller/classCode.controller';
import { requireClassModerator } from '../src/middleware/auth.middleware';
import type { AuthRequest } from '../src/models/AuthRequest';
import type { User } from '../src/models/User';
import {
  createClassCodeRepository,
  type ClassCodeRepository,
} from '../src/repository/classCode.repository';

// Students join a class by typing the code their professor shows. These pin the
// code's shape, the one-class-at-a-time confirm, and who may see a code.

// `codes` maps code -> crn, the ClassCodes table as the join lookup sees it.
function fakeRepo(codes: Record<string, number> = {}, codeForClass = 'ABC234') {
  return {
    getOrCreate: vi.fn<ClassCodeRepository['getOrCreate']>(async () => codeForClass),
    replace: vi.fn<ClassCodeRepository['replace']>(async () => 'NEW234'),
    findClass: vi.fn<ClassCodeRepository['findClass']>(async (code) => codes[code] ?? null),
    makeStudent: vi.fn<ClassCodeRepository['makeStudent']>(async () => undefined),
    moveToClass: vi.fn<ClassCodeRepository['moveToClass']>(async () => undefined),
  };
}

// Only the socket helpers still use the pool: the old group's barrier recount
// and the professors' roster refresh.
const socketDb = {
  promise: () => ({ query: async () => [[]] }),
  query: (_sql: string, _params: unknown[], cb: (err: null, rows: unknown[]) => void) =>
    cb(null, [{ admin_email: 'prof@northeastern.edu' }]),
} as unknown as Pool;

// One open tab of the joining student, so the join can be seen moving it.
function fakeIo() {
  const emits: { room: string; event: string; payload: unknown }[] = [];
  const left: string[] = [];
  const tab = {
    data: { user: { email: 's@northeastern.edu', class: 101, group_id: 3 } as Partial<User> },
    leave: (room: string) => left.push(room),
    emit: vi.fn(),
  };
  const io = {
    fetchSockets: async () => [tab],
    to: (room: string) => ({
      emit: (event: string, payload: unknown) => emits.push({ room, event, payload }),
    }),
  };
  return { io, emits, tab, left };
}

function fakeRes() {
  const out: { status: number; body: Record<string, unknown> } = { status: 200, body: {} };
  const res = {
    status(code: number) {
      out.status = code;
      return res;
    },
    json(body: Record<string, unknown>) {
      out.body = body;
      return res;
    },
  };
  return { res: res as unknown as Response, out };
}

const student = (over: Partial<User> = {}): Partial<User> => ({
  id: 7,
  email: 's@northeastern.edu',
  affiliation: 'student',
  class: 101,
  group_id: 3,
  ...over,
});

async function join(
  repo: ReturnType<typeof fakeRepo>,
  user: Partial<User>,
  body: Record<string, unknown>
) {
  const { io, emits, tab, left } = fakeIo();
  const { res, out } = fakeRes();
  await new ClassCodeController(repo, socketDb, io as never).joinClass(
    { user, body } as unknown as AuthRequest,
    res
  );
  return { out, emits, tab, left };
}

const wrote = (repo: ReturnType<typeof fakeRepo>) =>
  repo.makeStudent.mock.calls.length + repo.moveToClass.mock.calls.length;

describe('class code format', () => {
  it('is six characters from the unambiguous alphabet', () => {
    for (let i = 0; i < 200; i++) {
      const code = generateClassCode();
      expect(code).toHaveLength(CLASS_CODE_LENGTH);
      expect([...code].every((ch) => CLASS_CODE_ALPHABET.includes(ch))).toBe(true);
    }
    expect(CLASS_CODE_ALPHABET).not.toMatch(/[0O1IL]/);
  });

  it('normalizes case, and spaces or hyphens anywhere', () => {
    expect(normalizeClassCode('  abc234 ')).toBe('ABC234');
    expect(normalizeClassCode('abc 234')).toBe('ABC234');
    expect(normalizeClassCode('ABC-234')).toBe('ABC234');
  });

  it('rejects anything that cannot be a code', () => {
    for (const bad of ['', 'ABC23', 'ABC2345', 'ABC10O', 'AB C23', 42, null, undefined]) {
      expect(normalizeClassCode(bad)).toBeNull();
    }
  });
});

describe('POST /classes/join', () => {
  it('joins a student with no class yet, ungrouped, and grants the student role', async () => {
    const repo = fakeRepo({ ABC234: 202 });
    const { out, emits } = await join(
      repo,
      student({ affiliation: 'none', class: undefined, group_id: undefined }),
      { code: 'abc234' }
    );
    expect(out.status).toBe(200);
    expect(out.body).toMatchObject({ classId: 202, changed: true });
    expect(repo.moveToClass).toHaveBeenCalledWith(7, 202);
    // The new class's professor hears about it; there was no old group to tell.
    expect(emits).toEqual([
      { room: 'prof@northeastern.edu', event: 'userAdded', payload: undefined },
    ]);
  });

  it('is a no-op for a student already in that class, and keeps their group', async () => {
    const repo = fakeRepo({ ABC234: 101 });
    const { out } = await join(repo, student(), { code: 'ABC234' });
    expect(out.status).toBe(200);
    expect(out.body).toMatchObject({ classId: 101, changed: false });
    expect(wrote(repo)).toBe(0);
  });

  it('grants the student role to someone already in the class without moving them', async () => {
    const repo = fakeRepo({ ABC234: 101 });
    const { out } = await join(repo, student({ affiliation: 'none' }), { code: 'ABC234' });
    expect(out.body).toMatchObject({ changed: false });
    expect(repo.makeStudent).toHaveBeenCalledWith(7);
    expect(repo.moveToClass).not.toHaveBeenCalled();
  });

  it('asks for a confirm before leaving another class, and writes nothing', async () => {
    const repo = fakeRepo({ ABC234: 202 });
    const { out, emits } = await join(repo, student(), { code: 'ABC234' });
    expect(out.status).toBe(409);
    expect(out.body).toMatchObject({ requiresConfirm: true, currentClass: 101 });
    expect(typeof out.body.error).toBe('string');
    expect(wrote(repo)).toBe(0);
    expect(emits).toHaveLength(0);
  });

  it('treats a truthy non-boolean confirm as no confirm', async () => {
    const repo = fakeRepo({ ABC234: 202 });
    const { out } = await join(repo, student(), { code: 'ABC234', confirm: 'yes' });
    expect(out.status).toBe(409);
    expect(wrote(repo)).toBe(0);
  });

  it('with confirm, moves them and tells their old group and both professors', async () => {
    const repo = fakeRepo({ ABC234: 202 });
    const { out, emits } = await join(repo, student(), { code: 'ABC234', confirm: true });
    expect(out.status).toBe(200);
    expect(out.body).toMatchObject({ classId: 202, changed: true });
    expect(repo.moveToClass).toHaveBeenCalledWith(7, 202);
    expect(emits).toContainEqual({
      room: 'group_3_class_101',
      event: 'studentRemovedFromGroup',
      payload: { email: 's@northeastern.edu', groupId: 3, classId: 101 },
    });
    // Both classes' professors refresh their rosters.
    expect(emits.filter((e) => e.event === 'userAdded')).toHaveLength(2);
  });

  it("with confirm, moves the student's open sockets to the new class", async () => {
    const { tab, left } = await join(fakeRepo({ ABC234: 202 }), student(), {
      code: 'ABC234',
      confirm: true,
    });
    // The room check reads this, so the dashboard may join its new room.
    expect(tab.data.user.class).toBe(202);
    expect(tab.data.user.group_id).toBeNull();
    expect(left).toEqual(['group_3_class_101', '3', 'class_101']);
    expect(tab.emit).toHaveBeenCalledWith('classChanged', { classId: 202 });
  });

  it('answers with a fixed message when the move fails, and tells nobody', async () => {
    const repo = fakeRepo({ ABC234: 202 });
    repo.moveToClass.mockRejectedValueOnce(new Error("Table 'Users' is locked"));
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { out, emits } = await join(repo, student(), { code: 'ABC234', confirm: true });
    error.mockRestore();
    expect(out.status).toBe(500);
    expect(out.body.error).not.toMatch(/Users/);
    expect(emits).toHaveLength(0);
  });

  it('rejects a malformed code with a 400 before touching the database', async () => {
    const repo = fakeRepo({ ABC234: 202 });
    const { out } = await join(repo, student(), { code: 'ABC' });
    expect(out.status).toBe(400);
    expect(out.body.error).toMatch(/6-character/);
    expect(repo.findClass).not.toHaveBeenCalled();
  });

  it('rejects an unknown or replaced code with a 404 in the Figma wording', async () => {
    // The class's code was regenerated to XYZ789, so ABC234 no longer matches.
    const repo = fakeRepo({ XYZ789: 202 });
    const { out } = await join(repo, student(), { code: 'ABC234', confirm: true });
    expect(out.status).toBe(404);
    expect(out.body.error).toBe("That code didn't match a class. Check it with your professor.");
    expect(wrote(repo)).toBe(0);
  });

  it('refuses professors', async () => {
    const repo = fakeRepo({ ABC234: 202 });
    const { out } = await join(repo, student({ affiliation: 'admin' }), { code: 'ABC234' });
    expect(out.status).toBe(403);
    expect(repo.findClass).not.toHaveBeenCalled();
  });
});

describe('professor code endpoints', () => {
  async function call(
    repo: ReturnType<typeof fakeRepo>,
    action: 'getClassCode' | 'regenerateClassCode'
  ) {
    const { io } = fakeIo();
    const { res, out } = fakeRes();
    await new ClassCodeController(repo, socketDb, io as never)[action](
      { params: { class_id: '202' } } as unknown as AuthRequest,
      res
    );
    return out;
  }

  it('returns the class code', async () => {
    const repo = fakeRepo();
    expect(await call(repo, 'getClassCode')).toMatchObject({
      body: { classId: 202, code: 'ABC234' },
    });
    expect(repo.getOrCreate).toHaveBeenCalledWith(202);
  });

  it('regenerate returns the new code', async () => {
    const repo = fakeRepo();
    expect(await call(repo, 'regenerateClassCode')).toMatchObject({
      body: { classId: 202, code: 'NEW234' },
    });
    expect(repo.replace).toHaveBeenCalledWith(202);
  });

  it('hides a database error behind a fixed message', async () => {
    const repo = fakeRepo();
    repo.getOrCreate.mockRejectedValueOnce(new Error('ER_SECRET at 10.0.0.5'));
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const out = await call(repo, 'getClassCode');
    error.mockRestore();
    expect(out.status).toBe(500);
    expect(out.body).toEqual({ error: 'Could not load the class code' });
  });

  it('only a professor who teaches the class gets past the route guard', async () => {
    const guard = async (affiliation: string, moderatorRows: unknown[]) => {
      const moderators: ModeratorRepository = { teaches: async () => moderatorRows.length > 0 };
      const { res, out } = fakeRes();
      const next = vi.fn() as unknown as NextFunction;
      const req = {
        isAuthenticated: () => true,
        user: { email: 'prof@northeastern.edu', affiliation },
        params: { class_id: '202' },
      } as unknown as AuthRequest;
      requireClassModerator(moderators)(req, res, next);
      await new Promise((resolve) => setImmediate(resolve));
      return { next, out };
    };
    expect((await guard('admin', [{ 1: 1 }])).next).toHaveBeenCalled();
    const otherProf = await guard('admin', []);
    expect(otherProf.next).not.toHaveBeenCalled();
    expect(otherProf.out.status).toBe(403);
    const aStudent = await guard('student', [{ 1: 1 }]);
    expect(aStudent.next).not.toHaveBeenCalled();
    expect(aStudent.out.status).toBe(403);
  });
});

// The repository against a fake Prisma client: what it writes, and how it handles
// a code that is already taken. `npm run races` runs the same writes for real.
describe('createClassCodeRepository', () => {
  function fakePrisma(stored: Record<number, string> = {}) {
    const ops: string[] = [];
    const classCodes = {
      findUnique: vi.fn(async ({ where }: { where: { crn?: number; code?: string } }) => {
        if (where.crn !== undefined) {
          return stored[where.crn] ? { code: stored[where.crn] } : null;
        }
        const crn = Object.keys(stored).find((k) => stored[Number(k)] === where.code);
        return crn ? { crn: Number(crn) } : null;
      }),
      createMany: vi.fn(async () => ({ count: 1 })),
      upsert: vi.fn(async () => ({})),
    };
    const tx = {
      groupConfirmations: { deleteMany: vi.fn(async () => ops.push('delete confirmations')) },
      step_Completion: { deleteMany: vi.fn(async () => ops.push('delete completions')) },
      users: {
        updateMany: vi.fn(async () => ops.push('restamp if present')),
        update: vi.fn(async () => ops.push('move')),
      },
    };
    const db = {
      classCodes,
      users: { update: vi.fn(async () => ({})) },
      $transaction: async (work: (t: typeof tx) => Promise<void>) => work(tx),
    };
    return { db: db as unknown as PrismaDb, classCodes, tx, ops };
  }

  it('returns an existing code without writing', async () => {
    const { db, classCodes } = fakePrisma({ 202: 'ABC234' });
    expect(await createClassCodeRepository(db).getOrCreate(202)).toBe('ABC234');
    expect(classCodes.createMany).not.toHaveBeenCalled();
  });

  it('makes a code the first time, and tries another when one is taken', async () => {
    const { db, classCodes } = fakePrisma();
    // The first insert is skipped (code already held by another class).
    classCodes.createMany.mockResolvedValueOnce({ count: 0 });
    const code = await createClassCodeRepository(db).getOrCreate(202);
    expect(normalizeClassCode(code)).toBe(code);
    expect(classCodes.createMany).toHaveBeenCalledTimes(2);
  });

  it('shows the code another request just made, rather than a second one', async () => {
    const stored: Record<number, string> = {};
    const { db, classCodes } = fakePrisma(stored);
    classCodes.createMany.mockImplementationOnce(async () => {
      stored[202] = 'WON234';
      return { count: 0 };
    });
    expect(await createClassCodeRepository(db).getOrCreate(202)).toBe('WON234');
  });

  it('replace writes a fresh code over the class row', async () => {
    const { db, classCodes } = fakePrisma({ 202: 'ABC234' });
    const code = await createClassCodeRepository(db).replace(202);
    expect(code).not.toBe('ABC234');
    expect(classCodes.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { crn: 202 }, update: expect.objectContaining({ code }) })
    );
  });

  it('moves a user in one transaction, clearing their old gate rows and keeping their work', async () => {
    const { db, tx, ops } = fakePrisma();
    await createClassCodeRepository(db).moveToClass(7, 202);
    expect(ops).toEqual([
      'delete confirmations',
      'delete completions',
      'restamp if present',
      'move',
    ]);
    expect(tx.groupConfirmations.deleteMany).toHaveBeenCalledWith({ where: { student_id: 7 } });
    expect(tx.step_Completion.deleteMany).toHaveBeenCalledWith({ where: { student_id: 7 } });
    // Only someone already present is restamped; a student never seen stays unseen.
    expect(tx.users.updateMany).toHaveBeenCalledWith({
      where: { id: 7, present_at: { not: null } },
      data: { present_at: expect.any(Date) },
    });
    expect(tx.users.update).toHaveBeenCalledWith({
      where: { id: 7 },
      data: { class: 202, group_id: null, affiliation: 'student' },
    });
  });
});

import { describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';
import type { Pool } from 'mysql2';
import type { Server as SocketIOServer } from 'socket.io';
import type { PrismaDb } from '../src/config/database';
import { Prisma } from '../src/generated/prisma/client';
import { StepResetController } from '../src/controller/stepReset.controller';
import type { AuthRequest } from '../src/models/AuthRequest';
import type { StepResetPreview } from '../src/models/StepReset';
import {
  createStepResetRepository,
  type StepResetRepository,
} from '../src/repository/stepReset.repository';
import stepResetRoutes from '../src/routes/stepReset.routes';

// A professor resets one step for one group: only that step's rows go, the
// request must carry `confirm: true`, and the group's room is told.

const PREVIEW: StepResetPreview = {
  step: 'interview',
  currentStep: 'interview',
  counts: { 'interview ratings': 8 },
  offerStatus: null,
};

function fakeRepo() {
  return {
    preview: vi.fn<StepResetRepository['preview']>(async () => PREVIEW),
    reset: vi.fn<StepResetRepository['reset']>(async () => ({
      status: 'reset' as const,
      erased: { 'interview ratings': 8 },
    })),
  };
}

function fakeIo() {
  const emit = vi.fn();
  const to = vi.fn(() => ({ emit }));
  return { io: { to } as unknown as SocketIOServer, to, emit };
}

function fakeReq(params: Record<string, string>, body?: object) {
  return {
    params: { classId: '101', groupId: '3', step: 'interview', ...params },
    body,
    user: { email: 'prof@northeastern.edu' },
  } as unknown as AuthRequest;
}

function fakeRes() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res as unknown as Response & {
    status: ReturnType<typeof vi.fn>;
    json: ReturnType<typeof vi.fn>;
  };
}

describe('StepResetController.reset', () => {
  it('resets the step, tells the group room where to go, and reports what was erased', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const repo = fakeRepo();
    const { io, to, emit } = fakeIo();
    const res = fakeRes();
    await new StepResetController(repo, io).reset(fakeReq({}, { confirm: true }), res);
    expect(repo.reset).toHaveBeenCalledWith({ groupId: 3, classId: 101 }, 'interview');
    expect(to).toHaveBeenCalledWith('group_3_class_101');
    expect(emit).toHaveBeenCalledWith('stepReset', {
      step: 'interview',
      targetPage: '/interview-stage',
    });
    expect(res.json).toHaveBeenCalledWith({
      message: 'Step reset',
      step: 'interview',
      erased: { 'interview ratings': 8 },
    });
  });

  it.each([undefined, {}, { confirm: 'true' }, { confirm: 1 }])(
    'erases nothing without confirm: true (body %j)',
    async (body) => {
      const repo = fakeRepo();
      const { io, emit } = fakeIo();
      const res = fakeRes();
      await new StepResetController(repo, io).reset(fakeReq({}, body), res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(repo.reset).not.toHaveBeenCalled();
      expect(emit).not.toHaveBeenCalled();
    }
  );

  it.each([
    [{ step: 'job_description' }],
    [{ step: 'employer' }],
    [{ step: 'bogus' }],
    [{ groupId: 'x' }],
    [{ groupId: '0' }],
  ])('answers 400 for %j', async (params) => {
    const repo = fakeRepo();
    const res = fakeRes();
    await new StepResetController(repo, fakeIo().io).reset(fakeReq(params, { confirm: true }), res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(repo.reset).not.toHaveBeenCalled();
  });

  it('answers 409 with where the group is when the step is not its current one', async () => {
    const repo = fakeRepo();
    repo.reset.mockResolvedValueOnce({ status: 'not-current', currentStep: 'res_2' });
    const { io, emit } = fakeIo();
    const res = fakeRes();
    await new StepResetController(repo, io).reset(fakeReq({}, { confirm: true }), res);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      error: 'The group is at res_2; only its current step can be reset',
    });
    expect(emit).not.toHaveBeenCalled();
  });

  it('hides a database error behind a fixed message and tells nobody', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const repo = fakeRepo();
    repo.reset.mockRejectedValueOnce(new Error('ER_SECRET at 10.0.0.5'));
    const { io, emit } = fakeIo();
    const res = fakeRes();
    await new StepResetController(repo, io).reset(fakeReq({}, { confirm: true }), res);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: 'Failed to reset the step' });
    expect(emit).not.toHaveBeenCalled();
  });
});

describe('StepResetController.preview', () => {
  it('returns what the reset would erase', async () => {
    const repo = fakeRepo();
    const res = fakeRes();
    await new StepResetController(repo, fakeIo().io).preview(fakeReq({}), res);
    expect(repo.preview).toHaveBeenCalledWith({ groupId: 3, classId: 101 }, 'interview');
    expect(res.json).toHaveBeenCalledWith(PREVIEW);
  });
});

// A Prisma stand-in: every model method is a spy, and $transaction runs its
// callback on the same object.
function fakePrisma(progressSteps: string[]) {
  const model = () => ({
    count: vi.fn(async () => 2),
    deleteMany: vi.fn(async () => ({ count: 2 })),
    updateMany: vi.fn(async () => ({ count: 2 })),
    findMany: vi.fn(async () => []),
    findFirst: vi.fn(async () => null),
  });
  const db = {
    progress: {
      ...model(),
      findMany: vi.fn(async () => progressSteps.map((step) => ({ step }))),
    },
    step_Completion: model(),
    resume: model(),
    groupConfirmations: model(),
    interviewPage: model(),
    interview_Status: model(),
    interviewPopup: model(),
    offers: model(),
    group_Vote_Round: model(),
    $transaction: vi.fn(),
  };
  db.$transaction.mockImplementation((fn: (tx: typeof db) => unknown) => fn(db));
  return db;
}

const GROUP = { groupId: 3, classId: 101 };
const WORK_MODELS = [
  'resume',
  'groupConfirmations',
  'interviewPage',
  'interview_Status',
  'interviewPopup',
  'offers',
  'group_Vote_Round',
] as const;

describe('createStepResetRepository.reset', () => {
  it("erases the interview's rows and the offer a member past it made, scoped to the group", async () => {
    const db = fakePrisma(['interview', 'interview', 'offer']);
    const result = await createStepResetRepository(db as unknown as PrismaDb).reset(
      GROUP,
      'interview'
    );
    expect(result).toEqual({
      status: 'reset',
      erased: {
        'interview ratings': 2,
        'interview progress': 2,
        'curveball interview results': 2,
        offers: 2,
        'final pick vote rounds': 2,
      },
    });
    expect(db.interviewPage.deleteMany).toHaveBeenCalledWith({
      where: { group_id: 3, class: 101 },
    });
    expect(db.interview_Status.deleteMany).toHaveBeenCalledWith({
      where: { group_id: '3', class: 101 },
    });
    expect(db.interviewPopup.deleteMany).toHaveBeenCalledOnce();
    // The member at offer comes back to interview, so the offer goes too, or it
    // would lock the group out when it gets back to offer.
    expect(db.offers.deleteMany).toHaveBeenCalledWith({ where: { group_id: 3, class_id: 101 } });
    expect(db.group_Vote_Round.deleteMany).toHaveBeenCalledExactlyOnceWith({
      where: { group_id: 3, class: 101, kind: 'final_pick' },
    });
    expect(db.interviewPage.count).not.toHaveBeenCalled();
    for (const name of ['resume', 'groupConfirmations'] as const) {
      expect(db[name].deleteMany).not.toHaveBeenCalled();
      expect(db[name].updateMany).not.toHaveBeenCalled();
    }
  });

  it('brings members past the step back to it and clears completions from the step on', async () => {
    const db = fakePrisma(['interview', 'offer']);
    await createStepResetRepository(db as unknown as PrismaDb).reset(GROUP, 'interview');
    expect(db.progress.updateMany).toHaveBeenCalledWith({
      where: { crn: 101, group_id: 3, step: { in: ['offer', 'employer'] } },
      data: { step: 'interview' },
    });
    expect(db.step_Completion.deleteMany).toHaveBeenCalledWith({
      where: { group_id: 3, class: 101, step: { in: ['interview', 'offer', 'employer'] } },
    });
  });

  it('unticks the shortlist and drops its vote for res_2 but keeps the solo votes under it', async () => {
    const db = fakePrisma(['res_2']);
    await createStepResetRepository(db as unknown as PrismaDb).reset(GROUP, 'res_2');
    expect(db.resume.updateMany).toHaveBeenCalledWith({
      where: { group_id: 3, class: 101, checked: true },
      data: { checked: false },
    });
    expect(db.resume.deleteMany).not.toHaveBeenCalled();
    expect(db.groupConfirmations.deleteMany).toHaveBeenCalledOnce();
    // A decided shortlist vote is what interviews read, so it has to go for the
    // group to vote again.
    expect(db.group_Vote_Round.deleteMany).toHaveBeenCalledWith({
      where: { group_id: 3, class: 101, kind: 'resume_review' },
    });
  });

  it('runs the whole reset again when it loses a deadlock', async () => {
    const db = fakePrisma(['interview']);
    const deadlock = new Prisma.PrismaClientKnownRequestError('fake P2034', {
      code: 'P2034',
      clientVersion: 'test',
    });
    const run = (fn: (tx: typeof db) => unknown) => fn(db);
    db.$transaction.mockRejectedValueOnce(deadlock).mockImplementationOnce(run);
    const result = await createStepResetRepository(db as unknown as PrismaDb).reset(
      GROUP,
      'interview'
    );
    expect(result.status).toBe('reset');
    expect(db.$transaction).toHaveBeenCalledTimes(2);
  });

  it('refuses a step that is not the current one and writes nothing', async () => {
    const db = fakePrisma(['none', 'res_2', 'interview']);
    const result = await createStepResetRepository(db as unknown as PrismaDb).reset(
      GROUP,
      'interview'
    );
    expect(result).toEqual({ status: 'not-current', currentStep: 'res_2' });
    for (const name of WORK_MODELS) {
      expect(db[name].deleteMany).not.toHaveBeenCalled();
      expect(db[name].updateMany).not.toHaveBeenCalled();
    }
    expect(db.progress.updateMany).not.toHaveBeenCalled();
    expect(db.step_Completion.deleteMany).not.toHaveBeenCalled();
  });

  it('refuses a group with no students, which has no current step', async () => {
    const db = fakePrisma([]);
    const result = await createStepResetRepository(db as unknown as PrismaDb).reset(
      GROUP,
      'interview'
    );
    expect(result).toEqual({ status: 'not-current', currentStep: 'none' });
    expect(db.interviewPage.deleteMany).not.toHaveBeenCalled();
  });
});

describe('createStepResetRepository.preview', () => {
  it("counts each kind of row the step would erase, with the group's step and offer", async () => {
    const db = fakePrisma(['interview', 'offer']);
    db.offers.findFirst.mockResolvedValueOnce({ status: 'accepted' } as never);
    const preview = await createStepResetRepository(db as unknown as PrismaDb).preview(
      GROUP,
      'interview'
    );
    expect(preview).toEqual({
      step: 'interview',
      currentStep: 'interview',
      counts: {
        'interview ratings': 2,
        'interview progress': 2,
        'curveball interview results': 2,
        offers: 2,
        'final pick vote rounds': 2,
      },
      offerStatus: 'accepted',
    });
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(db.interviewPage.deleteMany).not.toHaveBeenCalled();
  });
});

describe('step reset routes', () => {
  it.each([
    ['GET', '/101/3/interview'],
    ['POST', '/101/3/interview'],
  ])('%s %s refuses a professor who does not teach the class', async (method, url) => {
    const query = vi.fn(async () => [[]]);
    const db = { promise: () => ({ query }) } as unknown as Pool;
    const prisma = fakePrisma(['interview']);
    const router = stepResetRoutes(db, prisma as unknown as PrismaDb, fakeIo().io);
    const res = { status: vi.fn(), json: vi.fn() };
    res.status.mockReturnValue(res);
    await new Promise<void>((resolve) => {
      res.json.mockImplementation(() => resolve());
      router.handle(
        {
          method,
          url,
          headers: {},
          body: { confirm: true },
          isAuthenticated: () => true,
          user: { email: 'prof@northeastern.edu', affiliation: 'admin' },
        } as never,
        res as unknown as Response,
        () => resolve()
      );
    });
    expect(res.status).toHaveBeenCalledWith(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.progress.findMany).not.toHaveBeenCalled();
  });
});

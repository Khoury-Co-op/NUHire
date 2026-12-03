import { describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';
import type { Server as SocketIOServer } from 'socket.io';
import { OfferGateController } from '../src/controller/offerGate.controller';
import type { AuthRequest } from '../src/models/AuthRequest';
import type { OfferGateRelease, OfferGateRepository } from '../src/repository/offerGate.repository';

// The teacher's override for make offer's "everyone confirms" gate. It must
// only act on a group that is actually at make offer, and tell only that
// group's room.

function fakeRepo(outcome: OfferGateRelease | Error = { result: 'released' }) {
  return {
    release: vi.fn<OfferGateRepository['release']>(async () => {
      if (outcome instanceof Error) throw outcome;
      return outcome;
    }),
  };
}

function fakeIo() {
  const emit = vi.fn();
  const to = vi.fn(() => ({ emit }));
  return { io: { to } as unknown as SocketIOServer, to, emit };
}

function fakeRes() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res as unknown as Response & {
    status: ReturnType<typeof vi.fn>;
    json: ReturnType<typeof vi.fn>;
  };
}

const request = (body: Record<string, unknown>) =>
  ({ body, user: { email: 'prof@x.edu' } }) as unknown as AuthRequest;

async function release(body: Record<string, unknown>, outcome?: OfferGateRelease | Error) {
  const repo = fakeRepo(outcome);
  const { io, to, emit } = fakeIo();
  const res = fakeRes();
  await new OfferGateController(repo, io).release(request(body), res);
  return { repo, to, emit, res };
}

describe('release-offer-gate', () => {
  it("releases that group in that class and tells only the group's room", async () => {
    const { repo, to, emit, res } = await release({ class_id: '42', group_id: '3' });

    expect(repo.release).toHaveBeenCalledWith({ groupId: 3, classId: 42 });
    expect(to).toHaveBeenCalledWith('group_3_class_42');
    expect(emit).toHaveBeenCalledWith('offerGateReleased', { groupId: 3, classId: 42 });
    expect(res.status).not.toHaveBeenCalled();
  });

  it('refuses a group that is not at make offer, and tells nobody', async () => {
    const { to, res } = await release(
      { class_id: 42, group_id: 3 },
      { result: 'wrongStep', currentStep: 'interview' }
    );

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ current_step: 'interview' }));
    expect(to).not.toHaveBeenCalled();
  });

  it('answers 404 for a group with nobody on its roster', async () => {
    const { to, res } = await release({ class_id: 42, group_id: 3 }, { result: 'noRoster' });

    expect(res.status).toHaveBeenCalledWith(404);
    expect(to).not.toHaveBeenCalled();
  });

  it.each([
    ['no group', { class_id: 42 }],
    ['no class', { group_id: 3 }],
    ['a class that is not a number', { class_id: 'abc', group_id: 3 }],
  ])('answers 400 without touching the database for %s', async (_, body) => {
    const { repo, res } = await release(body);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(repo.release).not.toHaveBeenCalled();
  });

  it('answers with a fixed message, not the database error', async () => {
    const { to, res } = await release(
      { class_id: 42, group_id: 3 },
      new Error("Table 'Step_Completion' is locked")
    );

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: 'Failed to release the offer gate' });
    expect(to).not.toHaveBeenCalled();
  });
});

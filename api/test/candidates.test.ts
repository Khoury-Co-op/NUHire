import { describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';
import { CandidateController } from '../src/controller/candidate.controller';
import type { AuthRequest } from '../src/models/AuthRequest';
import type { CandidateRepository } from '../src/repository/candidate.repository';

// The candidate lookups behind the offer page, the interview cards and the
// professor's offer list. The shortlist endpoints are in shortlist.test.ts.

const ADA = { id: 7, resume_id: 3, interview: 'ada.mp4', f_name: 'Ada', l_name: 'Lovelace' };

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

function controllerWith(repo: Partial<CandidateRepository>) {
  const candidates = {
    listed: vi.fn(),
    votedOnInClass: vi.fn(),
    byResumeId: vi.fn(),
    withFile: vi.fn(),
    ...repo,
  } as CandidateRepository;
  const shortlistOf = vi.fn();
  return { controller: new CandidateController(candidates, shortlistOf), candidates };
}

const request = (params: object) => ({ user: {}, params }) as unknown as AuthRequest;

describe('GET /candidates/by-class', () => {
  it("lists the class's candidates with the class id as a number", async () => {
    const listing = [{ id: 3, f_name: 'Ada', l_name: 'Lovelace', resume_id: 3, title: 'CV' }];
    const { controller, candidates } = controllerWith({
      votedOnInClass: vi.fn(async () => listing),
    });
    const { res, out } = fakeRes();

    await controller.getCandidatesByClass(request({ classId: '9001' }), res);

    expect(candidates.votedOnInClass).toHaveBeenCalledWith(9001);
    expect(out).toEqual({ status: 200, body: listing });
  });

  it('answers 400 for a class id that is not a number, without reading', async () => {
    const { controller, candidates } = controllerWith({});
    const { res, out } = fakeRes();

    await controller.getCandidatesByClass(request({ classId: '9001x' }), res);

    expect(out.status).toBe(400);
    expect(candidates.votedOnInClass).not.toHaveBeenCalled();
  });

  it('answers with a fixed message when the read fails', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { controller } = controllerWith({
      votedOnInClass: vi.fn(async () => {
        throw new Error("Unknown column 'u.class'");
      }),
    });
    const { res, out } = fakeRes();

    await controller.getCandidatesByClass(request({ classId: '9001' }), res);

    expect(out).toEqual({ status: 500, body: { error: 'Failed to fetch candidates' } });
    logged.mockRestore();
  });
});

describe.each([
  ['GET /candidates/resume', 'getCandidateByResumeNumber', 'byResumeId'],
  ['GET /candidates/resume-with-file', 'getCandidateByResumeNumberWithFile', 'withFile'],
] as const)('%s', (_, handler, method) => {
  it('answers with the candidate for the resume', async () => {
    const { controller, candidates } = controllerWith({ [method]: vi.fn(async () => ADA) });
    const { res, out } = fakeRes();

    await controller[handler](request({ resume_number: '3' }), res);

    expect(candidates[method]).toHaveBeenCalledWith(3);
    expect(out).toEqual({ status: 200, body: ADA });
  });

  it('answers 404 for a resume with no candidate', async () => {
    const { controller } = controllerWith({ [method]: vi.fn(async () => null) });
    const { res, out } = fakeRes();

    await controller[handler](request({ resume_number: '99' }), res);

    expect(out).toEqual({ status: 404, body: { error: 'Candidate not found' } });
  });

  it('answers 400 for a resume number that is not a number, without reading', async () => {
    const { controller, candidates } = controllerWith({});
    const { res, out } = fakeRes();

    await controller[handler](request({ resume_number: 'abc' }), res);

    expect(out.status).toBe(400);
    expect(candidates[method]).not.toHaveBeenCalled();
  });

  it('answers with a fixed message when the read fails', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { controller } = controllerWith({
      [method]: vi.fn(async () => {
        throw new Error("Table 'Candidates' doesn't exist");
      }),
    });
    const { res, out } = fakeRes();

    await controller[handler](request({ resume_number: '3' }), res);

    expect(out).toEqual({ status: 500, body: { error: 'Failed to fetch candidate' } });
    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });
});

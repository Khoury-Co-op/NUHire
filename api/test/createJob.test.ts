import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Pool } from 'mysql2';
import type { Response } from 'express';
import type { Server as SocketIOServer } from 'socket.io';
import { JobController } from '../src/controller/job.controller';
import type { AuthRequest } from '../src/models/AuthRequest';

vi.mock('../src/config/pdfText', () => ({ extractPdfText: async () => 'text' }));

// job_descriptions has UNIQUE (title, class_id). A second job with a used title
// used to answer 500, which the upload page read as success.

function createJob(insertError: { code: string } | null) {
  const db = {
    query: (_sql: string, _values: unknown[], cb: (err: unknown) => void) => cb(insertError),
  } as unknown as Pool;

  const sent: { status: number; body: Record<string, unknown> } = { status: 200, body: {} };
  const res = {
    status: (code: number) => {
      sent.status = code;
      return res;
    },
    json: (body: Record<string, unknown>) => {
      sent.body = body;
      return res;
    },
  } as unknown as Response;

  const body = { title: 'Data Analyst', filePath: 'uploads/jd.pdf', class_id: 9001 };
  const controller = new JobController(db, {} as SocketIOServer, {});
  return controller.createJob({ body } as AuthRequest, res).then(() => sent);
}

describe('creating a job', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('refuses a title the class already uses, naming it', async () => {
    const sent = await createJob({ code: 'ER_DUP_ENTRY' });
    expect(sent.status).toBe(409);
    expect(sent.body.error).toContain('"Data Analyst"');
  });

  it('still answers 500 for any other database error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const sent = await createJob({ code: 'ER_LOCK_DEADLOCK' });
    expect(sent.status).toBe(500);
  });

  it('succeeds for a new title', async () => {
    const sent = await createJob(null);
    expect(sent.status).toBe(200);
    expect(sent.body.message).toMatch(/added successfully/);
  });
});

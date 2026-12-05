import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadClassScreening, retryFailedScreens } from './useClassScreening';

const JOB = {
  job_id: 7,
  title: 'Carbonite',
  keywords: ['C#'],
  groups: [1, 2],
  counts: { pending: 1, done: 2, failed: 0, refused: 0, total: 3 },
  results: [],
};

const answer = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('loadClassScreening', () => {
  it("loads a class's jobs, with the session cookie", async () => {
    const send = answer(200, [JOB]);
    vi.stubGlobal('fetch', send);
    expect(await loadClassScreening('101')).toEqual({ jobs: [JOB], error: null });
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/screening\/class\/101$/);
    expect(init.credentials).toBe('include');
  });

  it('calls a 401 or 403 forbidden, and anything else failed', async () => {
    vi.stubGlobal('fetch', answer(403, { error: 'Forbidden: not your class' }));
    expect(await loadClassScreening('101')).toEqual({ jobs: null, error: 'forbidden' });
    vi.stubGlobal('fetch', answer(500, { error: 'x' }));
    expect(await loadClassScreening('101')).toEqual({ jobs: null, error: 'failed' });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      })
    );
    expect(await loadClassScreening('101')).toEqual({ jobs: null, error: 'failed' });
  });
});

describe('retryFailedScreens', () => {
  it('posts the retry and says how many were queued, or null when it failed', async () => {
    const send = answer(200, { job_id: 7, requeued: 3 });
    vi.stubGlobal('fetch', send);
    expect(await retryFailedScreens('101', 7)).toBe(3);
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/screening\/class\/101\/jobs\/7\/retry$/);
    expect(init).toMatchObject({ method: 'POST', credentials: 'include' });

    vi.stubGlobal('fetch', answer(404, { error: 'No such job in this class' }));
    expect(await retryFailedScreens('101', 99)).toBeNull();
  });
});

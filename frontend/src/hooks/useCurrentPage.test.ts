import { afterEach, describe, expect, it, vi } from 'vitest';
import { postCurrentPage } from './useCurrentPage';

// Six student pages each carried their own copy of this write, and four of
// them marked the page recorded even when the server answered 500.

const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
  vi.restoreAllMocks();
});

describe('postCurrentPage', () => {
  it('posts the page and the student email with credentials', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await postCurrentPage('a@example.test', 'jobdes');

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/users\/update-currentpage$/);
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('include');
    expect(JSON.parse(init.body as string)).toEqual({
      page: 'jobdes',
      user_email: 'a@example.test',
    });
  });

  it('rejects on an error status so the page is not marked recorded', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500 }))
    );

    await expect(postCurrentPage('a@example.test', 'jobdes')).rejects.toThrow('500');
  });
});

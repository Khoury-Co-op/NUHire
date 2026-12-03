import { afterEach, describe, expect, it, vi } from 'vitest';
import { reassignStudent } from './reassignStudent';

const respond = (status: number, body: unknown) =>
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(body), { status }));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('reassignStudent', () => {
  it('resolves to null once the student is moved', async () => {
    const fetchMock = respond(200, { message: 'ok' });
    await expect(reassignStudent('a@northeastern.edu', 3, '9001')).resolves.toBeNull();
    expect(JSON.parse(fetchMock.mock.calls[0][1]!.body as string)).toEqual({
      email: 'a@northeastern.edu',
      new_group_id: 3,
      class_id: '9001',
    });
  });

  it("passes on the server's own reason", async () => {
    respond(404, { error: 'Student not found in this class' });
    await expect(reassignStudent('a@northeastern.edu', 3, '9001')).resolves.toBe(
      'Student not found in this class'
    );
  });

  it('says the server could not be reached when the request never lands', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(reassignStudent('a@northeastern.edu', 3, '9001')).resolves.toMatch(
      /could not be reached/
    );
  });
});

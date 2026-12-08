import { afterEach, describe, expect, it, vi } from 'vitest';
import { joinClassRequest } from './useJoinClass';

// A student types the code their professor shows them to move into that class
// (POST /classes/join, OAS-365). The dashboard shows whatever the API says.

function replyWith(status: number, body: unknown) {
  const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe('joinClassRequest', () => {
  it('reports the class the student joined', async () => {
    replyWith(200, { message: 'You joined the class.', classId: 9001, changed: true });

    expect(await joinClassRequest('ABC-123', false)).toEqual({ kind: 'joined' });
  });

  it("shows the API's message for a code that matches no class", async () => {
    replyWith(404, { error: "That code didn't match a class. Check it with your professor." });

    expect(await joinClassRequest('ZZZ-999', false)).toEqual({
      kind: 'error',
      message: "That code didn't match a class. Check it with your professor.",
    });
  });

  it('asks the student to confirm before leaving the class they are in', async () => {
    const message =
      'You are in class 1234. Joining this class removes you from that class and from your group.';
    replyWith(409, { error: message, requiresConfirm: true, currentClass: 1234 });

    expect(await joinClassRequest('ABC-123', false)).toEqual({ kind: 'confirm', message });
  });

  it('sends the confirmation when the student agrees', async () => {
    const fetchMock = replyWith(200, { classId: 9001, changed: true });

    await joinClassRequest('ABC-123', true);

    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      code: 'ABC-123',
      confirm: true,
    });
  });

  it('says so when the API cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      })
    );

    expect(await joinClassRequest('ABC-123', false)).toEqual({
      kind: 'error',
      message: 'Could not join the class. Try again.',
    });
  });

  it('says so when the reply is not the API (a proxy error page)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>Bad Gateway</html>', { status: 502 }))
    );

    expect(await joinClassRequest('ABC-123', false)).toEqual({
      kind: 'error',
      message: 'Could not join the class. Try again.',
    });
  });
});

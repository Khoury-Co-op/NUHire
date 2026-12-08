import { describe, expect, it, vi } from 'vitest';
import { watchGroupChanges } from './useGroupChange';
import { sameUser } from '@/app/components/AuthContext';
import type { User } from '@/types';

// A student moved mid-class kept seeing their old group until they reloaded
// (OAS-407). The page now re-reads the user when the server says they moved,
// and on every reconnect, since a move while the socket was down sent its
// event nowhere.

type Handler = (...args: unknown[]) => void;

function fakeSocket() {
  const handlers = new Map<string, Set<Handler>>();
  const manager = new Map<string, Set<Handler>>();
  const add = (map: Map<string, Set<Handler>>) => (event: string, fn: Handler) => {
    if (!map.has(event)) map.set(event, new Set());
    map.get(event)!.add(fn);
  };
  const remove = (map: Map<string, Set<Handler>>) => (event: string, fn: Handler) => {
    map.get(event)?.delete(fn);
  };
  const socket = {
    on: add(handlers),
    off: remove(handlers),
    io: { on: add(manager), off: remove(manager) },
  };
  return {
    socket: socket as unknown as Parameters<typeof watchGroupChanges>[0],
    fire: (event: string, ...args: unknown[]) => handlers.get(event)?.forEach((fn) => fn(...args)),
    fireManager: (event: string) => manager.get(event)?.forEach((fn) => fn()),
    count: () =>
      [...handlers.values(), ...manager.values()].reduce((total, set) => total + set.size, 0),
  };
}

describe('watchGroupChanges', () => {
  it('passes a groupChanged event on', () => {
    const fake = fakeSocket();
    const onMoved = vi.fn();
    watchGroupChanges(fake.socket, onMoved, vi.fn());

    fake.fire('groupChanged', { groupId: 5, classId: 9001 });

    expect(onMoved).toHaveBeenCalledWith({ groupId: 5, classId: 9001 });
  });

  it('re-reads on a reconnect, not on the first connect', () => {
    const fake = fakeSocket();
    const onReconnect = vi.fn();
    watchGroupChanges(fake.socket, vi.fn(), onReconnect);

    // The first connect: the page has just read the user, nothing to catch up.
    fake.fire('connect');
    expect(onReconnect).not.toHaveBeenCalled();

    fake.fireManager('reconnect');
    expect(onReconnect).toHaveBeenCalledTimes(1);
  });

  // A student who joins another class by code (OAS-408) gets classChanged on
  // every open tab. It is not a group move, so it re-reads without the notice.
  it('re-reads on classChanged without reporting a group move', () => {
    const fake = fakeSocket();
    const onMoved = vi.fn();
    const reread = vi.fn();
    watchGroupChanges(fake.socket, onMoved, reread);

    fake.fire('classChanged', { classId: 1234 });

    expect(reread).toHaveBeenCalledTimes(1);
    expect(onMoved).not.toHaveBeenCalled();
  });

  it('removes every listener when the page lets go', () => {
    const fake = fakeSocket();
    const stop = watchGroupChanges(fake.socket, vi.fn(), vi.fn());
    expect(fake.count()).toBe(3);

    stop();

    expect(fake.count()).toBe(0);
  });
});

describe('sameUser', () => {
  const user = { id: 9, email: 'ada@x.edu', group_id: 2, class: 9001 } as unknown as User;

  it('treats a re-read with nothing new as the same user', () => {
    expect(sameUser(user, { ...user })).toBe(true);
  });

  it('sees a move to another group as a change', () => {
    expect(sameUser(user, { ...user, group_id: 5 })).toBe(false);
  });

  it('sees logging in and out as a change', () => {
    expect(sameUser(null, user)).toBe(false);
    expect(sameUser(user, null)).toBe(false);
  });
});

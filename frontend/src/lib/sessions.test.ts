import { describe, expect, it } from 'vitest';
import { afterPoll, liveSession, pastSessions } from './sessions';
import type { ClassSession } from '@/types';

// The professor dashboard shows each class's live state and every class's
// ended sessions from the same per-class lists, fetched again on a timer.

const session = (
  id: number,
  classId: number,
  status: ClassSession['status'],
  startedAt: string
): ClassSession => ({
  id,
  classId,
  status,
  mode: 'instructor',
  startedAt,
  endedAt: status === 'ended' ? startedAt : null,
  resultsReleasedAt: null,
});

const live = session(3, 9001, 'live', '2026-12-04T15:00:00.000Z');
const ended = session(2, 9001, 'ended', '2026-12-04T14:00:00.000Z');
const older = session(1, 9002, 'ended', '2026-12-03T14:00:00.000Z');
const newer = session(4, 9002, 'ended', '2026-12-04T14:30:00.000Z');

describe('liveSession', () => {
  it('finds the live session, and none in an idle or unknown class', () => {
    expect(liveSession([live, ended])).toBe(live);
    expect(liveSession([ended])).toBeUndefined();
    expect(liveSession(undefined)).toBeUndefined();
    expect(liveSession(null)).toBeUndefined();
  });
});

describe('pastSessions', () => {
  it('merges every class, ended only, newest first', () => {
    expect(
      pastSessions([
        [live, ended],
        [newer, older],
      ])
    ).toEqual([newer, ended, older]);
  });

  it('is empty for no classes or no ended sessions', () => {
    expect(pastSessions([])).toEqual([]);
    expect(pastSessions([[live]])).toEqual([]);
  });

  it('waits for every class, and fails if one failed, rather than show a subset', () => {
    expect(pastSessions([[ended], undefined])).toBeUndefined();
    expect(pastSessions([[ended], null])).toBeNull();
  });
});

describe('afterPoll', () => {
  it('takes each answer, and keeps the last one where a poll failed', () => {
    const last = new Map([
      [9001, [ended]],
      [9002, [older]],
    ]);
    expect(afterPoll(last, [9001, 9002], [[live, ended], null])).toEqual(
      new Map([
        [9001, [live, ended]],
        [9002, [older]],
      ])
    );
  });

  it('marks a class failed when it has never loaded, and drops classes no longer listed', () => {
    const last = new Map([[9003, [older]]]);
    expect(afterPoll(last, [9001], [null])).toEqual(new Map([[9001, null]]));
  });
});

import { describe, expect, it } from 'vitest';
import {
  decisionsFromRows,
  nextUndecided,
  resumeStatus,
  shortcutFor,
  type Decisions,
  type SavedVote,
} from './resumeReview';

const row = (overrides: Partial<SavedVote>): SavedVote => ({
  group_id: 1,
  class: 9001,
  resume_number: 1,
  vote: 'yes',
  ...overrides,
});

describe('decisionsFromRows', () => {
  it('keeps only rows for this group, this section and the resumes the class shows', () => {
    const rows = [
      row({ resume_number: 1, vote: 'yes' }),
      row({ resume_number: 2, vote: 'no', group_id: 2 }),
      row({ resume_number: 3, vote: 'no', class: 9002 }),
      row({ resume_number: 99, vote: 'yes' }),
    ];
    expect(decisionsFromRows(rows, [1, 2, 3], 1, 9001)).toEqual({ 1: 'yes' });
  });

  it('treats a skipped resume from the old flow as not reviewed', () => {
    const rows = [row({ resume_number: 1, vote: 'unanswered' }), row({ resume_number: 2 })];
    expect(decisionsFromRows(rows, [1, 2], 1, 9001)).toEqual({ 2: 'yes' });
  });
});

describe('nextUndecided', () => {
  const ids = [10, 20, 30, 40];

  it.each<[string, Decisions, number, number | null]>([
    ['the next one after the current', { 10: 'yes' }, 0, 1],
    ['skips ones already called', { 10: 'yes', 20: 'no' }, 0, 2],
    ['wraps to an earlier one from the last', { 10: 'yes', 40: 'no' }, 3, 1],
    ['null once every resume has a call', { 10: 'yes', 20: 'no', 30: 'yes', 40: 'no' }, 2, null],
  ])('%s', (_, decisions, from, expected) => {
    expect(nextUndecided(ids, decisions, from)).toBe(expected);
  });
});

describe('resumeStatus', () => {
  it.each([
    ['yes', true, 'current'],
    ['yes', false, 'advanced'],
    ['no', false, 'rejected'],
    [undefined, false, 'unreviewed'],
  ] as const)('%s, current %s, is %s', (decision, isCurrent, expected) => {
    expect(resumeStatus(decision, isCurrent)).toBe(expected);
  });
});

describe('shortcutFor', () => {
  const press = (key: string, overrides: Partial<Parameters<typeof shortcutFor>[0]> = {}) =>
    shortcutFor({
      key,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      repeat: false,
      target: null,
      ...overrides,
    });
  const field = (tagName: string) =>
    ({ tagName, isContentEditable: false }) as unknown as EventTarget;

  it.each([
    ['a', 'yes'],
    ['A', 'yes'],
    ['r', 'no'],
    ['x', null],
  ])('%s maps to %s', (key, expected) => {
    expect(press(key)).toBe(expected);
  });

  it.each([
    ['typing in a note', { target: field('TEXTAREA') }],
    ['typing in an input', { target: field('INPUT') }],
    ['Cmd held', { metaKey: true }],
    ['Ctrl held', { ctrlKey: true }],
    ['a held-down key', { repeat: true }],
  ])('ignores a press while %s', (_, overrides) => {
    expect(press('a', overrides)).toBeNull();
  });
});

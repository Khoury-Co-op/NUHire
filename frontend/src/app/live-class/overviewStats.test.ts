import { describe, expect, it } from 'vitest';
import type { LiveStudent, Step } from '@/types';
import {
  FINISHED,
  classStats,
  needsAttention,
  progressOf,
  stageOf,
  summarizeGroups,
} from './overviewStats';

let nextId = 1;
const student = (overrides: Partial<LiveStudent> = {}): LiveStudent => ({
  id: nextId++,
  email: `s${nextId}@example.test`,
  f_name: `Student${nextId}`,
  l_name: 'Test',
  group_id: 1,
  started: 1,
  present_at: '2026-12-01T10:00:00Z',
  step: 'res_1',
  review_completed_at: null,
  confirmed_at: null,
  online: true,
  ...overrides,
});

describe('stageOf', () => {
  it.each<[Step | null, number]>([
    [null, 0],
    ['none', 0],
    ['job_description', 0],
    ['res_1', 1],
    ['res_2', 1],
    ['interview', 2],
    ['offer', 3],
    ['employer', FINISHED],
  ])('puts %s on step %i', (step, stage) => {
    expect(stageOf(step)).toBe(stage);
  });
});

describe('progressOf', () => {
  it('runs from 0 before the job description to 1 at the debrief', () => {
    expect(progressOf('none')).toBe(0);
    expect(progressOf('employer')).toBe(1);
    expect(progressOf('res_1')).toBeGreaterThan(progressOf('job_description'));
  });
});

describe('summarizeGroups', () => {
  it('flags a group where some members are through the gate and others are not', () => {
    const students = [
      student({ group_id: 1, review_completed_at: '2026-12-01T10:05:00Z' }),
      student({ group_id: 1 }),
    ];
    const [group] = summarizeGroups(students, { 1: 'res_1' });
    expect(group.stuck).toBe(true);
    expect(group.waiting).toHaveLength(1);
    expect(group.canUnstick).toBe(true);
  });

  it('does not flag a group at the start of a step, where everyone is waiting', () => {
    const students = [student({ group_id: 1 }), student({ group_id: 1 })];
    const [group] = summarizeGroups(students, { 1: 'res_1' });
    expect(group.stuck).toBe(false);
  });

  it('ignores members who never signed in when counting who holds the group back', () => {
    const students = [
      student({ group_id: 1, review_completed_at: '2026-12-01T10:05:00Z' }),
      student({ group_id: 1, present_at: null, online: false }),
    ];
    const [group] = summarizeGroups(students, { 1: 'res_1' });
    expect(group.waiting).toHaveLength(0);
    expect(group.stuck).toBe(false);
  });

  it('cannot unstick a group on a page that does not listen for the move', () => {
    const [group] = summarizeGroups([student({ group_id: 1 })], { 1: 'job_description' });
    expect(group.canUnstick).toBe(false);
  });

  it('can unstick a group at make offer, which follows the move', () => {
    const [group] = summarizeGroups([student({ group_id: 1 })], { 1: 'offer' });
    expect(group.canUnstick).toBe(true);
  });

  it('sorts groups by number', () => {
    const students = [student({ group_id: 3 }), student({ group_id: 1 })];
    expect(summarizeGroups(students, {}).map((g) => g.groupId)).toEqual([1, 3]);
  });
});

describe('needsAttention', () => {
  it('lists stuck groups, then disconnected students, then students missing from a started group', () => {
    const students = [
      student({ group_id: 1, review_completed_at: '2026-12-01T10:05:00Z' }),
      student({ group_id: 1, f_name: 'Lena', l_name: 'W' }),
      student({ group_id: 2, f_name: 'Omar', l_name: 'H', online: false }),
      student({ group_id: 2, f_name: 'Priya', l_name: 'S', present_at: null, online: false }),
    ];
    const items = needsAttention(summarizeGroups(students, { 1: 'res_1', 2: 'job_description' }));
    expect(items.map((item) => item.kind)).toEqual(['group', 'student', 'student']);
    expect(items[0].detail).toBe('Waiting on 1 of 2: Lena W');
    expect(items[1]).toMatchObject({ title: 'Omar H · Group 2', detail: 'Disconnected' });
    expect(items[2]).toMatchObject({
      title: 'Priya S · Group 2',
      detail: 'Group started, not signed in',
    });
  });

  it('leaves out students whose group has not started', () => {
    const items = needsAttention(
      summarizeGroups([student({ started: 0, present_at: null, online: false })], {})
    );
    expect(items).toEqual([]);
  });
});

describe('classStats', () => {
  it('counts signed-in students on each step and groups at the debrief', () => {
    const students = [
      student({ group_id: 1, step: 'res_1' }),
      student({ group_id: 1, step: 'res_2' }),
      student({ group_id: 2, step: 'employer' }),
      student({ group_id: 3, step: 'none', present_at: null, online: false }),
    ];
    const groups = summarizeGroups(students, { 1: 'res_1', 2: 'employer', 3: 'none' });
    expect(classStats(students, groups)).toEqual({
      total: 4,
      present: 3,
      online: 3,
      disconnected: 0,
      groups: 3,
      finishedGroups: 1,
      perStage: [0, 2, 0, 0],
      stageStatus: ['done', 'active', 'ahead', 'ahead'],
    });
  });

  it('counts as disconnected only students who signed in and dropped off', () => {
    const students = [
      student({ online: false }),
      student({ online: true }),
      student({ present_at: null, online: false }),
    ];
    expect(classStats(students, summarizeGroups(students, {})).disconnected).toBe(1);
  });

  it('never marks a step done while a signed-in student is still on it', () => {
    const students = [
      student({ group_id: 1, step: 'job_description' }),
      student({ group_id: 2, step: 'interview' }),
    ];
    const { perStage, stageStatus } = classStats(
      students,
      summarizeGroups(students, { 1: 'res_1', 2: 'interview' })
    );
    expect(perStage[0]).toBe(1);
    expect(stageStatus).toEqual(['active', 'ahead', 'active', 'ahead']);
  });

  it('marks a step done once every signed-in student is past it', () => {
    const students = [student({ step: 'interview' }), student({ step: 'offer' })];
    expect(classStats(students, summarizeGroups(students, {})).stageStatus).toEqual([
      'done',
      'done',
      'active',
      'active',
    ]);
  });
});

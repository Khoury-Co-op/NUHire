import { describe, expect, it } from 'vitest';
import type { ClassDebrief, DebriefGroup } from '@/types';
import { summarizeResults } from './classResults';

const group = (groupId: number, pick: [number, string] | null): DebriefGroup => ({
  groupId,
  students: 4,
  resumeVotes: [],
  interviews: [],
  offer: pick ? { candidateId: pick[0], name: pick[1], status: 'accepted' } : null,
});

const debrief = (...groups: DebriefGroup[]): ClassDebrief => ({ classId: 9001, groups });

describe('summarizeResults', () => {
  it("shares each pick out of the groups that made one, most first, marking the student's own", () => {
    const results = summarizeResults(
      debrief(
        group(1, [3, 'Candidate C']),
        group(2, [3, 'Candidate C']),
        group(3, [1, 'Candidate A']),
        group(4, null)
      ),
      3
    );
    expect(results.groupsWithPick).toBe(3);
    expect(results.shares).toEqual([
      { candidateId: 3, name: 'Candidate C', groups: 2, percent: 67, ownPick: false },
      { candidateId: 1, name: 'Candidate A', groups: 1, percent: 33, ownPick: true },
    ]);
    expect(results.classPick.map((share) => share.name)).toEqual(['Candidate C']);
    expect(results.ownPick?.name).toBe('Candidate A');
  });

  it('returns every candidate tied for the class pick', () => {
    const results = summarizeResults(
      debrief(group(1, [1, 'Candidate A']), group(2, [2, 'Candidate B'])),
      1
    );
    expect(results.classPick.map((share) => share.name)).toEqual(['Candidate A', 'Candidate B']);
  });

  it('counts a group with no offer as having no pick', () => {
    const results = summarizeResults(debrief(group(1, null), group(2, null)), 1);
    expect(results).toMatchObject({ ownPick: null, groupsWithPick: 0, shares: [], classPick: [] });
  });

  it('has no own pick for a student whose group is not in the debrief', () => {
    expect(summarizeResults(debrief(group(1, [1, 'Candidate A'])), 7)).toMatchObject({
      ownPick: null,
      ownGroupId: null,
    });
  });
});

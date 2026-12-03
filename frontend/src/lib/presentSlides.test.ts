import { describe, expect, it } from 'vitest';
import type { ClassDebrief, DebriefGroup } from '@/types';
import {
  SLIDES,
  biggestSplits,
  classOverview,
  offerShares,
  percent,
  stepSlide,
} from './presentSlides';

// The professor projects these numbers to the whole class, so a wrong share or
// a misplaced bar is a wrong answer in front of thirty students.

function group(groupId: number, overrides: Partial<DebriefGroup> = {}): DebriefGroup {
  return { groupId, students: 4, resumeVotes: [], interviews: [], offer: null, ...overrides };
}

const offer = (candidateId: number, name: string, status: 'pending' | 'accepted' | 'rejected') => ({
  candidateId,
  name,
  status,
});

const vote = (candidateId: number, name: string, yes: number, voters: number) => ({
  candidateId,
  name,
  yes,
  voters,
});

const debrief = (groups: DebriefGroup[]): ClassDebrief => ({ classId: 101, groups });

describe('classOverview', () => {
  it('totals students, groups, offers made and offers accepted', () => {
    expect(
      classOverview(
        debrief([
          group(1, { students: 5, offer: offer(9, 'Ada', 'accepted') }),
          group(2, { students: 4, offer: offer(7, 'Bo', 'pending') }),
          group(3, { students: 3 }),
        ])
      )
    ).toEqual({ classId: 101, students: 12, groups: 3, offersMade: 2, offersAccepted: 1 });
  });
});

describe('offerShares', () => {
  it('splits the offers that were made by candidate, most first, adding up to 100%', () => {
    const { bars, noOffer } = offerShares(
      debrief([
        group(1, { offer: offer(9, 'Ada', 'accepted') }),
        group(2, { offer: offer(7, 'Bo', 'pending') }),
        group(3, { offer: offer(9, 'Ada', 'rejected') }),
        group(4, { offer: offer(9, 'Ada', 'pending') }),
        group(5),
      ])
    );
    expect(bars).toEqual([
      { candidateId: 9, name: 'Ada', share: 0.75, leading: true },
      { candidateId: 7, name: 'Bo', share: 0.25, leading: false },
    ]);
    expect(noOffer).toBe(1);
  });

  it('marks every candidate tied for the most offers as leading', () => {
    const { bars } = offerShares(
      debrief([
        group(1, { offer: offer(7, 'Bo', 'pending') }),
        group(2, { offer: offer(9, 'Ada', 'pending') }),
      ])
    );
    expect(bars.map((b) => [b.name, b.leading])).toEqual([
      ['Ada', true],
      ['Bo', true],
    ]);
  });

  it('has no bars when no group has made an offer', () => {
    expect(offerShares(debrief([group(1), group(2)]))).toEqual({ bars: [], noOffer: 2 });
  });
});

describe('biggestSplits', () => {
  it('pools every group’s votes before measuring the split', () => {
    const bars = biggestSplits(
      debrief([
        group(1, { resumeVotes: [vote(9, 'Ada', 4, 4)] }),
        group(2, { resumeVotes: [vote(9, 'Ada', 0, 4)] }),
      ])
    );
    expect(bars).toEqual([{ candidateId: 9, name: 'Ada', share: 0.5, leading: true }]);
  });

  it('puts the resume closest to an even vote first, either side of half', () => {
    const bars = biggestSplits(
      debrief([
        group(1, {
          resumeVotes: [
            vote(1, 'Unanimous', 10, 10),
            vote(2, 'Mostly no', 2, 10),
            vote(3, 'Close yes', 6, 10),
            vote(4, 'Close no', 5, 11),
          ],
        }),
      ])
    );
    expect(bars.map((b) => b.name)).toEqual(['Close no', 'Close yes', 'Mostly no', 'Unanimous']);
    expect(bars.map((b) => b.leading)).toEqual([true, false, false, false]);
  });

  it('breaks a tie toward the resume more students voted on', () => {
    const bars = biggestSplits(
      debrief([group(1, { resumeVotes: [vote(1, 'Few', 1, 2), vote(2, 'Many', 5, 10)] })])
    );
    expect(bars.map((b) => b.name)).toEqual(['Many', 'Few']);
  });

  it('skips resumes nobody voted on and stops at the limit', () => {
    const votes = [vote(1, 'None', 0, 0), ...[2, 3, 4, 5, 6].map((id) => vote(id, `C${id}`, 1, 2))];
    const bars = biggestSplits(debrief([group(1, { resumeVotes: votes })]), 3);
    expect(bars).toHaveLength(3);
    expect(bars.map((b) => b.name)).not.toContain('None');
  });
});

describe('percent', () => {
  it('rounds to a whole percent', () => {
    expect(percent(0.537)).toBe('54%');
    expect(percent(0)).toBe('0%');
    expect(percent(1)).toBe('100%');
  });
});

describe('stepSlide', () => {
  it('moves one slide and stops at either end', () => {
    expect(stepSlide(0, 1)).toBe(1);
    expect(stepSlide(0, -1)).toBe(0);
    expect(stepSlide(SLIDES.length - 1, 1)).toBe(SLIDES.length - 1);
  });
});

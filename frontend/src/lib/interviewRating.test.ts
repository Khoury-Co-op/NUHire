import { describe, expect, it } from 'vitest';
import {
  callsFromRows,
  candidateStatus,
  draftFor,
  embedUrl,
  EMPTY_DRAFT,
  firstUnratedIndex,
  groupAverage,
  groupDone,
  nextUnwatched,
  VERDICT_CHIP,
  verdictOfScore,
  type Calls,
} from './interviewRating';

const candidates = [{ resume_id: 4 }, { resume_id: 9 }, { resume_id: 2 }, { resume_id: 7 }];
const ids = candidates.map((c) => c.resume_id);
const call = (candidate_id: number): Calls[number] => ({
  candidate_id,
  verdict: 'strong',
  heard: [],
});

// Where a refreshed student resumes. Landing past an unrated candidate leaves
// it short a rating for the whole group.
describe('firstUnratedIndex', () => {
  it('starts at the first candidate when nothing is rated', () => {
    expect(firstUnratedIndex(candidates, [])).toBe(0);
  });

  it('resumes after the candidates already rated', () => {
    expect(firstUnratedIndex(candidates, [4, 9])).toBe(2);
  });

  it('goes back to a candidate skipped earlier', () => {
    expect(firstUnratedIndex(candidates, [4, 2, 7])).toBe(1);
  });

  it('ignores ratings for candidates not in this group', () => {
    expect(firstUnratedIndex(candidates, [4, 13])).toBe(1);
  });

  it('reports every candidate rated as the list length', () => {
    expect(firstUnratedIndex(candidates, [7, 2, 9, 4])).toBe(candidates.length);
  });
});

describe('nextUnwatched', () => {
  it('moves to the next candidate not yet watched', () => {
    expect(nextUnwatched(ids, { 4: call(4) }, 0)).toBe(1);
  });

  it('skips candidates already watched and wraps round to an earlier one', () => {
    expect(nextUnwatched(ids, { 9: call(9), 2: call(2), 7: call(7) }, 2)).toBe(0);
  });

  it('is null once every candidate is watched, which ends the step', () => {
    const all = Object.fromEntries(ids.map((id) => [id, call(id)]));
    expect(nextUnwatched(ids, all, 3)).toBeNull();
  });
});

describe('callsFromRows', () => {
  it('keeps only calls for the candidates on screen', () => {
    expect(callsFromRows([call(4), call(13)], ids)).toEqual({ 4: call(4) });
  });
});

describe('draftFor', () => {
  it('shows an unsaved pick over the saved call', () => {
    const drafts = { 4: { verdict: 'weak' as const, heard: ['Git'] } };
    expect(draftFor(4, drafts, { 4: call(4) })).toEqual(drafts[4]);
  });

  it('shows the saved call when going back to a watched candidate', () => {
    expect(draftFor(4, {}, { 4: { candidate_id: 4, verdict: 'mixed', heard: ['SQL'] } })).toEqual({
      verdict: 'mixed',
      heard: ['SQL'],
    });
  });

  it('starts empty for a candidate not yet watched', () => {
    expect(draftFor(9, {}, {})).toEqual(EMPTY_DRAFT);
  });
});

describe('candidateStatus', () => {
  it('marks the candidate on screen as reviewing, saved or not', () => {
    expect(candidateStatus(true, true)).toBe('current');
    expect(candidateStatus(false, true)).toBe('current');
  });

  it('marks the others watched or not', () => {
    expect(candidateStatus(true, false)).toBe('watched');
    expect(candidateStatus(false, false)).toBe('unwatched');
  });
});

describe('groupDone', () => {
  it('waits while anyone present is still watching', () => {
    expect(groupDone(2, 3)).toBe(false);
  });

  it('opens once everyone has finished, or more than the total after someone leaves', () => {
    expect(groupDone(3, 3)).toBe(true);
    expect(groupDone(3, 2)).toBe(true);
  });

  it('never opens on 0 of 0, before the group size has loaded', () => {
    expect(groupDone(0, 0)).toBe(false);
  });
});

describe('embedUrl', () => {
  it('turns down related videos on a YouTube embed link', () => {
    expect(embedUrl('https://www.youtube.com/embed/abc')).toBe(
      'https://www.youtube.com/embed/abc?rel=0&modestbranding=1&showinfo=0&controls=1'
    );
  });

  it('leaves any other link alone', () => {
    expect(embedUrl('https://example.com/video.mp4')).toBe('https://example.com/video.mp4');
  });
});

describe('verdictOfScore', () => {
  it('reads the saved scores back as their verdicts, and a moved average by its band', () => {
    expect(verdictOfScore(9)).toBe('strong');
    expect(verdictOfScore(6)).toBe('mixed');
    expect(verdictOfScore(3)).toBe('weak');
    expect(verdictOfScore(7.5)).toBe('strong');
    expect(verdictOfScore(4.4)).toBe('weak');
  });

  it('gives every verdict a chip', () => {
    expect(VERDICT_CHIP.strong).toBe('success');
    expect(VERDICT_CHIP.mixed).toBe('warning');
    expect(VERDICT_CHIP.weak).toBe('neutral');
  });
});

describe('groupAverage', () => {
  it('averages each rating over the group', () => {
    // Three students: Strong, Mixed, Weak on every rating.
    expect(groupAverage([18, 18, 18, 18], 3)).toBe(6);
  });

  it('keeps a curveball inside the 0 to 10 scale', () => {
    // A +10 overall curveball on a Strong candidate, in a group of one.
    expect(groupAverage([19, 9, 9, 9], 1)).toBe(9.25);
    // A -1000 curveball on every rating reads as 0, not below it.
    expect(groupAverage([-991, -991, -991, -991], 1)).toBe(0);
  });

  it('has no average without a group', () => {
    expect(groupAverage([9, 9, 9, 9], 0)).toBeNull();
  });
});

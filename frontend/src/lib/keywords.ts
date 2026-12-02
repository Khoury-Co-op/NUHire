// The rules behind the screener keyword editor on /new-pdf, kept apart from
// the component so they can be tested without a browser.

// The keywords endpoint's limits, so a list it would refuse is caught before
// the request. The endpoint still checks: these only save a round trip.
export const MAX_KEYWORDS = 50;
export const MAX_KEYWORD_LENGTH = 100;

/** What `PUT /jobs/:id/keywords` did to the job's screens. */
export interface KeywordChange {
  changed: boolean;
  requeued: number;
  cleared: number;
}

/**
 * Adds each comma- or line-separated keyword in `text` to `list`, skipping
 * one already there in any case. The list comes back unchanged, with an
 * error to show, when a keyword is too long or the list would grow past the
 * limit.
 */
export function addKeywords(
  list: readonly string[],
  text: string
): { list: string[]; error: string | null } {
  const words = text
    .split(/[,\n]/)
    .map((word) => word.trim())
    .filter((word) => word !== '');
  if (words.some((word) => word.length > MAX_KEYWORD_LENGTH)) {
    return {
      list: [...list],
      error: `Each keyword can be up to ${MAX_KEYWORD_LENGTH} characters.`,
    };
  }
  const next = [...list];
  for (const word of words) {
    if (!next.some((kept) => kept.toLowerCase() === word.toLowerCase())) next.push(word);
  }
  if (next.length > MAX_KEYWORDS) {
    return { list: [...list], error: `A job can have up to ${MAX_KEYWORDS} keywords.` };
  }
  return { list: next, error: null };
}

export const sameKeywords = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((word, i) => word === b[i]);

/** What saving did, in the professor's terms. `count` is how many keywords were saved. */
export function describeKeywordSave({ changed, requeued, cleared }: KeywordChange, count: number) {
  if (!changed) return 'Saved. The list was the same, so nothing was screened again.';
  if (count === 0) {
    return cleared > 0
      ? `Saved. Screening is off for this job, and its ${cleared} results were cleared.`
      : 'Saved. Screening is off for this job.';
  }
  return requeued > 0
    ? `Saved. ${requeued} ${requeued === 1 ? 'resume is' : 'resumes are'} being screened again.`
    : 'Saved. Its resumes are queued for screening.';
}

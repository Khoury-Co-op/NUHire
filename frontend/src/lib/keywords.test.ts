import { describe, expect, it } from 'vitest';
import {
  addKeywords,
  describeKeywordSave,
  MAX_KEYWORD_LENGTH,
  MAX_KEYWORDS,
  sameKeywords,
} from './keywords';

describe('addKeywords', () => {
  it('adds each comma- or line-separated keyword, trimmed, in order', () => {
    expect(addKeywords(['C#'], ' Python, SQL\nGit ,, ')).toEqual({
      list: ['C#', 'Python', 'SQL', 'Git'],
      error: null,
    });
  });

  it('skips a keyword already in the list, in any case', () => {
    expect(addKeywords(['Python'], 'python, PYTHON, Git, git').list).toEqual(['Python', 'Git']);
  });

  it('refuses a keyword over the length limit, leaving the list as it was', () => {
    const long = 'x'.repeat(MAX_KEYWORD_LENGTH + 1);
    expect(addKeywords(['C#'], `Python, ${long}`)).toEqual({
      list: ['C#'],
      error: `Each keyword can be up to ${MAX_KEYWORD_LENGTH} characters.`,
    });
  });

  it('refuses to grow the list past the limit', () => {
    const full = Array.from({ length: MAX_KEYWORDS }, (_, i) => `k${i}`);
    expect(addKeywords(full, 'one more').error).toBe(
      `A job can have up to ${MAX_KEYWORDS} keywords.`
    );
    expect(addKeywords(full, 'K0').error).toBeNull();
  });
});

describe('sameKeywords', () => {
  it('compares in order, since order is what the professor sees', () => {
    expect(sameKeywords(['a', 'b'], ['a', 'b'])).toBe(true);
    expect(sameKeywords(['a', 'b'], ['b', 'a'])).toBe(false);
    expect(sameKeywords(['a'], ['a', 'b'])).toBe(false);
  });
});

describe('describeKeywordSave', () => {
  it('says what a save did to the screens', () => {
    expect(describeKeywordSave({ changed: false, requeued: 0, cleared: 0 }, 3)).toBe(
      'Saved. The list was the same, so nothing was screened again.'
    );
    expect(describeKeywordSave({ changed: true, requeued: 80, cleared: 0 }, 6)).toBe(
      'Saved. 80 resumes are being screened again.'
    );
    expect(describeKeywordSave({ changed: true, requeued: 1, cleared: 0 }, 6)).toBe(
      'Saved. 1 resume is being screened again.'
    );
    expect(describeKeywordSave({ changed: true, requeued: 0, cleared: 0 }, 6)).toBe(
      'Saved. Its resumes are queued for screening.'
    );
    expect(describeKeywordSave({ changed: true, requeued: 0, cleared: 40 }, 0)).toBe(
      'Saved. Screening is off for this job, and its 40 results were cleared.'
    );
  });
});

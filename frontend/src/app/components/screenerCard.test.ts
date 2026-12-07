import { describe, expect, it } from 'vitest';
import { describeKeywordCount } from './screenerCard';

describe('describeKeywordCount', () => {
  it('says how many keywords the resume shows, and how many more it only lists', () => {
    expect(describeKeywordCount(7, 1, 11)).toBe(
      '7 of 11 keywords shown in use, 1 more only listed'
    );
    expect(describeKeywordCount(2, 0, 3)).toBe('2 of 3 keywords shown in use');
    expect(describeKeywordCount(0, 10, 11)).toBe(
      '0 of 11 keywords shown in use, 10 more only listed'
    );
  });
});

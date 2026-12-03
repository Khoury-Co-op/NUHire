import { describe, expect, it } from 'vitest';
import type { LiveStudent } from '@/types';
import { presenceOf } from './liveStudent';

const student = (overrides: Partial<LiveStudent> = {}): LiveStudent => ({
  id: 1,
  email: 'avery@northeastern.edu',
  f_name: 'Avery',
  l_name: 'Kim',
  group_id: 2,
  started: 1,
  present_at: '2026-11-29T10:00:00Z',
  step: 'res_1',
  review_completed_at: null,
  confirmed_at: null,
  online: true,
  ...overrides,
});

describe('presenceOf', () => {
  it('shows a connected student as online even before their group starts', () => {
    expect(presenceOf(student({ present_at: null }))).toBe('Online');
  });

  it('shows a student who connected and left as offline', () => {
    expect(presenceOf(student({ online: false }))).toBe('Offline');
  });

  it('shows a student who never connected as not signed in', () => {
    expect(presenceOf(student({ online: false, present_at: null }))).toBe('Not signed in');
  });
});

import { describe, expect, it } from 'vitest';
import { displayName, initialOf } from './displayName';

const person = { f_name: 'Avery', l_name: 'Kim', email: 'avery@northeastern.edu' };

describe('displayName', () => {
  it('falls back to the email when the person has no name', () => {
    expect(displayName({ ...person, f_name: '', l_name: '' })).toBe('avery@northeastern.edu');
  });
});

describe('initialOf', () => {
  it('uses the email when there is no first name', () => {
    expect(initialOf({ ...person, f_name: '' })).toBe('A');
  });
});

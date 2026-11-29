import type { LiveStudent } from '../../types';

export const studentName = (student: LiveStudent) =>
  [student.f_name, student.l_name].filter(Boolean).join(' ') || student.email;

export const initialOf = (student: LiveStudent) =>
  (student.f_name || student.email).charAt(0).toUpperCase();

export type Presence = 'Online' | 'Offline' | 'Not signed in';

// present_at is only set once a student connects after their group starts, so
// an online student can still have none; being connected right now wins.
export const presenceOf = (student: LiveStudent): Presence =>
  student.online ? 'Online' : student.present_at === null ? 'Not signed in' : 'Offline';

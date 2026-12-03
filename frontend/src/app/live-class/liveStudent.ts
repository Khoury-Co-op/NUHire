import type { LiveStudent } from '@/types';

export type Presence = 'Online' | 'Offline' | 'Not signed in';

// present_at is only set once a student connects after their group starts, so
// an online student can still have none; being connected right now wins.
export const presenceOf = (student: LiveStudent): Presence =>
  student.online ? 'Online' : student.present_at === null ? 'Not signed in' : 'Offline';

import type { Student } from '@/types';

type Named = Pick<Student, 'f_name' | 'l_name' | 'email'>;

export const displayName = (person: Named) =>
  [person.f_name, person.l_name].filter(Boolean).join(' ') || person.email;

export const initialOf = (person: Named) => (person.f_name || person.email).charAt(0).toUpperCase();

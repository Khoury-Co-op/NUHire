'use client';

import { useEffect, useState } from 'react';
import { API_BASE_URL } from '@/lib/api';
import type { ClassModerator } from '@/types';

/**
 * The classes a professor teaches, from GET /moderator/classes-full/:email.
 * Empty until they load, and if the request fails, which is logged.
 */
export function useModeratorClasses(email: string | undefined): ClassModerator[] {
  const [classes, setClasses] = useState<ClassModerator[]>([]);

  useEffect(() => {
    if (!email) return;
    let cancelled = false;

    const fetchClasses = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/moderator/classes-full/${email}`, {
          credentials: 'include',
        });
        if (response.ok && !cancelled) setClasses(await response.json());
      } catch (error) {
        console.error('Error fetching classes:', error);
      }
    };

    fetchClasses();
    return () => {
      cancelled = true;
    };
  }, [email]);

  return classes;
}

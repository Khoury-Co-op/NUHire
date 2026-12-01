'use client';

import { useCallback } from 'react';
import { API_BASE_URL } from '../../lib/api';
import type { Step, User as FullUser } from '../../types';

type User = Pick<FullUser, 'email' | 'class' | 'group_id'>;

interface ProgressOperations {
  updateProgress: (user: User, step: string) => Promise<void>;
}

// A plain function rather than part of the hook below, so an effect can call it
// without listing a value that changes every render.
export const fetchProgress = async (user: User): Promise<Step> => {
  if (!user?.email) {
    return 'none';
  }

  try {
    const response = await fetch(`${API_BASE_URL}/progress/user/${user.email}`, {
      credentials: 'include',
    });

    if (response.ok) {
      const data: { step: Step | null } | null = await response.json();
      return data?.step || 'none';
    }
    return 'none';
  } catch (error) {
    return 'none';
  }
};

export const useProgressManager = (): ProgressOperations => {
  const updateProgress = useCallback(async (user: User, step: string): Promise<void> => {
    if (!user?.email) {
      return;
    }

    const response = await fetch(`${API_BASE_URL}/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      // Callers navigate right after this resolves or fails. keepalive lets
      // the write finish even if the page unloads first, otherwise the next
      // page's progress POST is a skip and gets a 409.
      keepalive: true,
      body: JSON.stringify({
        crn: user.class,
        group_id: user.group_id,
        step: step,
        email: user.email,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Failed to update progress: ${errorText}`);
    }
  }, []);

  return { updateProgress };
};

'use client';
import { useEffect, useRef } from 'react';
import { API_BASE_URL } from '../lib/api';
import { useAuth } from '../app/components/AuthContext';

// fetch does not throw on an error status, so the check is here: the caller
// only treats the page as recorded when the server said so.
export async function postCurrentPage(email: string, page: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/users/update-currentpage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ page, user_email: email }),
    credentials: 'include',
  });
  if (!response.ok) throw new Error(`Page update failed with ${response.status}`);
}

// Records which page a student is on, once per visit. A failed write is tried
// again the next time the effect runs.
export function useCurrentPage(page: string) {
  const { user } = useAuth();
  const email = user?.email;
  const recordedRef = useRef(false);

  useEffect(() => {
    if (!email || recordedRef.current) return;
    postCurrentPage(email, page)
      .then(() => {
        recordedRef.current = true;
      })
      .catch((error) => console.error('Error updating current page:', error));
  }, [email, page]);
}

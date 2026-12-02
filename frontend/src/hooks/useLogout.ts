'use client';
import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { API_BASE_URL } from '../lib/api';
import { useAuth } from '../app/components/AuthContext';

export function useLogout() {
  const router = useRouter();
  const { refetchUser } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const [failed, setFailed] = useState(false);

  const logout = useCallback(async () => {
    setLoggingOut(true);
    setFailed(false);
    try {
      const response = await fetch(`${API_BASE_URL}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!response.ok) {
        console.error('Failed to logout:', response.statusText);
        setFailed(true);
        setLoggingOut(false);
        return;
      }
      await refetchUser();
      router.push('/');
    } catch (error) {
      console.error('Error logging out:', error);
      setFailed(true);
      setLoggingOut(false);
    }
  }, [router, refetchUser]);

  return { logout, loggingOut, failed };
}

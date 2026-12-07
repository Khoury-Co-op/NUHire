// frontend/src/app/components/AuthContext.tsx
'use client';
import { createContext, useCallback, useContext, useState, useEffect, ReactNode } from 'react';
import type { User } from '@/types';
import { API_BASE_URL } from '@/lib/api';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  refetchUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Pages re-run their effects when `user` changes, joining rooms and re-reading
// group data. A re-read that finds nothing new keeps the same object, so it
// does not set all of that off again.
export function sameUser(a: User | null, b: User | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchUser = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/user`, {
        credentials: 'include',
      });

      if (response.ok) {
        const userData: User = await response.json();
        setUser((current) => (sameUser(current, userData) ? current : userData));
      } else {
        setUser(null);
      }
    } catch (error) {
      // Unreachable is not logged out. A re-read on a reconnect can fail while
      // the network settles, and dropping the user then would send a student
      // in the middle of the activity back to the login page.
      console.error('Error fetching user:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  return (
    <AuthContext.Provider value={{ user, loading, refetchUser: fetchUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}

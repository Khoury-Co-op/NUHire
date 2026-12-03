'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useAuth } from './AuthContext';
import Chip from './chip';
import { useLogout } from '@/hooks/useLogout';
import { displayName, initialOf } from '@/lib/displayName';

interface ProfileMenuProps {
  role: 'Student' | 'Instructor';
  links: { label: string; path: string }[];
}

// The avatar at the right of the student and professor headers, and the menu it opens.
export default function ProfileMenu({ role, links }: ProfileMenuProps) {
  const { user } = useAuth();
  const { logout, loggingOut, failed: logoutFailed } = useLogout();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const name = user ? displayName(user) : '';
  const initial = user ? initialOf(user) : '?';

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        aria-label="Profile menu"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((open) => !open)}
        className={`flex size-9 items-center justify-center rounded-full bg-red-50 text-sm font-bold text-neu-red ${
          menuOpen ? 'ring-2 ring-neu-red' : ''
        }`}
      >
        {initial}
      </button>

      {menuOpen && (
        <div
          role="menu"
          className="absolute right-0 top-12 w-[300px] rounded-2xl border border-gray-200 bg-white p-2 shadow-lg"
        >
          <div className="flex items-start gap-3 p-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-neu-red font-bold text-white">
              {initial}
            </span>
            <div className="min-w-0">
              <p className="truncate font-bold text-gray-900">{name}</p>
              <p className="truncate text-sm text-gray-500">{user?.email}</p>
              <div className="mt-2">
                <Chip kind={role === 'Instructor' ? 'brand' : 'neutral'}>{role}</Chip>
              </div>
            </div>
          </div>
          <div className="my-1 border-t border-gray-200" />
          {links.map((item) => (
            <Link
              key={item.path}
              href={item.path}
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className="block rounded-lg px-3 py-2.5 text-gray-900 hover:bg-gray-50"
            >
              {item.label}
            </Link>
          ))}
          <div className="my-1 border-t border-gray-200" />
          <button
            type="button"
            role="menuitem"
            onClick={logout}
            disabled={loggingOut}
            className="w-full rounded-lg px-3 py-2.5 text-left text-gray-900 hover:bg-gray-50 disabled:text-gray-400"
          >
            {loggingOut ? 'Logging out…' : 'Log out'}
          </button>
          {logoutFailed && (
            <p role="alert" className="px-3 pb-2 text-sm text-neu-red">
              Could not log out. Try again.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

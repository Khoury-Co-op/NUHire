'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from './AuthContext';
import NuhireLogo from './NuhireLogo';
import { useLogout } from '../../hooks/useLogout';

const MENU_LINKS = [
  { label: 'Account & class', path: '/userProfile' },
  { label: 'Notes', path: '/notes' },
];

const Navbar = () => {
  const pathname = usePathname();
  const { user } = useAuth();
  const logout = useLogout();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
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

  const name = [user?.f_name, user?.l_name].filter(Boolean).join(' ') || user?.email || '';
  const initial = (user?.f_name || user?.email || '?').charAt(0).toUpperCase();
  const onDashboard = pathname === '/dashboard';

  const handleLogout = async () => {
    setLoggingOut(true);
    setLogoutFailed(false);
    if (!(await logout())) {
      setLoggingOut(false);
      setLogoutFailed(true);
    }
  };

  return (
    <header className="sticky top-0 z-40 flex h-[72px] w-full items-center justify-between border-b border-gray-200 bg-white px-8">
      <div className="flex h-full items-center gap-8">
        <Link href="/dashboard" aria-label="NUHire dashboard">
          <NuhireLogo />
        </Link>
        <nav aria-label="Student" className="flex h-full items-center">
          <Link
            href="/dashboard"
            aria-current={onDashboard ? 'page' : undefined}
            className={`relative flex h-full items-center text-[15px] ${
              onDashboard ? 'font-bold text-gray-900' : 'text-gray-500 hover:text-gray-900'
            }`}
          >
            Dashboard
            {onDashboard && (
              <span className="absolute -bottom-px left-0 right-0 h-0.5 bg-neu-red" />
            )}
          </Link>
        </nav>
      </div>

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
                <span className="mt-2 inline-block rounded-full bg-gray-100 px-2.5 py-0.5 text-xs text-gray-700">
                  Student
                </span>
              </div>
            </div>
            <div className="my-1 border-t border-gray-200" />
            {MENU_LINKS.map((item) => (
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
              onClick={handleLogout}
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
    </header>
  );
};

export default Navbar;

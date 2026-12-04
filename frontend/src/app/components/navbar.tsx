'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import NuhireLogo from './NuhireLogo';
import ProfileMenu from './ProfileMenu';

const MENU_LINKS = [
  { label: 'Account & class', path: '/userProfile' },
  { label: 'Notes', path: '/notes' },
];

const Navbar = () => {
  const pathname = usePathname();
  const onDashboard = pathname === '/dashboard';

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

      <ProfileMenu role="Student" links={MENU_LINKS} />
    </header>
  );
};

export default Navbar;

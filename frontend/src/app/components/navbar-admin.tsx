'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import NuhireLogo from './NuhireLogo';
import ProfileMenu from './ProfileMenu';
import { PROFESSOR_MENU, PROFESSOR_TABS, isActiveTab } from './professorNav';

const NavbarAdmin = () => {
  const pathname = usePathname() ?? '';

  return (
    <header className="relative z-40 w-full h-[72px] bg-white border-b border-gray-200 flex items-center justify-between px-8">
      <div className="flex items-center gap-8 h-full">
        <Link href="/advisor-dashboard" aria-label="NUHire home">
          <NuhireLogo />
        </Link>
        <nav aria-label="Professor" className="flex items-center gap-8 h-full">
          {PROFESSOR_TABS.map((tab) => {
            const active = isActiveTab(tab, pathname);
            return (
              <Link
                key={tab.path}
                href={tab.path}
                aria-current={active ? 'page' : undefined}
                className={`relative h-full flex items-center text-base ${
                  active ? 'font-semibold text-black' : 'text-gray-600 hover:text-black'
                }`}
              >
                {tab.label}
                {active && <span className="absolute -bottom-px left-0 right-0 h-0.5 bg-neu-red" />}
              </Link>
            );
          })}
        </nav>
      </div>

      <ProfileMenu role="Instructor" links={PROFESSOR_MENU} />
    </header>
  );
};

export default NavbarAdmin;

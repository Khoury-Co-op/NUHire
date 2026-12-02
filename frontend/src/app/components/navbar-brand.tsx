import Link from 'next/link';

// The logo-only bar for pages with no menu, such as the moderator sign-in.
const NavbarBrand = () => (
  <nav className="navbar w-full relative">
    <div className="bg-black text-white flex items-center justify-center px-6 py-4 border-b-4 border-neu-red w-full">
      <Link
        href="/advisor-dashboard"
        className="text-3xl text-center font-bold text-neu-red drop-shadow-lg"
      >
        NUHire
      </Link>
    </div>
  </nav>
);

export default NavbarBrand;

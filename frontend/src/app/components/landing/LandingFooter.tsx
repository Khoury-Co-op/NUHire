import NuhireLogoText from './NuhireLogoText';

// Kept short on purpose: credit, source, community. Add a link here rather
// than in the JSX so the list stays scannable.
const footerLinks = [
  { label: 'Built by students at Oasis', href: 'https://oasisneu.com/' },
  { label: 'Source on GitHub', href: 'https://github.com/Oasis-NEU/NUHire' },
  { label: 'Join our Discord', href: 'https://discord.com/invite/jyvzqyJHy6' },
];

export default function LandingFooter() {
  return (
    <footer className="w-full border-t border-gray-200 bg-white">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-8 px-6 py-12 lg:flex-row lg:items-end lg:justify-between lg:px-16">
        <div className="flex flex-col gap-2">
          <NuhireLogoText className="text-[32px] leading-none tracking-[-1.6px]" />
          <p className="max-w-[360px] text-base leading-[normal] text-gray-700">
            A live hiring simulation for Northeastern&apos;s Khoury College, where students sit on
            the employer&apos;s side of the table and review resumes, conduct interviews, and make
            hiring decisions.
          </p>
        </div>

        <nav aria-label="Footer">
          <ul className="flex flex-col gap-2 text-base leading-[normal] sm:flex-row sm:gap-6">
            {footerLinks.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-gray-900 underline-offset-4 hover:text-red-600 hover:underline"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}

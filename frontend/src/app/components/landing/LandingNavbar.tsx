import Image from 'next/image';
import CircleGlyph from './CircleGlyph';
import NuhireLogoText from './NuhireLogoText';

export default function LandingNavbar() {
  return (
    <header className="flex w-full items-center justify-between">
      <div className="flex items-end px-4 py-4 sm:px-8">
        <Image
          src="/landing/nuhire-logo.png"
          alt=""
          width={48}
          height={48}
          className="-mr-1 size-12"
          priority
        />
        <NuhireLogoText className="text-[32px] leading-none tracking-[-1.6px]" />
      </div>

      {/* Sized to the design system's App/Button (Body strong, 15/24 bold) at
          36px tall, keeping the landing frame's red pill outline and shadow. */}
      <nav
        aria-label="Page sections"
        className="flex items-center gap-2 bg-white px-4 py-4 sm:px-8"
      >
        <a
          href="#about"
          className="flex h-9 items-center justify-center rounded-full border-2 border-red-600 bg-white px-5 text-[15px] font-bold leading-6 text-red-600 drop-shadow-[0_4px_2px_rgba(0,0,0,0.25)]"
        >
          About
        </a>
        <a href="#feedback" aria-label="Questions and feedback" className="rounded-full">
          <CircleGlyph raised size="sm">
            ?
          </CircleGlyph>
        </a>
      </nav>
    </header>
  );
}

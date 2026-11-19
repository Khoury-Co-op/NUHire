import Image from 'next/image';
import { placeholderCopy } from './placeholderCopy';

/**
 * Two resumes, the front one tilted 8.64deg, from the Figma "Resumes" group.
 * Sized as a percentage of the panel so the stack scales as one unit.
 */
function ResumeStack() {
  return (
    <div className="relative aspect-[435/566] w-[60%] max-w-[435px] lg:w-[68%]">
      <Image
        src="/landing/resume.png"
        alt=""
        fill
        sizes="(min-width: 1024px) 435px, 60vw"
        className="rounded-2xl object-cover shadow-[0_4px_4px_rgba(0,0,0,0.25)]"
      />
      {/* In the Figma the tilted copy's center sits 9px right of the back one's. */}
      <div className="absolute inset-0 translate-x-[2%] rotate-[8.64deg]">
        <Image
          src="/landing/resume.png"
          alt=""
          fill
          sizes="(min-width: 1024px) 435px, 60vw"
          className="rounded-2xl object-cover shadow-[0_4px_4px_rgba(0,0,0,0.25)]"
        />
      </div>
    </div>
  );
}

export default function InterviewerSection() {
  return (
    <section className="flex w-full flex-col bg-white lg:min-h-[1024px] lg:flex-row">
      <div
        aria-hidden="true"
        className="flex shrink-0 items-center justify-center overflow-hidden bg-blue-900 py-16 lg:w-[44.45%] lg:max-w-[640px] lg:py-0"
      >
        <ResumeStack />
      </div>

      <div className="flex w-full flex-col items-start justify-center gap-[33px] px-6 py-24 lg:max-w-[736px] lg:flex-1 lg:pl-12 lg:pr-16 xl:pl-[76px] xl:pr-0">
        <div className="flex w-full flex-col gap-2">
          {/* The lockup ("When" tucked into the I, the i's dot doubling as the
              o in "becomes") is exported from Figma as one SVG with outlined
              text, so it renders identically everywhere and scales cleanly. */}
          <h2 className="w-full max-w-[660px]">
            <Image
              src="/landing/interviewer-heading.svg"
              alt="When student becomes Interviewer"
              width={660}
              height={192}
              className="h-auto w-full"
            />
          </h2>
          <p className="px-2 text-base leading-[normal] font-medium text-gray-900">
            {placeholderCopy}
          </p>
        </div>

        <a
          href="#sign-in"
          className="flex h-10 w-full max-w-[361px] items-center justify-center whitespace-nowrap rounded-lg bg-red-600 px-8 text-2xl font-medium text-white drop-shadow-[0_4px_2px_rgba(0,0,0,0.25)]"
        >
          Become the Hiring Manager
        </a>
      </div>
    </section>
  );
}

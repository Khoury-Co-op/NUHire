import Image from 'next/image';
import NuhireLogoText from './NuhireLogoText';
import { placeholderCopy } from './placeholderCopy';

export default function AboutSection() {
  return (
    <section
      id="about"
      aria-labelledby="about-heading"
      className="mx-auto flex w-full max-w-[1440px] flex-col items-start gap-8 px-6 py-24 lg:min-h-[1024px] lg:flex-row lg:items-center lg:gap-2 lg:px-16"
    >
      <div className="flex w-full flex-col gap-2 lg:max-w-[660px] lg:flex-1">
        <h2 id="about-heading" className="flex flex-col py-4">
          <span className="text-[32px] leading-[normal] font-medium text-gray-900">What is</span>
          <NuhireLogoText
            suffix="?"
            className="text-[64px] leading-none tracking-[-3.2px] sm:text-[96px] sm:tracking-[-4.8px] lg:text-[128px] lg:tracking-[-6.4px]"
          />
        </h2>
        <p className="px-2 text-base leading-[normal] font-medium text-gray-900">
          {placeholderCopy}
        </p>
      </div>

      <div className="relative aspect-[644/440] w-full overflow-hidden rounded-2xl shadow-[0_6px_18px_rgba(20,22,27,0.06),0_1px_2px_rgba(20,22,27,0.04)] lg:max-w-[644px] lg:flex-1">
        <Image
          src="/landing/about-photo.png"
          alt="Students talking together in a Northeastern lounge"
          fill
          sizes="(min-width: 1024px) 644px, 100vw"
          className="object-cover"
        />
      </div>
    </section>
  );
}

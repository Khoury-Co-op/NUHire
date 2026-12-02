import React from 'react';
import { Chip } from '@/app/components/chip';
import { OFFER_CHIP } from '@/app/employerPanel/GroupDebriefCard';
import {
  biggestSplits,
  classOverview,
  offerShares,
  percent,
  type CandidateBar,
  type Slide,
} from '@/lib/presentSlides';
import type { ClassDebrief } from '@/types';

// Sized to be read from the back of a lecture hall. No student names on any
// slide: this is projected to the class.

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const SlideHeading: React.FC<{ title: string; subtitle: string }> = ({ title, subtitle }) => (
  <header className="flex flex-col gap-2">
    <h1 className="text-5xl font-bold leading-tight text-gray-800 lg:text-[72px]">{title}</h1>
    <p className="text-2xl text-gray-500">{subtitle}</p>
  </header>
);

const Bars: React.FC<{ bars: CandidateBar[]; suffix?: string }> = ({ bars, suffix = '' }) => (
  <ul className="flex flex-col gap-5">
    {bars.map((bar) => (
      <li key={bar.candidateId} className="flex items-center gap-6 lg:gap-10">
        <span className="w-40 shrink-0 truncate text-2xl text-gray-800 lg:w-56 lg:text-[32px]">
          {bar.name}
        </span>
        <div className="h-8 flex-1 overflow-hidden rounded-full bg-gray-100 lg:h-10">
          <div
            className={`h-full rounded-full ${bar.leading ? 'bg-red-600' : 'bg-gray-600'}`}
            style={{ width: `${bar.share * 100}%` }}
          />
        </div>
        <span className="w-44 shrink-0 whitespace-nowrap text-2xl text-red-600 lg:w-56 lg:text-[36px]">
          {percent(bar.share)}
          {suffix ? (
            <span className="ml-2 text-base text-gray-500 lg:text-xl">{suffix}</span>
          ) : null}
        </span>
      </li>
    ))}
  </ul>
);

const Stat: React.FC<{ label: string; value: string | number; detail?: string }> = ({
  label,
  value,
  detail,
}) => (
  <div className="flex flex-col gap-1 rounded-2xl bg-gray-50 p-6">
    <span className="text-lg text-gray-500">{label}</span>
    <span className="text-5xl font-bold text-gray-800 lg:text-6xl">{value}</span>
    {detail ? <span className="text-lg text-gray-500">{detail}</span> : null}
  </div>
);

export const PresentSlide: React.FC<{ slide: Slide; debrief: ClassDebrief }> = ({
  slide,
  debrief,
}) => {
  const overview = classOverview(debrief);
  const headcount = `${plural(overview.students, 'student')} · ${plural(overview.groups, 'group')}`;

  switch (slide) {
    case 'Overview':
      return (
        <>
          <SlideHeading title="How the class hired" subtitle={headcount} />
          <div className="grid grid-cols-2 gap-6 lg:grid-cols-5">
            <Stat label="Class" value={overview.classId} />
            <Stat label="Students" value={overview.students} />
            <Stat label="Groups" value={overview.groups} />
            <Stat
              label="Offers made"
              value={overview.offersMade}
              detail={`of ${plural(overview.groups, 'group')}`}
            />
            <Stat
              label="Offers accepted"
              value={overview.offersAccepted}
              detail={`of ${plural(overview.offersMade, 'offer')}`}
            />
          </div>
        </>
      );

    case 'Offers': {
      const { bars, noOffer } = offerShares(debrief);
      return (
        <>
          <SlideHeading title="Who got the offer?" subtitle={headcount} />
          {bars.length ? <Bars bars={bars} /> : null}
          {noOffer ? (
            <p className="text-2xl text-gray-500">
              {noOffer === overview.groups
                ? 'No group has made an offer yet.'
                : `${plural(noOffer, 'group')} ${noOffer === 1 ? 'has' : 'have'} not made an offer yet.`}
            </p>
          ) : null}
        </>
      );
    }

    case 'Biggest splits': {
      const bars = biggestSplits(debrief);
      return (
        <>
          <SlideHeading
            title="Where did the class split?"
            subtitle="Resumes closest to an even vote at the resume screen"
          />
          {bars.length ? (
            <Bars bars={bars} suffix="advanced" />
          ) : (
            <p className="text-2xl text-gray-500">No resume votes yet.</p>
          )}
        </>
      );
    }

    case 'Groups':
      return (
        <>
          <SlideHeading title="Where groups landed" subtitle={headcount} />
          <ul className="grid grid-cols-2 gap-6 lg:grid-cols-3">
            {debrief.groups.map((g) => {
              const chip = g.offer ? OFFER_CHIP[g.offer.status] : null;
              return (
                <li key={g.groupId} className="flex flex-col gap-3 rounded-2xl bg-gray-50 p-6">
                  <span className="text-lg text-gray-500">Group {g.groupId}</span>
                  <span className="truncate text-3xl font-bold text-gray-800">
                    {g.offer?.name ?? 'No offer yet'}
                  </span>
                  {chip ? (
                    <Chip kind={chip.kind} className="self-start !px-4 !py-1.5 !text-lg">
                      {chip.label}
                    </Chip>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      );
  }
};

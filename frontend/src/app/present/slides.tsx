import React from 'react';
import Chip from '@/app/components/chip';
import { OFFER_CHIP } from '@/lib/classResults';
import { plural } from '@/lib/plural';
import {
  biggestSplits,
  classOverview,
  offerShares,
  percent,
  type CandidateBar,
  type ClassOverview,
  type Slide,
} from '@/lib/presentSlides';
import type { ClassDebrief } from '@/types';

// Sized as the Figma "Results · present mode (projector)" frame draws them, to
// be read from the back of a lecture hall. No student names on any slide: this
// is projected to the class.

const SlideHeading: React.FC<{ title: string; subtitle: string }> = ({ title, subtitle }) => (
  <header className="flex flex-col gap-7">
    <h1 className="text-[40px] font-bold leading-[48px] tracking-[-0.4px] text-gray-900">
      {title}
    </h1>
    <p className="text-base font-bold leading-6 text-gray-500">{subtitle}</p>
  </header>
);

// The frame's one bar style for every slide: the leader in red, the rest grey.
const Bars: React.FC<{ bars: CandidateBar[] }> = ({ bars }) => (
  <ul className="flex flex-col gap-7">
    {bars.map((bar) => (
      <li key={bar.candidateId} className="flex items-center gap-6">
        <span className="w-[200px] shrink-0 truncate text-xl font-bold leading-7 text-gray-900">
          {bar.name}
        </span>
        <div className="h-9 flex-1 overflow-hidden rounded-full bg-gray-100">
          <div
            className={`h-full rounded-full ${bar.leading ? 'bg-neu-red' : 'bg-gray-400'}`}
            style={{ width: `${bar.share * 100}%` }}
          />
        </div>
        <span
          className={`w-[120px] shrink-0 text-[40px] font-bold leading-[48px] tracking-[-0.4px] ${
            bar.leading ? 'text-neu-red' : 'text-gray-500'
          }`}
        >
          {percent(bar.share)}
        </span>
      </li>
    ))}
  </ul>
);

/** "32 students · 6 groups · all picks accepted", as the frame's Picks slide reads. */
const headcount = (o: ClassOverview) =>
  `${plural(o.students, 'student')} · ${plural(o.groups, 'group')}`;

const accepted = (o: ClassOverview) =>
  o.offersMade === 0
    ? 'no picks yet'
    : o.offersAccepted === o.offersMade
      ? 'all picks accepted'
      : `${o.offersAccepted} of ${plural(o.offersMade, 'pick')} accepted`;

export const PresentSlide: React.FC<{ slide: Slide; debrief: ClassDebrief }> = ({
  slide,
  debrief,
}) => {
  const overview = classOverview(debrief);

  switch (slide) {
    case 'Picks': {
      const { bars, noOffer } = offerShares(debrief);
      return (
        <>
          <SlideHeading
            title="Which candidate did the class pick?"
            subtitle={`${headcount(overview)} · ${accepted(overview)}`}
          />
          {bars.length ? <Bars bars={bars} /> : null}
          {noOffer ? (
            <p className="text-base leading-6 text-gray-500">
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
            subtitle="Share of students who advanced each resume, closest to an even vote first"
          />
          {bars.length ? (
            <Bars bars={bars} />
          ) : (
            <p className="text-base leading-6 text-gray-500">No resume votes yet.</p>
          )}
        </>
      );
    }

    case 'Groups':
      return (
        <>
          <SlideHeading title="Where groups landed" subtitle={headcount(overview)} />
          <ul className="grid grid-cols-2 gap-6 lg:grid-cols-3">
            {debrief.groups.map((g) => {
              const chip = g.offer ? OFFER_CHIP[g.offer.status] : null;
              return (
                <li key={g.groupId} className="flex flex-col gap-2 rounded-2xl bg-gray-50 p-6">
                  <span className="text-base leading-6 text-gray-500">Group {g.groupId}</span>
                  <span className="truncate text-[28px] font-bold leading-9 text-gray-900">
                    {g.offer?.name ?? 'No offer yet'}
                  </span>
                  {chip ? (
                    <span className="self-start">
                      <Chip kind={chip.kind}>{chip.label}</Chip>
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      );
  }
};

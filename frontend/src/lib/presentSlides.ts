import type { ClassDebrief } from '@/types';

// The numbers behind the professor's present mode. Everything here is projected
// to the room, so it works from candidates and groups and never reads a
// student's name.

export const SLIDES = ['Overview', 'Offers', 'Biggest splits', 'Groups'] as const;
export type Slide = (typeof SLIDES)[number];

/** A candidate's bar on a slide. `share` is 0 to 1. */
export interface CandidateBar {
  candidateId: number;
  name: string;
  share: number;
  /** Drawn in the brand red; the rest are gray. */
  leading: boolean;
}

export interface ClassOverview {
  classId: number;
  students: number;
  groups: number;
  offersMade: number;
  offersAccepted: number;
}

export function classOverview(debrief: ClassDebrief): ClassOverview {
  const offers = debrief.groups.flatMap((g) => (g.offer ? [g.offer] : []));
  return {
    classId: debrief.classId,
    students: debrief.groups.reduce((sum, g) => sum + g.students, 0),
    groups: debrief.groups.length,
    offersMade: offers.length,
    offersAccepted: offers.filter((o) => o.status === 'accepted').length,
  };
}

export interface OfferShares {
  /** Out of the groups that made an offer, so the bars add up to 100%. */
  bars: CandidateBar[];
  noOffer: number;
}

/** Which candidate each group's final offer went to, whatever the professor decided on it. */
export function offerShares(debrief: ClassDebrief): OfferShares {
  const counts = new Map<number, { name: string; groups: number }>();
  let made = 0;
  for (const { offer } of debrief.groups) {
    if (!offer) continue;
    made++;
    const entry = counts.get(offer.candidateId) ?? { name: offer.name, groups: 0 };
    entry.groups++;
    counts.set(offer.candidateId, entry);
  }
  const top = Math.max(0, ...[...counts.values()].map((c) => c.groups));
  const bars = [...counts.entries()]
    .sort(([, a], [, b]) => b.groups - a.groups || a.name.localeCompare(b.name))
    .map(([candidateId, c]) => ({
      candidateId,
      name: c.name,
      share: c.groups / made,
      leading: c.groups === top,
    }));
  return { bars, noOffer: debrief.groups.length - made };
}

// Four bars fill the slide at projector size, as on the offers slide.
export const SPLITS_SHOWN = 4;

/**
 * The resumes the class was most divided on: every group's solo votes pooled,
 * closest to half advanced first. Ties go to the resume more students voted
 * on, since its split says more. `leading` marks the single closest one.
 */
export function biggestSplits(debrief: ClassDebrief, limit = SPLITS_SHOWN): CandidateBar[] {
  const pooled = new Map<number, { name: string; yes: number; voters: number }>();
  for (const vote of debrief.groups.flatMap((g) => g.resumeVotes)) {
    const entry = pooled.get(vote.candidateId) ?? { name: vote.name, yes: 0, voters: 0 };
    entry.yes += vote.yes;
    entry.voters += vote.voters;
    pooled.set(vote.candidateId, entry);
  }
  return [...pooled.entries()]
    .filter(([, c]) => c.voters > 0)
    .map(([candidateId, c]) => ({ candidateId, ...c, share: c.yes / c.voters }))
    .sort(
      (a, b) =>
        Math.abs(a.share - 0.5) - Math.abs(b.share - 0.5) ||
        b.voters - a.voters ||
        a.name.localeCompare(b.name)
    )
    .slice(0, limit)
    .map(({ candidateId, name, share }, i) => ({ candidateId, name, share, leading: i === 0 }));
}

/** A share as the slides print it, e.g. 0.537 -> "54%". */
export const percent = (share: number): string => `${Math.round(share * 100)}%`;

/** The slide after or before `current`, stopping at either end. */
export function stepSlide(current: number, delta: 1 | -1): number {
  return Math.min(SLIDES.length - 1, Math.max(0, current + delta));
}

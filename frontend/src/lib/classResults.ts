import type { ChipKind } from '@/app/components/chip';
import type { ClassDebrief, DebriefGroup, Offer } from '@/types';

/** How an offer's status reads wherever a group's pick is shown, as a Chip. */
export const OFFER_CHIP: Record<Offer['status'], { kind: ChipKind; label: string }> = {
  accepted: { kind: 'success', label: 'Accepted' },
  pending: { kind: 'warning', label: 'Waiting on the professor' },
  rejected: { kind: 'neutral', label: 'Declined' },
};

/** One candidate the class picked, and how many groups picked them. */
export interface PickShare {
  candidateId: number;
  name: string;
  groups: number;
  /** Rounded percent of the groups that made a pick. */
  percent: number;
  /** The student's own group picked this candidate. */
  ownPick: boolean;
}

export interface ClassResults {
  ownPick: DebriefGroup['offer'];
  ownGroupId: number | null;
  /** Groups that made an offer; the shares are out of these. */
  groupsWithPick: number;
  /** Most groups first. */
  shares: PickShare[];
  /** The most picked candidates: more than one when the top is tied. */
  classPick: PickShare[];
}

// A group's pick is its offer, whatever the professor did with it: a declined
// offer was still the candidate the group chose.
export function summarizeResults(
  debrief: ClassDebrief,
  ownGroupId: number | null | undefined
): ClassResults {
  const own = debrief.groups.find((group) => group.groupId === ownGroupId);
  const picks = debrief.groups.flatMap((group) => (group.offer ? [group.offer] : []));

  const counts = new Map<number, { name: string; groups: number }>();
  for (const pick of picks) {
    const entry = counts.get(pick.candidateId) ?? { name: pick.name, groups: 0 };
    entry.groups += 1;
    counts.set(pick.candidateId, entry);
  }

  const shares = [...counts.entries()]
    .map(([candidateId, { name, groups }]) => ({
      candidateId,
      name,
      groups,
      percent: Math.round((groups / picks.length) * 100),
      ownPick: own?.offer?.candidateId === candidateId,
    }))
    .sort((a, b) => b.groups - a.groups || a.name.localeCompare(b.name));

  const top = shares[0]?.groups ?? 0;
  return {
    ownPick: own?.offer ?? null,
    ownGroupId: own?.groupId ?? null,
    groupsWithPick: picks.length,
    shares,
    classPick: shares.filter((share) => share.groups === top && top > 0),
  };
}

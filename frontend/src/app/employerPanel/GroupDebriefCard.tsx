import React from 'react';
import { Chip, type ChipKind } from '@/app/components/chip';
import type { DebriefGroup, Offer } from '@/types';

export const OFFER_CHIP: Record<Offer['status'], { kind: ChipKind; label: string }> = {
  accepted: { kind: 'success', label: 'Hired' },
  pending: { kind: 'warning', label: 'Waiting on the professor' },
  rejected: { kind: 'brand', label: 'Offer declined' },
};

// The resume votes are a long list; the top few are what a class discusses.
const TOP_VOTES = 4;

interface GroupDebriefCardProps {
  group: DebriefGroup;
  isOwnGroup: boolean;
}

export const GroupDebriefCard: React.FC<GroupDebriefCardProps> = ({ group, isOwnGroup }) => {
  const offerChip = group.offer ? OFFER_CHIP[group.offer.status] : null;
  const topVotes = group.resumeVotes.slice(0, TOP_VOTES);

  return (
    <section
      aria-label={`Group ${group.groupId}`}
      className={`flex flex-col gap-[14px] rounded-2xl bg-white p-5 shadow-[0_6px_18px_0_rgba(20,22,27,0.06),0_1px_2px_0_rgba(20,22,27,0.04)] ${isOwnGroup ? 'border-2 border-red-600' : 'border-2 border-transparent'}`}
    >
      <header className="flex items-center gap-[10px]">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-red-600 text-[15px] font-bold leading-6 text-white">
          {group.groupId}
        </span>
        <div className="flex flex-col">
          <h2 className="text-base font-bold leading-6 text-gray-800">Group {group.groupId}</h2>
          <span className="text-[13px] leading-5 text-gray-500">
            {group.students} {group.students === 1 ? 'student' : 'students'}
          </span>
        </div>
        <div className="flex-1" />
        {isOwnGroup ? <Chip kind="brand">Your group</Chip> : null}
      </header>

      <div className="rounded-xl bg-gray-50 p-3">
        <p className="text-xs leading-4 tracking-[0.24px] text-red-700">FINAL OFFER</p>
        {group.offer && offerChip ? (
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="text-[15px] font-bold leading-6 text-gray-800">
              {group.offer.name}
            </span>
            <Chip kind={offerChip.kind}>{offerChip.label}</Chip>
          </div>
        ) : (
          <p className="mt-1 text-[13px] leading-5 text-gray-600">No offer yet</p>
        )}
      </div>

      <div className="h-px w-full bg-gray-100" />

      <div>
        <h3 className="text-xs leading-4 tracking-[0.24px] text-gray-500">RESUME VOTES</h3>
        {topVotes.length ? (
          <ul className="mt-2 flex flex-col gap-2">
            {topVotes.map((v) => (
              <li key={v.candidateId} className="flex flex-col gap-1">
                <div className="flex justify-between text-[13px] leading-5">
                  <span className="text-gray-800">{v.name}</span>
                  <span className="text-gray-500">
                    {v.yes} of {v.voters} yes
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                  <div
                    className="h-full rounded-full bg-red-600"
                    style={{ width: `${v.voters ? (v.yes / v.voters) * 100 : 0}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-[13px] leading-5 text-gray-500">No votes yet</p>
        )}
      </div>

      <div>
        <h3 className="text-xs leading-4 tracking-[0.24px] text-gray-500">INTERVIEW TOTALS</h3>
        {group.interviews.length ? (
          <ul className="mt-2 flex flex-col gap-1">
            {group.interviews.map((i) => (
              <li
                key={i.candidateId}
                className="flex items-center justify-between text-[13px] leading-5"
              >
                <span className="text-gray-800">{i.name}</span>
                {i.noShow ? (
                  <Chip kind="neutral">No show</Chip>
                ) : (
                  <span className="font-bold text-gray-800">{i.total}</span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-[13px] leading-5 text-gray-500">No interviews rated yet</p>
        )}
      </div>
    </section>
  );
};

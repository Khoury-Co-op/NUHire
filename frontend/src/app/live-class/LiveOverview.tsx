'use client';

import React, { useRef, useState } from 'react';
import { Button } from '@/app/components/button';
import { Card } from '@/app/components/card';
import Chip, { type ChipKind } from '@/app/components/chip';
import { SESSION_STAGES } from '@/app/components/session/sessionSteps';
import {
  classStats,
  needsAttention,
  progressOf,
  stageOf,
  type Attention,
  type GroupSummary,
  type StageStatus,
} from './overviewStats';
import type { LiveStudent } from '@/types';

// Stuck groups come first, so the list's head is what matters; a class where
// half the room dropped off still fits on screen.
const ATTENTION_SHOWN = 6;

function StatCard({
  label,
  value,
  detail,
  action,
}: {
  label: string;
  value: React.ReactNode;
  detail: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col gap-1 p-4">
      <p className="text-[13px] text-gray-500">{label}</p>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[32px] leading-10 font-bold text-black">{value}</p>
        {action}
      </div>
      <p className="text-xs text-gray-500">{detail}</p>
    </Card>
  );
}

const STATUS_CHIP: Record<StageStatus, { label: string; kind: ChipKind }> = {
  done: { label: 'Done', kind: 'success' },
  active: { label: 'In progress', kind: 'solid' },
  ahead: { label: 'Not reached', kind: 'neutral' },
};

function StageCard({ index, here, status }: { index: number; here: number; status: StageStatus }) {
  const chip = STATUS_CHIP[status];
  // As the Figma frame draws them: the current step white with a red border,
  // the others filled grey, and a step nobody has reached greyed out.
  return (
    <div
      className={`flex flex-col items-start gap-2 rounded-xl p-4 ${
        status === 'active' ? 'border-2 border-neu-red bg-white' : 'bg-gray-50'
      }`}
    >
      <Chip kind={chip.kind}>{chip.label}</Chip>
      <p
        className={`text-[15px] font-bold leading-6 ${
          status === 'ahead' ? 'text-gray-500' : 'text-black'
        }`}
      >
        {index + 1} · {SESSION_STAGES[index].label}
      </p>
      <p className="text-[13px] leading-5 text-gray-500">
        {here === 1 ? '1 student here' : `${here} here`}
      </p>
    </div>
  );
}

function GroupRow({
  group,
  flagged,
  onUnstick,
  onRelease,
}: {
  group: GroupSummary;
  flagged: boolean;
  onUnstick: (group: GroupSummary) => void;
  onRelease: (group: GroupSummary) => void;
}) {
  const stage = stageOf(group.step);
  const where =
    stage < SESSION_STAGES.length
      ? `Step ${stage + 1} · ${SESSION_STAGES[stage].label}`
      : 'Finished';
  // Every row splits the same way, as in the frame, so the bars line up whether
  // or not a row has an Unstick link.
  return (
    <li className="grid grid-cols-[70px_minmax(0,1fr)_minmax(0,170px)_8rem] items-center gap-3.5 py-1">
      <span className="text-[13px] font-bold leading-5 text-black">Group {group.groupId}</span>
      <span
        className="h-2 rounded-full bg-gray-100 overflow-hidden"
        role="progressbar"
        aria-label={`Group ${group.groupId} progress`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progressOf(group.step) * 100)}
      >
        <span
          className={`block h-full rounded-full ${flagged ? 'bg-warning-700' : 'bg-neu-red'}`}
          style={{ width: `${Math.max(4, progressOf(group.step) * 100)}%` }}
        />
      </span>
      <span
        className={`truncate text-[13px] leading-5 ${flagged ? 'text-warning-700' : 'text-gray-500'}`}
      >
        {where}
      </span>
      {group.canUnstick && group.next ? (
        <span className="justify-self-end text-xs font-medium text-neu-red">
          <button type="button" onClick={() => onUnstick(group)} className="hover:underline">
            Unstick
          </button>
          {/* At make offer the group can also be let through to send its own offer. */}
          {group.step === 'offer' && (
            <>
              {' · '}
              <button type="button" onClick={() => onRelease(group)} className="hover:underline">
                Release
              </button>
            </>
          )}
        </span>
      ) : (
        <span />
      )}
    </li>
  );
}

function AttentionItem({
  item,
  onUnstick,
}: {
  item: Attention;
  onUnstick: (group: GroupSummary) => void;
}) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-lg bg-warning-50 px-3 py-2.5">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-black">{item.title}</p>
        <p className="truncate text-xs text-warning-700">{item.detail}</p>
      </div>
      {item.kind === 'group' && item.group.canUnstick && item.group.next && (
        <Button size="sm" variant="neutral" onClick={() => onUnstick(item.group)}>
          Unstick
        </Button>
      )}
    </li>
  );
}

/**
 * The live view's Overview from the Figma "Professor · Live session" frame:
 * headline numbers, where the class is in the four steps, each group's
 * progress, and who needs a look.
 */
export function LiveOverview({
  students,
  groups,
  onUnstick,
  onRelease,
}: {
  students: LiveStudent[];
  groups: GroupSummary[];
  onUnstick: (group: GroupSummary) => void;
  onRelease: (group: GroupSummary) => void;
}) {
  const attentionRef = useRef<HTMLDivElement>(null);
  const [showAll, setShowAll] = useState(false);
  const stats = classStats(students, groups);
  const attention = needsAttention(groups);

  if (students.length === 0) {
    return (
      <Card className="px-4 py-10 text-center text-gray-500">
        No students in groups in this class yet.
      </Card>
    );
  }

  const notSignedIn = stats.total - stats.present;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="In session"
          value={`${stats.present}/${stats.total}`}
          detail={notSignedIn === 0 ? 'Everyone has signed in' : `${notSignedIn} not signed in yet`}
        />
        <StatCard
          label="Online now"
          value={stats.online}
          detail={
            stats.disconnected === 0
              ? 'Nobody has dropped off'
              : `${stats.disconnected} disconnected`
          }
        />
        <StatCard
          label="Groups finished"
          value={`${stats.finishedGroups}/${stats.groups}`}
          detail="Through the final pick"
        />
        <StatCard
          label="Need attention"
          value={attention.length}
          detail="Stuck, disconnected or missing"
          action={
            attention.length > 0 && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => attentionRef.current?.scrollIntoView({ behavior: 'smooth' })}
              >
                View
              </Button>
            )
          }
        />
      </div>

      <Card className="p-4">
        <h2 className="mb-3 text-base font-semibold text-black">Steps</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {SESSION_STAGES.map((stage, index) => (
            <StageCard
              key={stage.label}
              index={index}
              here={stats.perStage[index]}
              status={stats.stageStatus[index]}
            />
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 p-4">
          <h2 className="mb-2 text-base font-semibold text-black">Progress by group</h2>
          <ul>
            {groups.map((group) => (
              <GroupRow
                key={group.groupId}
                group={group}
                flagged={group.stuck}
                onUnstick={onUnstick}
                onRelease={onRelease}
              />
            ))}
          </ul>
        </Card>

        <div ref={attentionRef}>
          <Card className="p-4">
            <h2 className="mb-3 text-base font-semibold text-black">Needs attention</h2>
            {attention.length === 0 ? (
              <p className="py-4 text-center text-sm text-gray-500">Nothing needs you right now.</p>
            ) : (
              <>
                <ul className="flex flex-col gap-2">
                  {(showAll ? attention : attention.slice(0, ATTENTION_SHOWN)).map((item) => (
                    <AttentionItem key={item.key} item={item} onUnstick={onUnstick} />
                  ))}
                </ul>
                {attention.length > ATTENTION_SHOWN && (
                  <button
                    type="button"
                    onClick={() => setShowAll((all) => !all)}
                    className="mt-3 text-sm font-medium text-neu-red hover:underline"
                  >
                    {showAll ? 'Show fewer' : `Show ${attention.length - ATTENTION_SHOWN} more`}
                  </button>
                )}
              </>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

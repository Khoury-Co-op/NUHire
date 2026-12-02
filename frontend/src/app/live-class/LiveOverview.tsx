'use client';

import React, { useRef, useState } from 'react';
import { Button } from '@/app/components/button';
import { Card } from '@/app/components/card';
import { STEP_LABEL } from '@/hooks/useProgress';
import {
  STAGES,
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
    <Card className="flex flex-col gap-1 border border-gray1">
      <p className="text-[13px] text-gray3">{label}</p>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[32px] leading-10 font-bold text-black">{value}</p>
        {action}
      </div>
      <p className="text-xs text-gray3">{detail}</p>
    </Card>
  );
}

const STATUS_CHIP: Record<StageStatus, { label: string; className: string }> = {
  done: { label: 'Done', className: 'bg-liveMint/30 text-live' },
  active: { label: 'In progress', className: 'bg-northeasternRed text-white' },
  ahead: { label: 'Not reached', className: 'bg-gray1/60 text-gray4' },
};

function StageCard({ index, here, status }: { index: number; here: number; status: StageStatus }) {
  const chip = STATUS_CHIP[status];
  return (
    <div
      className={`flex flex-col gap-1 rounded-xl p-4 ${
        status === 'active' ? 'border-2 border-northeasternRed' : 'border border-gray1'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold text-black">
          {index + 1} · {STAGES[index].label}
        </p>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] ${chip.className}`}>
          {chip.label}
        </span>
      </div>
      <p className="text-xs text-gray3">{here === 1 ? '1 student here' : `${here} here`}</p>
    </div>
  );
}

function GroupRow({
  group,
  flagged,
  onUnstick,
}: {
  group: GroupSummary;
  flagged: boolean;
  onUnstick: (group: GroupSummary) => void;
}) {
  const stage = stageOf(group.step);
  const where =
    stage < STAGES.length ? `Step ${stage + 1} · ${STEP_LABEL[group.step]}` : 'Finished';
  return (
    <li className="grid grid-cols-[72px_minmax(0,1fr)_minmax(0,220px)_auto] items-center gap-3 py-1.5">
      <span className="text-sm font-semibold text-black">Group {group.groupId}</span>
      <span
        className="h-2.5 rounded-full bg-gray1/60 overflow-hidden"
        role="progressbar"
        aria-label={`Group ${group.groupId} progress`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progressOf(group.step) * 100)}
      >
        <span
          className={`block h-full rounded-full ${flagged ? 'bg-yellow-600' : 'bg-northeasternRed'}`}
          style={{ width: `${Math.max(4, progressOf(group.step) * 100)}%` }}
        />
      </span>
      <span className={`truncate text-xs ${flagged ? 'text-yellow-800' : 'text-gray3'}`}>
        {where}
      </span>
      {group.canUnstick && group.next ? (
        <button
          type="button"
          onClick={() => onUnstick(group)}
          className="text-xs font-medium text-northeasternRed hover:underline"
        >
          Unstick
        </button>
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
    <li className="flex items-center justify-between gap-3 rounded-lg bg-yellow-50 px-3 py-2.5">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-black">{item.title}</p>
        <p className="truncate text-xs text-yellow-800">{item.detail}</p>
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
}: {
  students: LiveStudent[];
  groups: GroupSummary[];
  onUnstick: (group: GroupSummary) => void;
}) {
  const attentionRef = useRef<HTMLDivElement>(null);
  const [showAll, setShowAll] = useState(false);
  const stats = classStats(students, groups);
  const attention = needsAttention(groups);
  const flagged = new Set(
    attention.flatMap((item) => (item.kind === 'group' ? [item.group.groupId] : []))
  );

  if (students.length === 0) {
    return (
      <Card className="border border-gray1 py-10 text-center text-gray3">
        No students in groups in this class yet.
      </Card>
    );
  }

  const notSignedIn = stats.total - stats.present;
  const disconnected = students.filter((s) => s.present_at !== null && !s.online).length;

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
          detail={disconnected === 0 ? 'Nobody has dropped off' : `${disconnected} disconnected`}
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

      <Card className="border border-gray1">
        <h2 className="mb-3 text-base font-semibold text-black">Steps</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {STAGES.map((stage, index) => (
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
        <Card className="lg:col-span-2 border border-gray1">
          <h2 className="mb-2 text-base font-semibold text-black">Progress by group</h2>
          <ul>
            {groups.map((group) => (
              <GroupRow
                key={group.groupId}
                group={group}
                flagged={flagged.has(group.groupId)}
                onUnstick={onUnstick}
              />
            ))}
          </ul>
        </Card>

        <div ref={attentionRef}>
          <Card className="border border-gray1">
            <h2 className="mb-3 text-base font-semibold text-black">Needs attention</h2>
            {attention.length === 0 ? (
              <p className="py-4 text-center text-sm text-gray3">Nothing needs you right now.</p>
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
                    className="mt-3 text-sm font-medium text-northeasternRed hover:underline"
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

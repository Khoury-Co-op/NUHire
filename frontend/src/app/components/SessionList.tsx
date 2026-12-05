import type { ReactNode } from 'react';
import Chip from '@/app/components/chip';
import { Spinner } from '@/app/components/spinner';
import type { SessionsState } from '@/lib/sessions';
import type { ClassSession } from '@/types';

const MODE_LABEL: Record<ClassSession['mode'], string> = {
  instructor: 'Instructor-paced',
  self: 'Self-paced',
};

const startedAt = (session: ClassSession) =>
  new Date(session.startedAt).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

function SessionStatus({ session }: { session: ClassSession }) {
  if (session.status === 'live') return <Chip kind="success">Live now</Chip>;
  if (session.resultsReleasedAt) return <Chip kind="info">Results released</Chip>;
  return <Chip>Ended</Chip>;
}

/** Sessions as rows, or what stands in for them while loading, failed or empty. */
export function SessionList({
  sessions,
  showClass,
  empty,
}: {
  sessions: SessionsState;
  showClass?: boolean;
  empty: ReactNode;
}) {
  if (sessions === undefined)
    return (
      <div className="flex justify-center py-6">
        <Spinner label="Loading sessions" />
      </div>
    );
  if (sessions === null)
    return (
      <p className="py-6 text-center text-gray-500">
        Sessions could not be loaded. Trying again shortly.
      </p>
    );
  if (sessions.length === 0) return <>{empty}</>;

  return (
    <ul className="divide-y divide-gray-200 border-y border-gray-200">
      {sessions.map((session) => (
        <li key={session.id} className="flex items-center justify-between gap-4 py-3">
          <p>
            <span className="font-semibold text-black">{startedAt(session)}</span>
            <span className="ml-3 text-sm text-gray-500">
              {showClass && `Class ${session.classId} · `}
              {MODE_LABEL[session.mode]}
            </span>
          </p>
          <SessionStatus session={session} />
        </li>
      ))}
    </ul>
  );
}

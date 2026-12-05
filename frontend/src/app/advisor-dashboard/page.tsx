'use client';
export const dynamic = 'force-dynamic';
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import NavbarAdmin from '@/app/components/navbar-admin';
import { useSocket } from '@/app/components/socketContext';
import { useAuth } from '@/app/components/AuthContext';
import { PageLoader, Spinner } from '@/app/components/spinner';
import { Button } from '@/app/components/button';
import { Card } from '@/app/components/card';
import Chip from '@/app/components/chip';
import { useModeratorClasses } from '@/hooks/useModeratorClasses';
import { ManageClassPanel } from '@/app/components/ManageClassPanel';
import { SessionList } from '@/app/components/SessionList';
import { useClassSessions } from '@/hooks/useClassSessions';
import { liveSession, pastSessions, type SessionsState } from '@/lib/sessions';
import { plural } from '@/lib/plural';
import type { ClassOverview } from '@/types';

const count = (list: unknown[] | null, word: string) =>
  list ? plural(list.length, word) : `— ${word}s`;

// Nothing until the class's sessions have loaded, so a live class never flashes "No session".
function SessionChip({ sessions }: { sessions: SessionsState }) {
  if (!sessions) return <span />;
  return liveSession(sessions) ? <Chip kind="success">Live now</Chip> : <Chip>No session</Chip>;
}

function ClassCard({
  overview,
  sessions,
  selected,
  onManage,
}: {
  overview: ClassOverview;
  sessions: SessionsState;
  selected: boolean;
  onManage: () => void;
}) {
  const router = useRouter();
  return (
    <Card
      tone={selected ? 'highlighted' : 'default'}
      aria-current={selected ? 'true' : undefined}
      className="flex flex-col gap-4 p-6"
    >
      <div className="flex justify-between">
        <SessionChip sessions={sessions} />
        <Chip>CRN {overview.crn}</Chip>
      </div>
      <div>
        <h2 className="text-xl font-semibold text-black">Class {overview.crn}</h2>
        <p className="text-sm text-gray-500">
          {count(overview.students, 'student')} · {count(overview.groups, 'group')}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Button
          size="sm"
          className="w-full"
          onClick={() => router.push(`/live-class?class=${overview.crn}`)}
        >
          Open live view
        </Button>
        <Button size="sm" variant="secondary" className="w-full" onClick={onManage}>
          Manage class
        </Button>
      </div>
    </Card>
  );
}

const Dashboard = () => {
  const router = useRouter();
  const socket = useSocket();
  const { user, loading: userloading } = useAuth();
  const isAdmin = user?.affiliation === 'admin';
  const { classes, loading, error, retry } = useModeratorClasses(isAdmin ? user?.email : undefined);
  const [selectedCrn, setSelectedCrn] = useState<number | null>(null);
  const selected = classes.find((c) => c.crn === selectedCrn) ?? classes[0];
  const sessions = useClassSessions(classes.map((c) => c.crn));

  const manage = (crn: number) => {
    setSelectedCrn(crn);
    document.getElementById('manage-class')?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (!socket || !user?.email) return;

    socket.emit('adminOnline', { adminEmail: user.email });
  }, [socket, user?.email]);

  useEffect(() => {
    if (!userloading && !isAdmin) router.push('/');
  }, [userloading, isAdmin, router]);

  if (userloading || !isAdmin) {
    return <PageLoader />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <NavbarAdmin />
      <main className="max-w-[1248px] mx-auto px-6 pt-10 pb-16">
        <h1 className="text-[40px] leading-[48px] font-bold text-black">Your classes</h1>
        <p className="mt-1.5 text-gray-600">One live session per class. Past sessions are saved.</p>

        <section aria-label="Classes" className="mt-6">
          {loading && classes.length === 0 ? (
            <Card className="flex flex-col items-center gap-3 px-4 py-12">
              <Spinner label="Loading your classes" />
              <p className="text-gray-500">Loading your classes…</p>
            </Card>
          ) : error ? (
            <Card className="flex flex-col items-center gap-4 px-4 py-12 text-center">
              <p className="text-black font-semibold">Your classes could not be loaded.</p>
              <p className="text-sm text-gray-500">Check your connection and try again.</p>
              <Button size="sm" onClick={retry}>
                Retry
              </Button>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {classes.map((overview) => (
                <ClassCard
                  key={overview.crn}
                  overview={overview}
                  sessions={sessions.get(overview.crn)}
                  selected={overview.crn === selected?.crn}
                  onManage={() => manage(overview.crn)}
                />
              ))}
              <div className="flex flex-col items-center justify-center gap-1 p-6 min-h-[200px] rounded-2xl border-2 border-dashed border-gray-200 text-center">
                <span className="text-2xl text-gray-400" aria-hidden>
                  +
                </span>
                <p className="font-semibold text-gray-500">
                  {classes.length === 0 ? 'No classes yet' : 'Add a class'}
                </p>
                <p className="text-sm text-gray-500">A NUHire admin adds new classes for you.</p>
              </div>
            </div>
          )}
        </section>

        {!error && selected && (
          <ManageClassPanel
            overview={selected}
            sessions={sessions.get(selected.crn)}
            onRetry={retry}
            refreshing={loading}
          />
        )}

        <Card className="mt-6 p-6">
          <h2 className="text-lg font-semibold text-black">Past sessions</h2>
          <div className="mt-3">
            <SessionList
              sessions={loading ? undefined : pastSessions(classes.map((c) => sessions.get(c.crn)))}
              showClass
              empty={
                <div className="border-t border-gray-200 pt-6 pb-2 text-center">
                  <p className="text-gray-500">No past sessions yet.</p>
                  <p className="text-sm text-gray-500">Finished sessions will be listed here.</p>
                </div>
              }
            />
          </div>
        </Card>
      </main>
    </div>
  );
};

export default Dashboard;

'use client';
export const dynamic = 'force-dynamic';
import { API_BASE_URL } from '@/lib/api';
import Link from 'next/link';
import { Button, buttonClass } from '@/app/components/button';
import Chip from '@/app/components/chip';
import { useResultsRelease } from '@/hooks/useResultsRelease';
import React, { useEffect, useRef, useState } from 'react';
import NavbarAdmin from '@/app/components/navbar-admin';
import Popup from '@/app/components/popup';
import { useAuth } from '@/app/components/AuthContext';
import { useSocket } from '@/app/components/socketContext';
import { PageLoader } from '@/app/components/spinner';
import { STEP_LABEL } from '@/hooks/useProgress';
import { useModeratorClassList } from '@/hooks/useModeratorClassList';
import Tabs from '@/app/components/tabs';
import type { LiveStudent, Step } from '@/types';
import { StudentsTab } from './StudentsTab';
import { LiveOverview } from './LiveOverview';
import { displayName } from '@/lib/displayName';
import { summarizeGroups, waitingOn, type GroupSummary } from './overviewStats';

const LiveClass = () => {
  const { user, loading: userloading } = useAuth();
  const socket = useSocket();
  const [selectedClass, setSelectedClass] = useState('');
  const [tab, setTab] = useState<'overview' | 'students'>('overview');
  const [students, setStudents] = useState<LiveStudent[]>([]);
  const [groupSteps, setGroupSteps] = useState<Record<number, Step>>({});
  const [refreshKey, setRefreshKey] = useState(0);
  // The target is fixed when the dialog opens. Recomputing it on Confirm could
  // skip a step if the group moved on while the dialog was open.
  const [unstick, setUnstick] = useState<{
    classId: string;
    groupId: number;
    from: Step;
    to: Step;
  } | null>(null);
  // Set when a refresh fails, so a stale board doesn't look current.
  const [refreshError, setRefreshError] = useState(false);
  // Polls and socket refreshes overlap; only the newest response may land.
  const latestRequest = useRef(0);
  const [overriding, setOverriding] = useState(false);
  // The group whose make-offer confirm gate the professor is about to open.
  const [releasing, setReleasing] = useState<{ classId: string; groupId: number } | null>(null);
  const [popup, setPopup] = useState<{ headline: string; message: string } | null>(null);
  const { classes } = useModeratorClassList(user?.email, setPopup);
  const results = useResultsRelease(selectedClass || null);
  const [confirmingRelease, setConfirmingRelease] = useState(false);

  // Opens the class named in ?class=, which is how leaving present mode keeps
  // the same class open.
  useEffect(() => {
    const crn = new URLSearchParams(window.location.search).get('class');
    if (crn) setSelectedClass(crn);
  }, []);

  // Polled as well as refreshed over the socket, so a dropped socket cannot leave the page stale.
  useEffect(() => {
    if (!selectedClass) return;
    let cancelled = false;

    const fetchLiveClass = async () => {
      const requestId = ++latestRequest.current;
      try {
        const response = await fetch(`${API_BASE_URL}/groups/live/${selectedClass}`, {
          credentials: 'include',
        });
        if (!response.ok) throw new Error(`live ${response.status}`);
        const data: LiveStudent[] = await response.json();

        const groupIds = [...new Set(data.map((student) => student.group_id))];
        const steps = await Promise.all(
          groupIds.map(async (groupId) => {
            const progressResponse = await fetch(
              `${API_BASE_URL}/groups/getProgress/${selectedClass}/${groupId}`,
              { credentials: 'include' }
            );
            if (!progressResponse.ok) throw new Error(`getProgress ${progressResponse.status}`);
            const { progress }: { progress: Step } = await progressResponse.json();
            return [groupId, progress] as const;
          })
        );

        if (cancelled || requestId !== latestRequest.current) return;
        setStudents(data);
        setGroupSteps(Object.fromEntries(steps));
        setRefreshError(false);
      } catch (error) {
        console.error('Error fetching live class:', error);
        if (!cancelled && requestId === latestRequest.current) setRefreshError(true);
      }
    };

    fetchLiveClass();
    const timer = setInterval(fetchLiveClass, 10000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [selectedClass, refreshKey]);

  // Re-join on every connect; a reconnected socket is in no rooms.
  useEffect(() => {
    if (!socket || !user?.email) return;

    const joinAdminRoom = () => socket.emit('adminOnline', { adminEmail: user.email });

    // A class-wide step change sends ~30 events. Refresh once after they settle,
    // and only for the class on screen.
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    const handleProgressUpdated = (data?: { crn?: number | string }) => {
      if (data?.crn !== undefined && String(data.crn) !== selectedClass) return;
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => setRefreshKey((key) => key + 1), 1000);
    };

    if (socket.connected) joinAdminRoom();
    socket.on('connect', joinAdminRoom);
    socket.on('progressUpdated', handleProgressUpdated);

    return () => {
      clearTimeout(refreshTimer);
      socket.off('connect', joinAdminRoom);
      socket.off('progressUpdated', handleProgressUpdated);
    };
  }, [socket, user?.email, selectedClass]);

  // The target is fixed here, when the dialog opens, not on Confirm.
  const openUnstick = (group: GroupSummary) => {
    if (!group.next) return;
    setUnstick({
      classId: selectedClass,
      groupId: group.groupId,
      from: group.step,
      to: group.next,
    });
  };

  // Show the new group straight away, then reload so the step and gates follow.
  const handleMoved = (studentId: number, groupId: number) => {
    setStudents((current) =>
      current.map((student) =>
        student.id === studentId ? { ...student, group_id: groupId } : student
      )
    );
    setRefreshKey((key) => key + 1);
  };

  // Both teacher overrides: post, say how it went, close the dialog, refresh.
  const runOverride = async (
    path: string,
    body: Record<string, unknown>,
    success: string,
    failure: string
  ) => {
    setOverriding(true);
    try {
      const response = await fetch(`${API_BASE_URL}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      setPopup(
        response.ok
          ? { headline: 'Success', message: success }
          : { headline: 'Error', message: data.error || failure }
      );
    } catch (error) {
      console.error(`Error calling ${path}:`, error);
      setPopup({ headline: 'Error', message: failure });
    } finally {
      setOverriding(false);
      setUnstick(null);
      setReleasing(null);
      setRefreshKey((key) => key + 1);
    }
  };

  const handleUnstick = () => {
    if (!unstick) return;
    const { classId, groupId, to } = unstick;
    return runOverride(
      '/groups/force-advance',
      { class_id: classId, group_id: groupId, target_step: to },
      `Group ${groupId} moved to ${STEP_LABEL[to]}.`,
      'Failed to unstick group.'
    );
  };

  const handleReleaseOfferGate = () => {
    if (!releasing) return;
    const { classId, groupId } = releasing;
    return runOverride(
      '/groups/release-offer-gate',
      { class_id: classId, group_id: groupId },
      `Group ${groupId} can make its offer now.`,
      'Failed to release the group.'
    );
  };

  if (userloading) {
    return <PageLoader />;
  }

  if (!user || user.affiliation !== 'admin') {
    return <div>This account is not authorized for this page</div>;
  }

  const groups = summarizeGroups(students, groupSteps);
  const anyFinished = groups.some((group) => group.step === 'employer');
  const unstickWaiting = unstick
    ? waitingOn(students, unstick.groupId, groupSteps[unstick.groupId])
    : [];

  return (
    <div className="flex flex-col min-h-screen bg-gray-50">
      <NavbarAdmin />
      <main className="w-full max-w-[1248px] mx-auto px-6 pt-10 pb-16">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-sm text-gray-500">Live view</p>
            <h1 className="text-[40px] leading-[48px] font-bold text-black">
              {selectedClass ? `Class ${selectedClass}` : 'Pick a class'}
            </h1>
          </div>
          <div className="flex items-end gap-3">
            {selectedClass && (
              <Link href={`/present?class=${selectedClass}`} className={buttonClass('secondary')}>
                Present mode
              </Link>
            )}
            {/* Offered once a group has finished, so results aren't released mid-activity. */}
            {selectedClass &&
              (results.released || anyFinished) &&
              (results.released ? (
                <span className="pb-3">
                  <Chip kind="success">Results released</Chip>
                </span>
              ) : (
                <Button
                  onClick={() => setConfirmingRelease(true)}
                  disabled={results.released === null}
                >
                  Release results
                </Button>
              ))}
            <label className="flex flex-col gap-1 text-sm text-gray-500">
              Class
              <select
                value={selectedClass}
                onChange={(e) => {
                  setSelectedClass(e.target.value);
                  setStudents([]);
                  setGroupSteps({});
                }}
                className="min-w-[240px] rounded-lg border border-gray-200 bg-white p-2.5 text-black shadow-card"
              >
                <option value="">Choose a class...</option>
                {classes.map((cls) => (
                  <option key={cls.crn} value={cls.crn}>
                    {cls.class_name} (CRN {cls.crn})
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {refreshError && (
          <p role="alert" className="mb-4 p-3 rounded-lg bg-red-100 text-red-700 text-sm">
            Could not refresh the board. What you see may be out of date; retrying every 10 seconds.
          </p>
        )}

        {selectedClass && (
          <Tabs
            selected={tab}
            onSelect={setTab}
            tabs={[
              {
                id: 'overview',
                label: 'Overview',
                content: (
                  <LiveOverview
                    students={students}
                    groups={groups}
                    onUnstick={openUnstick}
                    onRelease={(group) =>
                      setReleasing({ classId: selectedClass, groupId: group.groupId })
                    }
                  />
                ),
              },
              {
                id: 'students',
                label: 'Students',
                content: (
                  <StudentsTab classId={selectedClass} students={students} onMoved={handleMoved} />
                ),
              },
            ]}
          />
        )}
      </main>

      {unstick && (
        <Popup
          headline={`Unstick Group ${unstick.groupId}?`}
          message={`Everyone in the group is marked done with ${STEP_LABEL[unstick.from]} and moved on to ${STEP_LABEL[unstick.to]}. No work is deleted.${
            unstickWaiting.length > 0
              ? ` Not finished yet: ${unstickWaiting.map(displayName).join(', ')}.`
              : ''
          }`}
          onDismiss={() => setUnstick(null)}
          onConfirm={handleUnstick}
          confirmLabel={overriding ? 'Moving...' : 'Unstick'}
          busy={overriding}
        />
      )}

      {releasing && (
        <Popup
          headline={`Let Group ${releasing.groupId} make an offer?`}
          message="The group stays on Make Offer and can send its offer without every member confirming the candidate. No work is deleted."
          onDismiss={() => setReleasing(null)}
          onConfirm={handleReleaseOfferGate}
          confirmLabel={overriding ? 'Releasing...' : 'Let them'}
          busy={overriding}
        />
      )}

      {confirmingRelease && (
        <Popup
          headline="Release the results?"
          message="Every student in this class sees the class results on their Results page. This can't be undone."
          onDismiss={() => setConfirmingRelease(false)}
          onConfirm={async () => {
            await results.release();
            setConfirmingRelease(false);
          }}
          confirmLabel={results.busy ? 'Releasing...' : 'Release'}
          busy={results.busy}
        />
      )}

      {results.error && (
        <Popup headline="Error" message={results.error} onDismiss={results.clearError} />
      )}

      {popup && (
        <Popup headline={popup.headline} message={popup.message} onDismiss={() => setPopup(null)} />
      )}
    </div>
  );
};

export default LiveClass;

'use client';
export const dynamic = 'force-dynamic';
import { API_BASE_URL } from '@/lib/api';
import Link from 'next/link';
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
  const [unsticking, setUnsticking] = useState(false);
  const [popup, setPopup] = useState<{ headline: string; message: string } | null>(null);
  const { classes } = useModeratorClassList(user?.email, setPopup);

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

  const handleUnstick = async () => {
    if (!unstick) return;
    const { groupId, to: targetStep } = unstick;

    setUnsticking(true);
    try {
      const response = await fetch(`${API_BASE_URL}/groups/force-advance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          class_id: unstick.classId,
          group_id: groupId,
          target_step: targetStep,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        setPopup({
          headline: 'Success',
          message: `Group ${groupId} moved to ${STEP_LABEL[targetStep]}.`,
        });
      } else {
        setPopup({ headline: 'Error', message: data.error || 'Failed to unstick group.' });
      }
    } catch (error) {
      console.error('Error unsticking group:', error);
      setPopup({ headline: 'Error', message: 'Failed to unstick group.' });
    } finally {
      setUnsticking(false);
      setUnstick(null);
      setRefreshKey((key) => key + 1);
    }
  };

  if (userloading) {
    return <PageLoader />;
  }

  if (!user || user.affiliation !== 'admin') {
    return <div>This account is not authorized for this page</div>;
  }

  const groups = summarizeGroups(students, groupSteps);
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
              <Link
                href={`/present?class=${selectedClass}`}
                className="px-4 py-2 rounded-full border-2 border-red-600 text-red-600 font-medium hover:bg-red-600 hover:text-white"
              >
                Present mode
              </Link>
            )}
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
                  <LiveOverview students={students} groups={groups} onUnstick={openUnstick} />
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
          confirmLabel={unsticking ? 'Moving...' : 'Unstick'}
          busy={unsticking}
        />
      )}

      {popup && (
        <Popup headline={popup.headline} message={popup.message} onDismiss={() => setPopup(null)} />
      )}
    </div>
  );
};

export default LiveClass;

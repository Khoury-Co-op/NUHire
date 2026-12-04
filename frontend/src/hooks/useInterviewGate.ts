'use client';

import { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL } from '@/lib/api';
import { groupDone } from '@/lib/interviewRating';
import { STEP_TO_ROUTE } from '@/hooks/useProgress';
import { useSocket } from '@/app/components/socketContext';
import { useProgressManager } from '@/app/components/progress';
import type { User } from '@/types';

const POLL_MS = 5000;

type GroupEvent = { groupId: number; classId: number };

// The interview step's group gate. Joins the group room on every connect,
// follows the group (or the professor's Unstick) to make offer on moveGroup,
// and tracks how many present members have finished. The count arrives as
// interviewStatusUpdated, and while this student waits it is also polled,
// since that event is one emit at one instant and a socket that was down
// never sees it.
export function useInterviewGate(user: User | null, finished: boolean) {
  const socket = useSocket();
  const { updateProgress } = useProgressManager();
  const [count, setCount] = useState(0);
  const [total, setTotal] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const released = groupDone(count, total);
  const groupId = user?.group_id;
  const classId = user?.class;

  const refresh = useCallback(async () => {
    // A student with no group has nothing to count. Without this the query
    // string would carry the text "null" and the API would count group "null".
    if (!groupId || !classId) return;
    try {
      const query = new URLSearchParams({ group_id: String(groupId), class_id: String(classId) });
      const [finishedRes, sizeRes] = await Promise.all([
        fetch(`${API_BASE_URL}/interview/status/finished-count?${query}`, {
          credentials: 'include',
        }),
        fetch(`${API_BASE_URL}/interview/group-size/${groupId}/${classId}`, {
          credentials: 'include',
        }),
      ]);
      if (!finishedRes.ok || !sizeRes.ok) throw new Error('Reading the interview gate failed');
      const { finishedCount }: { finishedCount: number } = await finishedRes.json();
      const { count: size }: { count: number } = await sizeRes.json();
      setCount(finishedCount);
      setTotal(size);
    } catch (err) {
      console.error('Failed to read the interview gate:', err);
    }
  }, [groupId, classId]);

  const goToOffer = useCallback(async () => {
    if (!user) return;
    setLeaving(true);
    // Wait for the write so POST /offers sees the offer step. Navigate even if
    // it failed so the student is not stranded.
    try {
      await updateProgress(user, 'offer');
    } catch (err) {
      console.error('Error updating progress after interviews:', err);
    }
    localStorage.setItem('progress', 'offer');
    window.location.href = STEP_TO_ROUTE.offer;
  }, [user, updateProgress]);

  const continueToOffer = () => {
    if (!socket || !user) return;
    socket.emit('moveGroup', {
      groupId: user.group_id,
      classId: user.class,
      targetPage: STEP_TO_ROUTE.offer,
    });
    goToOffer();
  };

  useEffect(() => {
    if (!socket || !user?.email || !groupId || !classId) return;
    // A reconnected socket has a new id and is in no rooms, and a teammate who
    // finished while it was down is already in the count, so both are redone
    // on every connect.
    const roomId = `group_${groupId}_class_${classId}`;
    const announce = () => {
      socket.emit('joinGroup', roomId);
      socket.emit('studentOnline', { studentId: user.email });
      refresh();
    };
    const ours = (event: GroupEvent) => event.groupId === groupId && event.classId == classId;
    const onMoveGroup = (event: GroupEvent & { targetPage: string }) => {
      if (ours(event) && event.targetPage === STEP_TO_ROUTE.offer) goToOffer();
    };
    const onStatus = (status: { count: number; total: number }) => {
      setCount(status.count);
      setTotal(status.total);
    };
    const onMembersChanged = (event: GroupEvent) => {
      if (ours(event)) refresh();
    };

    if (socket.connected) announce();
    socket.on('connect', announce);
    socket.on('moveGroup', onMoveGroup);
    socket.on('interviewStatusUpdated', onStatus);
    socket.on('studentAddedToGroup', onMembersChanged);
    socket.on('studentRemovedFromGroup', onMembersChanged);
    return () => {
      socket.off('connect', announce);
      socket.off('moveGroup', onMoveGroup);
      socket.off('interviewStatusUpdated', onStatus);
      socket.off('studentAddedToGroup', onMembersChanged);
      socket.off('studentRemovedFromGroup', onMembersChanged);
    };
  }, [socket, user?.email, groupId, classId, refresh, goToOffer]);

  useEffect(() => {
    if (!finished || released) return;
    refresh();
    const poll = setInterval(refresh, POLL_MS);
    return () => clearInterval(poll);
  }, [finished, released, refresh]);

  return { count, total, released, leaving, continueToOffer };
}

'use client';

import { useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '@/lib/api';
import { useSocket } from '@/app/components/socketContext';
import type { BarrierStatus, User } from '@/types';

// Joins the group room, announces this student's finish once `finished` is
// true, and reports when the group's resume-review barrier has released.
//
// A socket that reconnects gets a new id and is in no rooms, and a finish sent
// while the API was down is lost, so both are sent again on every connect. The
// release is one emit at one instant, so the barrier is also polled.
export function useResReviewBarrier(user: User | null, finished: boolean) {
  const socket = useSocket();
  const [released, setReleased] = useState(false);
  const finishedRef = useRef(finished);
  useEffect(() => {
    finishedRef.current = finished;
  }, [finished]);

  useEffect(() => {
    if (!socket || !user?.email) return;
    const roomId = `group_${user.group_id}_class_${user.class}`;
    const announce = () => {
      socket.emit('studentOnline', { studentId: user.email });
      socket.emit('joinGroup', roomId);
      if (finishedRef.current) socket.emit('userCompletedResReview', { groupId: user.group_id });
    };
    if (socket.connected) announce();
    socket.on('connect', announce);
    return () => {
      socket.off('connect', announce);
    };
  }, [socket, user?.email, user?.group_id, user?.class]);

  // Step_Completion keeps the first finish, so a repeat after a refresh is harmless.
  useEffect(() => {
    if (!socket || !user || !finished) return;
    socket.emit('userCompletedResReview', { groupId: user.group_id });
  }, [socket, user, finished]);

  useEffect(() => {
    if (!socket) return;
    const onReleased = () => setReleased(true);
    socket.on('groupCompletedResReview', onReleased);
    return () => {
      socket.off('groupCompletedResReview', onReleased);
    };
  }, [socket]);

  useEffect(() => {
    if (!finished || released || !user?.group_id || !user.class) return;
    const check = async () => {
      try {
        const response = await fetch(
          `${API_BASE_URL}/groups/barrier-status/${user.class}/${user.group_id}`,
          { credentials: 'include' }
        );
        if (!response.ok) return;
        const status = (await response.json()) as BarrierStatus;
        if (status.released) setReleased(true);
      } catch (err) {
        console.error('Failed to read the resume-review barrier:', err);
      }
    };
    check();
    const poll = setInterval(check, 5000);
    return () => clearInterval(poll);
  }, [finished, released, user?.group_id, user?.class]);

  return released;
}

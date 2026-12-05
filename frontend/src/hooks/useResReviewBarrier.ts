'use client';

import { useEffect, useRef, useState } from 'react';
import { useSocket } from '@/app/components/socketContext';
import type { User } from '@/types';
import { useBarrierReleased } from './useBarrierReleased';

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

  const polled = useBarrierReleased('res_1', user?.class, user?.group_id, finished && !released);

  return released || polled;
}

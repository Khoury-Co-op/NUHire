'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { useAuth } from '@/app/components/AuthContext';
import { useSocket } from '@/app/components/socketContext';
import type { GroupChangedEvent } from '@/types';

type GroupSocket = Pick<Socket, 'on' | 'off'> & { io: Pick<Socket['io'], 'on' | 'off'> };

// Every student page builds its group room and its group data from the user
// in AuthContext. When the professor moves a student, the server moves their
// socket and sends `groupChanged`; re-reading the user then carries every page
// over to the new group, as a reload would, without one.
//
// A move made while the socket was down sent its event nowhere, so the user is
// re-read on every reconnect as well. The new handshake already carries the
// new group; only this page's copy of the user is stale. `classChanged` (the
// student joined another class by code, maybe in another tab) re-reads too.
export function watchGroupChanges(
  socket: GroupSocket,
  onMoved: (event: GroupChangedEvent) => void,
  reread: () => void
): () => void {
  socket.on('groupChanged', onMoved);
  socket.on('classChanged', reread);
  socket.io.on('reconnect', reread);
  return () => {
    socket.off('groupChanged', onMoved);
    socket.off('classChanged', reread);
    socket.io.off('reconnect', reread);
  };
}

// The move this student has not dismissed yet, for the notice that tells them.
export function useGroupChange(): { moved: GroupChangedEvent | null; dismiss: () => void } {
  const socket = useSocket();
  const { refetchUser } = useAuth();
  const [moved, setMoved] = useState<GroupChangedEvent | null>(null);

  useEffect(() => {
    if (!socket) return;
    return watchGroupChanges(
      socket,
      (event) => {
        setMoved(event);
        refetchUser();
      },
      () => {
        refetchUser();
      }
    );
  }, [socket, refetchUser]);

  const dismiss = useCallback(() => setMoved(null), []);
  return { moved, dismiss };
}

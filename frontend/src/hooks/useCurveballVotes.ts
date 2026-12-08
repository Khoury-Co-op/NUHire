'use client';

import { useEffect } from 'react';
import { useSocket } from '@/app/components/socketContext';
import { CURVEBALL_COLUMN, NO_SHOW_SCORE } from '@/lib/ratings';
import type { User } from '@/types';

interface PresetVote {
  classId: number;
  groupId: number;
  vote: {
    professionalPresence?: number;
    qualityOfAnswer?: number;
    personality?: number;
    overall?: number;
  };
  isNoShow: boolean;
  candidateId: number;
}

// A professor's curveball during interviews (a preset score, or a No Show)
// reaches the group as updateRatingsWithPresetFrontend, and each student's
// page hands it back as sentPresetVotes, which adds it to the group's
// InterviewPopup scores that make offer reads. Only while `enabled`, so a
// student with nothing to interview does not record one.
export function useCurveballVotes(user: User | null, enabled: boolean) {
  const socket = useSocket();

  useEffect(() => {
    if (!socket || !user || !enabled) return;

    const onPreset = ({ classId, groupId, vote, isNoShow, candidateId }: PresetVote) => {
      const score = (value: number | undefined) => (isNoShow ? NO_SHOW_SCORE : value || 0);
      socket.emit('sentPresetVotes', {
        student_id: user.id,
        group_id: groupId,
        class: classId,
        [CURVEBALL_COLUMN.overall]: score(vote.overall),
        [CURVEBALL_COLUMN.professionalPresence]: score(vote.professionalPresence),
        [CURVEBALL_COLUMN.qualityOfAnswer]: score(vote.qualityOfAnswer),
        [CURVEBALL_COLUMN.personality]: score(vote.personality),
        candidate_id: candidateId,
      });
    };

    socket.on('updateRatingsWithPresetFrontend', onPreset);
    return () => {
      socket.off('updateRatingsWithPresetFrontend', onPreset);
    };
  }, [socket, user, enabled]);
}

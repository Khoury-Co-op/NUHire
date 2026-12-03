'use client';

import React, { useEffect, useState } from 'react';
import { API_BASE_URL } from '@/lib/api';
import { reassignStudent } from '@/lib/reassignStudent';
import { Button } from '@/app/components/button';
import { Card } from '@/app/components/card';
import { Modal } from '@/app/components/modal';
import { Spinner } from '@/app/components/spinner';
import type { LiveStudent } from '@/types';
import { displayName } from '@/lib/displayName';

interface MoveGroupDialogProps {
  classId: string;
  student: LiveStudent;
  onDismiss: () => void;
  onMoved: (groupId: number) => void;
}

// Every group in the class, including empty ones the live roster cannot show.
function useClassGroupIds(classId: string) {
  const [groups, setGroups] = useState<number[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    fetch(`${API_BASE_URL}/groups?class=${classId}`, { credentials: 'include' })
      .then((response) => {
        if (!response.ok) throw new Error(`groups ${response.status}`);
        return response.json() as Promise<number[]>;
      })
      .then((ids) => {
        if (!cancelled) setGroups(ids.map(Number));
      })
      .catch((error) => {
        console.error('Error loading groups:', error);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [classId, attempt]);

  return { groups, failed, retry: () => setAttempt((n) => n + 1) };
}

export function MoveGroupDialog({ classId, student, onDismiss, onMoved }: MoveGroupDialogProps) {
  const name = displayName(student);
  const from = student.group_id;
  const { groups, failed, retry } = useClassGroupIds(classId);
  const [target, setTarget] = useState<number | null>(null);
  const [moving, setMoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const choices = groups?.filter((id) => id !== from) ?? [];

  const move = async () => {
    if (target === null) return;
    setMoving(true);
    setError(null);
    const failure = await reassignStudent(student.email, target, classId);
    if (failure === null) {
      onMoved(target);
      return;
    }
    setError(failure);
    setMoving(false);
  };

  let picker: React.ReactNode;
  if (failed) {
    picker = (
      <div className="flex items-center gap-3">
        <p className="text-black">The groups could not be loaded.</p>
        <Button size="sm" variant="brandOutline" onClick={retry}>
          Retry
        </Button>
      </div>
    );
  } else if (!groups) {
    picker = <Spinner label="Loading groups" />;
  } else if (choices.length === 0) {
    picker = <p className="text-gray3">This class has no other group to move to.</p>;
  } else {
    picker = (
      <div role="radiogroup" aria-label="Move to" className="flex flex-wrap gap-2">
        {choices.map((id) => (
          <Button
            key={id}
            size="sm"
            role="radio"
            aria-checked={target === id}
            variant={target === id ? 'neutralActive' : 'neutral'}
            disabled={moving}
            onClick={() => setTarget(id)}
          >
            Group {id}
          </Button>
        ))}
      </div>
    );
  }

  return (
    <Modal label={`Move ${name}`} onDismiss={moving ? undefined : onDismiss}>
      <Card tone="highlighted" padding="lg" className="w-[440px] max-w-full flex flex-col gap-4">
        <h2 className="text-2xl font-semibold text-black">Move {name}</h2>
        <p className="text-black">
          {name} is in Group {from}. Pick the group to move them to.
        </p>
        {picker}
        {target !== null && (
          <p className="text-sm text-gray4">
            Their finished steps and confirmations from Group {from} are cleared, so moving them
            back later starts those over.
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-northeasternRed">
            {error}
          </p>
        )}
        <div className="flex gap-4">
          <Button variant="brandOutline" className="flex-1" onClick={onDismiss} disabled={moving}>
            Cancel
          </Button>
          <Button className="flex-1" onClick={move} disabled={target === null} busy={moving}>
            {target === null ? 'Move' : `Move to Group ${target}`}
          </Button>
        </div>
      </Card>
    </Modal>
  );
}

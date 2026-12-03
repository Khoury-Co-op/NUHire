'use client';

import React, { useState } from 'react';
import { Button } from '@/app/components/button';
import { Card } from '@/app/components/card';
import Chip from '@/app/components/chip';
import { STEP_LABEL } from '@/hooks/useProgress';
import type { LiveStudent } from '@/types';
import { MoveGroupDialog } from '@/app/components/MoveGroupDialog';
import { displayName, initialOf } from '@/lib/displayName';
import { presenceOf } from './liveStudent';

// Student, group, step, status.
const COLUMNS = 'grid grid-cols-[minmax(0,1fr)_80px_170px_100px] gap-3 items-center';

function Avatar({
  student,
  strong,
  large,
}: {
  student: LiveStudent;
  strong: boolean;
  large?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full font-bold ${
        large ? 'size-10 text-[15px]' : 'size-7 text-[13px]'
      } ${strong ? 'bg-neu-red text-white' : 'bg-gray-200/60 text-gray-600'}`}
    >
      {initialOf(student)}
    </span>
  );
}

function StepChip({ student }: { student: LiveStudent }) {
  const step = student.step ?? 'none';
  return (
    // The wrapper is the grid cell, so the chip keeps its own width.
    <span>
      <Chip kind={step === 'none' ? 'neutral' : 'info'}>{STEP_LABEL[step]}</Chip>
    </span>
  );
}

function StudentDetail({ student, onMove }: { student: LiveStudent; onMove: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Avatar student={student} strong large />
        <div className="min-w-0">
          <h3 className="truncate text-xl font-bold text-black">{displayName(student)}</h3>
          <p className="text-[13px] text-gray-500">
            Group {student.group_id} · {STEP_LABEL[student.step ?? 'none']} · {presenceOf(student)}
          </p>
        </div>
      </div>
      <p className="truncate text-sm text-gray-600">{student.email}</p>
      <Button size="sm" variant="secondary" className="w-full" onClick={onMove}>
        Move group
      </Button>
    </div>
  );
}

interface StudentsTabProps {
  classId: string;
  students: LiveStudent[];
  onMoved: (studentId: number, groupId: number) => void;
}

export function StudentsTab({ classId, students, onMoved }: StudentsTabProps) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  // A copy taken when the dialog opens, so a poll landing mid-move cannot
  // change the group it says they are leaving, or close it under the user.
  const [moving, setMoving] = useState<LiveStudent | null>(null);
  const selected = students.find((student) => student.id === selectedId);

  return (
    <div className="flex items-start gap-4">
      <Card className="min-w-0 flex-1 p-5">
        {students.length === 0 ? (
          <p className="py-8 text-center text-gray-500">No students are in a group yet.</p>
        ) : (
          <>
            <div aria-hidden className={`${COLUMNS} px-2 py-2 text-xs text-gray-500`}>
              <span>Student</span>
              <span>Group</span>
              <span>Step</span>
              <span className="text-right">Status</span>
            </div>
            <ul aria-label="Students">
              {students.map((student) => {
                const isSelected = student.id === selectedId;
                const presence = presenceOf(student);
                return (
                  <li key={student.id}>
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedId(student.id)}
                      className={`${COLUMNS} w-full rounded-[10px] border px-2 py-2.5 text-left text-[13px] text-black ${
                        isSelected
                          ? 'border-red-100 bg-red-100/30'
                          : 'border-transparent hover:bg-gray-50'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Avatar student={student} strong={isSelected} />
                        <span className="truncate font-bold">{displayName(student)}</span>
                      </span>
                      <span>Group {student.group_id}</span>
                      <StepChip student={student} />
                      <span
                        className={`text-right ${presence === 'Offline' ? 'text-red-800' : 'text-gray-500'}`}
                      >
                        {presence}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Card>

      <Card className="sticky top-6 w-[360px] shrink-0 p-6">
        {selected ? (
          <StudentDetail student={selected} onMove={() => setMoving(selected)} />
        ) : (
          <p className="py-8 text-center text-gray-500">Select a student to see their details.</p>
        )}
      </Card>

      {moving && (
        <MoveGroupDialog
          classId={classId}
          student={moving}
          roster={students}
          onDismiss={() => setMoving(null)}
          onMoved={(groupId) => {
            setMoving(null);
            onMoved(moving.id, groupId);
          }}
        />
      )}
    </div>
  );
}

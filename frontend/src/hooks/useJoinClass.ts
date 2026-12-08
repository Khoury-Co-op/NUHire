'use client';

import { useRef, useState } from 'react';
import { API_BASE_URL } from '@/lib/api';

export type JoinClassResult =
  { kind: 'joined' } | { kind: 'confirm'; message: string } | { kind: 'error'; message: string };

const FALLBACK = 'Could not join the class. Try again.';

// POST /classes/join. The API words every failure for the student, so its
// `error` is shown as is; a 409 with requiresConfirm means joining would take
// them out of their current class and group, and needs a second call with
// confirm: true.
export async function joinClassRequest(code: string, confirm: boolean): Promise<JoinClassResult> {
  try {
    const res = await fetch(`${API_BASE_URL}/classes/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, confirm }),
      credentials: 'include',
    });
    if (res.ok) return { kind: 'joined' };
    const data: { error?: string; requiresConfirm?: true } = await res.json().catch(() => ({}));
    if (!data.error) return { kind: 'error', message: FALLBACK };
    return { kind: data.requiresConfirm ? 'confirm' : 'error', message: data.error };
  } catch (error) {
    console.error('Error joining a class by code:', error);
    return { kind: 'error', message: FALLBACK };
  }
}

// The join-a-class card's state. `onJoined` re-reads the user so the dashboard
// shows the new class.
export const useJoinClass = (onJoined: () => Promise<void>) => {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmMessage, setConfirmMessage] = useState<string | null>(null);
  // Enter still submits the form while the button is disabled, and `busy`
  // only updates on the next render, so a double press needs a ref.
  const inFlight = useRef(false);

  const submit = async (confirm = false) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await joinClassRequest(code, confirm);
      // The confirm stays open, showing its spinner, until the move answers.
      setConfirmMessage(result.kind === 'confirm' ? result.message : null);
      if (result.kind === 'joined') {
        setCode('');
        await onJoined();
      } else if (result.kind === 'error') {
        setError(result.message);
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const changeCode = (value: string) => {
    setCode(value);
    setError(null);
  };

  return {
    code,
    changeCode,
    busy,
    error,
    confirmMessage,
    submit: () => submit(false),
    confirm: () => submit(true),
    cancelConfirm: () => setConfirmMessage(null),
  };
};

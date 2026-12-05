'use client';

import { Button } from './button';
import Popup from './popup';
import { Spinner } from './spinner';
import { useJoinClass } from '@/hooks/useJoinClass';

// The student Dashboard's "Join with a class code" card (Figma 2186:254 and
// 2186:331). The API drops spaces and ASCII hyphens, so the placeholder uses
// a plain hyphen where the Figma has an en dash: a student copying it would
// otherwise type a separator the API rejects.
export const JoinClassCard = ({ onJoined }: { onJoined: () => Promise<void> }) => {
  const join = useJoinClass(onJoined);

  return (
    <section
      aria-label="Join a class"
      className="rounded-2xl border border-gray-200 bg-white p-7 shadow-sm"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          join.submit();
        }}
      >
        <label htmlFor="class-code" className="text-[15px] font-semibold text-gray-900">
          Join with a class code
        </label>
        <div className="relative mt-4">
          {join.busy && (
            <Spinner
              size="sm"
              label="Checking code"
              className="absolute left-[25%] top-1/2 -translate-y-1/2"
            />
          )}
          <input
            id="class-code"
            value={join.code}
            onChange={(e) => join.changeCode(e.target.value)}
            placeholder="ABC - 123"
            maxLength={12}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            aria-invalid={!!join.error}
            aria-describedby="class-code-status"
            className={`h-14 w-full rounded-[10px] border px-4 text-center text-xl font-bold uppercase text-gray-900 placeholder:font-normal placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-neu-red/30 ${
              join.error ? 'border-neu-red bg-gray-50' : 'border-gray-500 bg-white'
            }`}
          />
        </div>
        <p
          id="class-code-status"
          aria-live="polite"
          className={`mt-2 min-h-4 text-xs ${join.error ? 'text-neu-red' : 'text-gray-500'}`}
        >
          {join.error ?? (join.busy ? 'Checking code…' : '')}
        </p>
        <Button type="submit" busy={join.busy} disabled={!join.code.trim()} className="mt-4 w-full">
          {join.busy ? 'Joining…' : 'Join class'}
        </Button>
      </form>
      <p className="mt-4 text-xs text-gray-500">You can be in one class at a time.</p>

      {join.confirmMessage && (
        <Popup
          headline="Leave your class?"
          message={join.confirmMessage}
          confirmLabel="Join new class"
          busy={join.busy}
          onConfirm={join.confirm}
          onDismiss={join.cancelConfirm}
        />
      )}
    </section>
  );
};

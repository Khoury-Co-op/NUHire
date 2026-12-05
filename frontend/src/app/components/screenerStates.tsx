import type { ReactNode } from 'react';

// The states the screener's pages share: a notice for when there is nothing to
// show yet, or something went wrong, and placeholder cards while it loads.

/** The focus ring the screener's controls share. */
export const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neu-red';

export function Notice({
  title,
  chip,
  children,
  action,
}: {
  title: string;
  chip?: ReactNode;
  children: ReactNode;
  action?: { label: string; busyLabel?: string; busy?: boolean; onClick: () => void };
}) {
  return (
    <section className="flex max-w-[560px] flex-col gap-3.5 rounded-2xl border border-gray-200 bg-white p-6 shadow-card">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-base font-bold leading-6 text-gray-800">{title}</h2>
        {chip}
      </div>
      <p className="text-[0.8125rem] leading-5 text-gray-600">{children}</p>
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          disabled={action.busy}
          aria-busy={action.busy}
          className={`min-h-11 self-start rounded-[10px] border border-neu-red bg-white px-5 py-2.5 text-[0.9375rem] font-bold leading-6 text-neu-red hover:bg-red-50 disabled:cursor-wait disabled:opacity-60 disabled:hover:bg-white ${FOCUS}`}
        >
          {action.busy ? (action.busyLabel ?? action.label) : action.label}
        </button>
      )}
    </section>
  );
}

export function LoadingCards() {
  return (
    <div aria-busy="true" className="grid gap-4 md:grid-cols-2">
      <p className="sr-only" role="status">
        Loading screener results
      </p>
      {[0, 1, 2, 3].map((n) => (
        <div
          key={n}
          aria-hidden="true"
          className="flex flex-col gap-3.5 rounded-2xl border border-gray-200 bg-white p-5 shadow-card motion-safe:animate-pulse"
        >
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-full bg-gray-100" />
            <div className="h-4 w-1/3 rounded bg-gray-100" />
          </div>
          <div className="h-2 rounded-full bg-gray-100" />
          <div className="h-3 w-11/12 rounded bg-gray-100" />
          <div className="h-3 w-2/3 rounded bg-gray-100" />
        </div>
      ))}
    </div>
  );
}

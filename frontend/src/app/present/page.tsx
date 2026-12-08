'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '@/app/components/AuthContext';
import { Button, buttonClass } from '@/app/components/button';
import NuhireLogo from '@/app/components/NuhireLogo';
import { PageLoader, Spinner } from '@/app/components/spinner';
import { API_BASE_URL } from '@/lib/api';
import { useResultsRelease } from '@/hooks/useResultsRelease';
import { SLIDES, stepSlide } from '@/lib/presentSlides';
import type { ClassDebrief } from '@/types';
import { PresentSlide } from './slides';

// The frame's slide pills: the current one filled, the others outlined.
const PILL = 'rounded-full px-4 py-[9px] text-[13px] font-bold leading-5';
const PILL_ON = `${PILL} bg-gray-900 text-white`;
const PILL_OFF = `${PILL} border border-gray-200 bg-white text-gray-700 hover:bg-gray-50`;

// The class debrief as full-screen slides the professor projects at the end
// of the activity. No navbar, so nothing but the results is on the projector.
export default function PresentMode() {
  const { user, loading } = useAuth();
  // undefined until read; read in an effect because useSearchParams fails the
  // build without a Suspense boundary.
  const [crn, setCrn] = useState<string | null | undefined>(undefined);
  const [debrief, setDebrief] = useState<ClassDebrief | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [slide, setSlide] = useState(0);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    setCrn(new URLSearchParams(window.location.search).get('class'));
  }, []);

  const isAdmin = user?.affiliation === 'admin';
  const results = useResultsRelease(isAdmin ? crn : null);

  const releaseNow = async () => {
    await results.release();
    setConfirming(false);
  };

  useEffect(() => {
    if (!isAdmin || !crn) return;
    let cancelled = false;
    const load = async () => {
      setFailed(false);
      setDebrief(null);
      try {
        const res = await fetch(`${API_BASE_URL}/debrief/class/${encodeURIComponent(crn)}`, {
          credentials: 'include',
        });
        if (!res.ok) throw new Error(`debrief ${res.status}`);
        const body: ClassDebrief = await res.json();
        if (!cancelled) setDebrief(body);
      } catch (err) {
        console.error('Failed to load the class results:', err);
        if (!cancelled) setFailed(true);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [isAdmin, crn, attempt]);

  const showSlides = !!debrief && debrief.groups.length > 0;

  useEffect(() => {
    if (!showSlides) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowRight') setSlide((s) => stepSlide(s, 1));
      if (e.key === 'ArrowLeft') setSlide((s) => stepSlide(s, -1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showSlides]);

  if (loading || crn === undefined) {
    return <PageLoader />;
  }

  if (!user || !isAdmin) {
    return <div>This account is not authorized for this page</div>;
  }

  const exitHref = crn ? `/live-class?class=${encodeURIComponent(crn)}` : '/live-class';

  let body: ReactNode;
  if (!crn) {
    body = <p className="text-2xl text-gray-500">Pick a class on the live class page first.</p>;
  } else if (failed) {
    body = (
      <div className="flex flex-col items-start gap-4">
        <p className="text-2xl text-gray-800">The class results could not be loaded.</p>
        <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </Button>
      </div>
    );
  } else if (!debrief) {
    body = <Spinner label="Loading the class results" className="mt-24" />;
  } else if (!showSlides) {
    body = <p className="text-2xl text-gray-500">No groups in this class yet.</p>;
  } else {
    body = <PresentSlide slide={SLIDES[slide]} debrief={debrief} />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="flex items-center gap-4 px-8 py-7 lg:px-12">
        <NuhireLogo />
        <span className="text-[15px] leading-6 text-gray-500">{crn ? `Class ${crn}` : ''}</span>
        <div className="flex-1" />
        <Link href={exitHref} className={buttonClass('secondary')}>
          Exit present mode
        </Link>
      </header>

      <main className="flex flex-1 flex-col gap-7 px-8 py-10 lg:px-[120px]">
        {body}

        {showSlides ? (
          <footer className="flex flex-wrap items-center gap-2.5">
            {results.released ? (
              <p className="text-[13px] leading-5 text-gray-500">
                Results are released. Students see them on their Results page.
              </p>
            ) : confirming ? (
              <>
                <p className="text-[13px] font-bold leading-5 text-gray-800">
                  Show these results on every student’s screen? This can’t be undone.
                </p>
                <Button size="sm" busy={results.busy} onClick={releaseNow}>
                  Release
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setConfirming(false)}>
                  Cancel
                </Button>
              </>
            ) : (
              <>
                <p className="text-[13px] leading-5 text-gray-500">
                  Class results are hidden from student screens until you release them.
                </p>
                <Button size="sm" variant="brandOutline" onClick={() => setConfirming(true)}>
                  Release results
                </Button>
              </>
            )}
            {results.error && (
              <p role="alert" className="text-[13px] leading-5 text-red-700">
                {results.error}
              </p>
            )}
            <div className="flex-1" />
            <nav aria-label="Slides" className="flex flex-wrap gap-2.5">
              {SLIDES.map((name, i) => (
                <button
                  key={name}
                  type="button"
                  aria-current={i === slide ? 'step' : undefined}
                  onClick={() => setSlide(i)}
                  className={i === slide ? PILL_ON : PILL_OFF}
                >
                  {name}
                </button>
              ))}
            </nav>
          </footer>
        ) : null}
      </main>
    </div>
  );
}

'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '@/app/components/AuthContext';
import { buttonClass } from '@/app/components/button';
import NuhireLogo from '@/app/components/NuhireLogo';
import { PageLoader, Spinner } from '@/app/components/spinner';
import { API_BASE_URL } from '@/lib/api';
import { SLIDES, stepSlide } from '@/lib/presentSlides';
import type { ClassDebrief } from '@/types';
import { PresentSlide } from './slides';

const PILL = 'rounded-full border border-gray-800 px-5 py-1.5 text-base text-gray-800';
const PILL_ON = 'rounded-full border border-gray-600 bg-gray-600 px-5 py-1.5 text-base text-white';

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

  useEffect(() => {
    setCrn(new URLSearchParams(window.location.search).get('class'));
  }, []);

  const isAdmin = user?.affiliation === 'admin';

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
        <button type="button" onClick={() => setAttempt((n) => n + 1)} className={PILL}>
          Try again
        </button>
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
    <div className="flex min-h-screen flex-col gap-10 bg-white px-8 py-10 lg:px-20">
      <header className="flex items-center gap-4">
        <NuhireLogo />
        <span className="text-lg text-gray-600">Class debrief{crn ? ` · CRN ${crn}` : ''}</span>
        <div className="flex-1" />
        <Link href={exitHref} className={buttonClass('secondary')}>
          Exit present mode
        </Link>
      </header>

      <main className="flex flex-1 flex-col gap-10">{body}</main>

      {showSlides ? (
        <footer className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center gap-4">
            <p className="text-base text-gray-500">
              Class results are hidden from student screens until you release them.
            </p>
            <div className="flex-1" />
            <button
              type="button"
              onClick={() => setSlide((s) => stepSlide(s, -1))}
              disabled={slide === 0}
              className={`${PILL} disabled:opacity-40`}
            >
              ‹ Prev
            </button>
            <span className="text-base font-bold text-gray-800">
              {slide + 1} / {SLIDES.length}
            </span>
            <button
              type="button"
              onClick={() => setSlide((s) => stepSlide(s, 1))}
              disabled={slide === SLIDES.length - 1}
              className={`${PILL_ON} disabled:opacity-40`}
            >
              Next ›
            </button>
          </div>
          <nav aria-label="Slides" className="flex flex-wrap gap-3">
            {SLIDES.map((name, i) => (
              <button
                key={name}
                type="button"
                aria-current={i === slide ? 'step' : undefined}
                onClick={() => setSlide(i)}
                className={i === slide ? PILL_ON : PILL}
              >
                {name}
              </button>
            ))}
          </nav>
        </footer>
      ) : null}
    </div>
  );
}

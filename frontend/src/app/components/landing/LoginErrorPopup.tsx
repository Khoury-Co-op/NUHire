'use client';
import { useEffect, useState } from 'react';
import Popup from '@/app/components/popup';
import { loginErrorPopup } from '@/lib/loginError';
import type { PopupMessage } from '@/types';

/**
 * Explains a failed login. The API sends one back to `/?error=<code>`, and
 * without this the student lands on the page with no idea why.
 */
export default function LoginErrorPopup() {
  const [popup, setPopup] = useState<PopupMessage | null>(null);

  // Read in an effect rather than with useSearchParams, which fails the build
  // without a Suspense boundary. The code is then dropped from the URL so a
  // refresh after dismissing does not show the same failure again.
  useEffect(() => {
    const found = loginErrorPopup(new URLSearchParams(window.location.search).get('error'));
    if (!found) return;
    setPopup(found);
    window.history.replaceState(null, '', window.location.pathname);
  }, []);

  if (!popup) return null;
  return (
    <Popup headline={popup.headline} message={popup.message} onDismiss={() => setPopup(null)} />
  );
}

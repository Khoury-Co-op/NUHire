'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface ModalProps {
  // Called on Escape or a click on the backdrop. Leave it out while a request
  // is in flight, so a stray click cannot cancel it.
  onDismiss?: () => void;
  // The dialog's name for screen readers, usually its headline.
  label: string;
  children: React.ReactNode;
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const focusableIn = (root: HTMLElement | null) =>
  root ? Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)) : [];

// A dialog over the page: dims everything behind it and blocks clicks there.
// It renders into document.body, so no parent's margin, z-index or transform
// can shift the backdrop or leave part of the page above it.
export const Modal: React.FC<ModalProps> = ({ onDismiss, label, children }) => {
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => setContainer(document.body), []);

  // Focus moves into the dialog on open and back to where it was on close.
  useEffect(() => {
    if (!container) return;
    const opener = document.activeElement as HTMLElement | null;
    (focusableIn(dialogRef.current)[0] ?? dialogRef.current)?.focus();
    return () => opener?.focus();
  }, [container]);

  useEffect(() => {
    if (!onDismiss) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDismiss]);

  // Tab and Shift+Tab wrap inside the dialog instead of reaching the page behind.
  const keepFocus = (event: React.KeyboardEvent) => {
    if (event.key !== 'Tab') return;
    const items = focusableIn(dialogRef.current);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  if (!container) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onDismiss}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className="outline-none"
        onKeyDown={keepFocus}
        onClick={(event) => event.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    container
  );
};

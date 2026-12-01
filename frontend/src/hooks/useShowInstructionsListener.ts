'use client';

import { useEffect } from 'react';

export function useShowInstructionsListener(setShowInstructions: (show: boolean) => void): void {
  useEffect(() => {
    const handleShowInstructions = () => {
      setShowInstructions(true);
    };

    window.addEventListener('showInstructions', handleShowInstructions);

    return () => {
      window.removeEventListener('showInstructions', handleShowInstructions);
    };
  }, [setShowInstructions]);
}

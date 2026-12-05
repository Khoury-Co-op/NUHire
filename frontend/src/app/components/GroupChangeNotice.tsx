'use client';

import Popup from './popup';
import { useGroupChange } from '@/hooks/useGroupChange';

// Mounted once in the root layout, so a student moved mid-class hears about it
// on whatever page they are on. The page itself follows the new group either
// way; this only tells them why their teammates changed.
export function GroupChangeNotice() {
  const { moved, dismiss } = useGroupChange();
  if (!moved) return null;

  return (
    <Popup
      headline="You're in a new group"
      message={`Your professor moved you to Group ${moved.groupId}. You're working with that group from now on.`}
      onDismiss={dismiss}
    />
  );
}

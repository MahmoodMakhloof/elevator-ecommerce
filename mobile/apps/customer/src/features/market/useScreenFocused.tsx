/**
 * Focus helpers for stack/tab screens that stay mounted while covered (modals, pushed screens).
 * `useScreenFocused()` is true while the screen is the focused route; `<FocusedStatusBar>`
 * renders the status bar declaratively only then, so the screen below never fights the
 * one on top (the root layout's <StatusBar> is the fallback once it unmounts).
 */

import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export function useScreenFocused(): boolean {
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  return focused;
}

export function FocusedStatusBar({ style }: { style: 'light' | 'dark' }) {
  const focused = useScreenFocused();
  return focused ? <StatusBar style={style} /> : null;
}

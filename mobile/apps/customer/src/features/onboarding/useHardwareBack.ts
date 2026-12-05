/**
 * Android hardware back while this screen is focused. `handler` returns true when it handled
 * the press (the default — closing the (auth) modal — is then skipped).
 */

import { useCallback, useRef } from 'react';
import { BackHandler } from 'react-native';
import { useFocusEffect } from 'expo-router';

export function useHardwareBack(handler: () => boolean): void {
  const ref = useRef(handler);
  ref.current = handler;
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => ref.current());
      return () => sub.remove();
    }, []),
  );
}

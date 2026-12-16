import { useSyncExternalStore } from 'react';

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

/** `?offline` in the address forces offline mode, to check the offline map while online. */
const forcedOffline = () => new URLSearchParams(location.search).has('offline');

/** The browser's own idea of being online (navigator.onLine), kept current. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine && !forcedOffline(),
    () => true,
  );
}

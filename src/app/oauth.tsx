import { router } from 'expo-router';
import { useEffect } from 'react';

import { completeSignIn, renewedFrom } from '@/features/backup/googleAuth';

/** Google redirects here after the Drive consent page (web only). */
export default function OAuthReturn() {
  useEffect(() => {
    const hash = typeof window === 'undefined' ? '' : window.location.hash;
    const ok = completeSignIn(hash);
    const back = renewedFrom();
    if (back) return router.replace(back as '/');
    router.replace({ pathname: '/settings', params: { drive: ok ? 'connected' : 'failed' } });
  }, []);
  return null;
}

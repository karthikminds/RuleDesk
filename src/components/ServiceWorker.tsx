'use client';

import { useEffect } from 'react';

/** Registers public/sw.js, which only shows an offline page when the network is down. */
export default function ServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
  }, []);
  return null;
}

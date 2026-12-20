'use client';

import { useReportWebVitals } from 'next/web-vitals';
import { analyticsOn } from '@/lib/analytics';

/**
 * Sends each visitor's real page speed (LCP, INP, CLS, FCP, TTFB) to Google
 * Analytics as an event named after the metric, with the value in
 * milliseconds (CLS times 1000), so admin can show averages through the
 * Analytics Data API without any custom definitions. Admin pages send nothing
 * (GoogleAnalytics.tsx sets Google's own off switch there).
 *
 * Google's script loads in idle time, so a metric that is ready before it
 * waits in a short queue and goes as soon as gtag is there.
 */

type Gtag = (...args: unknown[]) => void;
type Metric = { id: string; name: string; value: number; rating?: string; navigationType?: string };

const sent = new Set<string>();
const queue: Metric[] = [];
let timer: ReturnType<typeof setInterval> | null = null;
let tries = 0;

function gtag(): Gtag | null {
  const g = (window as unknown as { gtag?: Gtag }).gtag;
  return typeof g === 'function' ? g : null;
}

function send(g: Gtag, m: Metric) {
  g('event', m.name, {
    value: Math.round(m.name === 'CLS' ? m.value * 1000 : m.value),
    metric_id: m.id,
    metric_rating: m.rating,
    page_path: location.pathname,
  });
}

function flush() {
  const g = gtag();
  tries += 1;
  if (g) {
    while (queue.length) send(g, queue.shift()!);
  }
  if ((g || tries > 30) && timer) {
    clearInterval(timer);
    timer = null;
    tries = 0;
  }
}

function report(m: Metric) {
  if (!analyticsOn()) return;
  if (!['LCP', 'INP', 'CLS', 'FCP', 'TTFB'].includes(m.name)) return;
  const key = `${m.name}:${m.id}`;
  if (sent.has(key)) return;
  sent.add(key);
  const g = gtag();
  if (g) {
    send(g, m);
    return;
  }
  queue.push(m);
  if (!timer) timer = setInterval(flush, 1000);
}

export default function WebVitals() {
  useReportWebVitals(report);
  return null;
}

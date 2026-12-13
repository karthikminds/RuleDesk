import type { MetadataRoute } from 'next';

/**
 * Web app manifest (/manifest.webmanifest). Makes ruledesk.in installable, and
 * the Android app on Google Play is built from it: the app opens the live site
 * full screen, so site updates show in the app with no new upload.
 * The app's package name and signing key are tied to public/.well-known/assetlinks.json.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'RuleDesk',
    short_name: 'RuleDesk',
    description:
      'Reference question papers for central government recruitments and competitive exams, with topic-wise MCQs, explanations and the rule behind each answer.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#f5f7fb',
    theme_color: '#1c3f9c',
    lang: 'en-IN',
    dir: 'ltr',
    categories: ['education', 'books'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      {
        name: 'Question papers', short_name: 'Papers', url: '/papers',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Topics and concepts', short_name: 'Topics', url: '/concepts',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
  };
}

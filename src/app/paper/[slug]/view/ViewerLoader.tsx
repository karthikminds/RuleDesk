'use client';

import dynamic from 'next/dynamic';

// The viewer and pdf.js only ever run in the browser. Loading them with
// ssr: false keeps pdf.js out of the server bundle that Cloudflare runs.
const PdfViewer = dynamic(() => import('./PdfViewer'), {
  ssr: false,
  loading: () => (
    <div className="mt-4 rounded-xl border border-line bg-muted-soft py-24 text-center text-muted">
      Opening the paper…
    </div>
  ),
});

export default function ViewerLoader({ src, label }: { src: string; label?: string }) {
  return <PdfViewer src={src} label={label} />;
}

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';

/**
 * Shows a question paper inside RuleDesk, page by page, as pictures drawn on
 * canvases. There is no download, print or "open in new tab" control, no
 * selectable text layer, and the file address is not a link a visitor can open
 * by itself. A visitor can still take screenshots; no web page can stop that.
 */

type Status = 'loading' | 'ready' | 'error';

const ZOOMS = [0.6, 0.75, 0.9, 1, 1.25, 1.5, 2];

async function loadPdfJs() {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  // Run pdf.js's parser on the page itself (no separate worker file to host).
  // Importing the worker module registers globalThis.pdfjsWorker, which
  // pdf.js picks up instead of starting a Web Worker.
  await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
  return pdfjs;
}

async function fetchPaper(src: string, onProgress: (p: number) => void): Promise<Uint8Array> {
  const res = await fetch(src, {
    headers: { 'X-RuleDesk-Viewer': '1' },
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  const total = Number(res.headers.get('X-File-Size')) || 0;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    if (total) onProgress(Math.min(1, got / total));
  }
  const out = new Uint8Array(got);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

function Page({ doc, n, width, onVisible }: {
  doc: PDFDocumentProxy; n: number; width: number; onVisible: (n: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(n <= 2);
  const [ratio, setRatio] = useState(1.414); // A4 until the page says otherwise

  // Draw a page only when it is close to the screen, so long papers stay light.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) setNear(true);
        if (e.intersectionRatio > 0.4) onVisible(n);
      }
    }, { rootMargin: '600px 0px', threshold: [0, 0.4] });
    io.observe(el);
    return () => io.disconnect();
  }, [n, onVisible]);

  useEffect(() => {
    if (!near || !width) return;
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<void> } | null = null;
    (async () => {
      const page = await doc.getPage(n);
      if (cancelled) return;
      const base = page.getViewport({ scale: 1 });
      setRatio(base.height / base.width);
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const viewport = page.getViewport({ scale: (width / base.width) * dpr });
      const c = canvas.current;
      if (!c) return;
      c.width = Math.floor(viewport.width);
      c.height = Math.floor(viewport.height);
      task = page.render({ canvas: c, viewport });
      try { await task.promise; } catch { /* cancelled by a newer draw */ }
    })();
    return () => { cancelled = true; task?.cancel(); };
  }, [doc, n, near, width]);

  return (
    <div
      ref={box}
      className="relative mx-auto bg-white shadow-[0_1px_4px_rgba(0,0,0,.18)] rounded-sm"
      style={{ width, height: Math.round(width * ratio) }}
      aria-label={`Page ${n}`}
    >
      <canvas ref={canvas} className="block w-full h-full select-none pointer-events-none" />
    </div>
  );
}

export default function PdfViewer({ src, label = 'question paper' }: { src: string; label?: string }) {
  const Label = label.charAt(0).toUpperCase() + label.slice(1);
  const [status, setStatus] = useState<Status>('loading');
  const [progress, setProgress] = useState(0);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [zoom, setZoom] = useState(1);
  const [boxWidth, setBoxWidth] = useState(0);
  const [current, setCurrent] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const frame = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    let task: { destroy: () => Promise<void> } | null = null;
    (async () => {
      try {
        const [pdfjs, data] = await Promise.all([loadPdfJs(), fetchPaper(src, (p) => !cancelled && setProgress(p))]);
        if (cancelled) return;
        // Scanned papers hold their pages as JBIG2 or JPEG 2000 pictures, which pdf.js
        // reads with these files; without them the page stays white. They are
        // copied from pdfjs-dist (see public/pdfjs/README.txt).
        const loading = pdfjs.getDocument({
          data,
          wasmUrl: `${window.location.origin}/pdfjs/wasm/`,
          standardFontDataUrl: `${window.location.origin}/pdfjs/standard_fonts/`,
          useWorkerFetch: true,
        });
        task = loading;
        const loaded = await loading.promise;
        if (cancelled) return;
        setDoc(loaded);
        setStatus('ready');
      } catch (e) {
        console.error(e);
        if (!cancelled) setStatus('error');
      }
    })();
    return () => { cancelled = true; task?.destroy(); };
  }, [src, attempt]);

  // Fit pages to the width of the reading area, and follow resizes and rotation.
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBoxWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // No right-click menu, and no print or save shortcuts on this page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (k === 'p' || k === 's')) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onVisible = useCallback((n: number) => setCurrent(n), []);
  const pageWidth = Math.max(240, Math.floor(Math.min(boxWidth - 16, 900) * zoom));
  const zi = ZOOMS.indexOf(zoom);

  return (
    <div className="mt-4">
      <div className="card flex items-center justify-between gap-2 px-3 py-2 text-sm">
        <span className="text-muted">
          {status === 'ready' && doc ? <>Page <strong className="text-ink">{current}</strong> of {doc.numPages}</> : Label}
        </span>
        <div className="flex items-center gap-1.5">
          <button type="button" className="btn btn-ghost btn-sm !px-3" aria-label="Zoom out"
                  disabled={zi <= 0} onClick={() => setZoom(ZOOMS[Math.max(0, zi - 1)])}>−</button>
          <button type="button" className="btn btn-ghost btn-sm !px-3 tabular-nums" aria-label="Fit to width"
                  onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
          <button type="button" className="btn btn-ghost btn-sm !px-3" aria-label="Zoom in"
                  disabled={zi >= ZOOMS.length - 1} onClick={() => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, zi + 1)])}>+</button>
        </div>
      </div>

      <div
        ref={frame}
        className="pdf-viewer mt-3 rounded-xl border border-line bg-muted-soft py-3 overflow-x-auto select-none"
        onContextMenu={(e) => e.preventDefault()}
        onDragStart={(e) => e.preventDefault()}
      >
        {status === 'loading' && (
          <div className="py-24 text-center text-muted">
            <p>Opening the {label}…</p>
            <div className="mx-auto mt-3 h-1.5 w-48 rounded-full bg-line overflow-hidden">
              <div className="h-full bg-brand transition-[width]" style={{ width: `${Math.round((progress || 0.08) * 100)}%` }} />
            </div>
          </div>
        )}
        {status === 'error' && (
          <div className="py-20 px-4 text-center">
            <p className="text-ink">This {label} couldn&rsquo;t be opened right now.</p>
            <button type="button" className="btn btn-primary btn-sm mt-3" onClick={() => { setStatus('loading'); setProgress(0); setAttempt((a) => a + 1); }}>Try again</button>
          </div>
        )}
        {status === 'ready' && doc && boxWidth > 0 && (
          <div className="flex flex-col items-center gap-3 px-2" style={{ minWidth: pageWidth + 16 }}>
            {Array.from({ length: doc.numPages }, (_, i) => (
              <Page key={i + 1} doc={doc} n={i + 1} width={pageWidth} onVisible={onVisible} />
            ))}
          </div>
        )}
      </div>
      <p className="pdf-print-note hidden">Printing is not available for papers on RuleDesk.</p>
    </div>
  );
}

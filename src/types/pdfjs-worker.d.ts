// pdf.js ships no type file for its worker build. The viewer only imports it
// for its side effect (registering globalThis.pdfjsWorker).
declare module 'pdfjs-dist/legacy/build/pdf.worker.mjs';

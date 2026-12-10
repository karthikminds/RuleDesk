/**
 * Runs in <head> before the page paints: puts .dark on <html> only when the
 * visitor chose night mode with the header button. Everyone else gets day mode,
 * whatever their system setting (Karthik's choice, Dec 10 2026).
 * Kept out of ThemeToggle.tsx because a 'use client' module can't hand a plain
 * string to the server layout.
 */
export const THEME_SCRIPT = `(function(){try{document.documentElement.classList.toggle('dark',localStorage.getItem('theme')==='dark')}catch(e){}})()`;

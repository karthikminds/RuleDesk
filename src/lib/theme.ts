/**
 * Runs in <head> before the page paints: puts .dark on <html> when the visitor
 * chose night mode, or chose nothing and their system is set to dark.
 * Kept out of ThemeToggle.tsx because a 'use client' module can't hand a plain
 * string to the server layout.
 */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem('theme');var d=t?t==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.classList.toggle('dark',d)}catch(e){}})()`;

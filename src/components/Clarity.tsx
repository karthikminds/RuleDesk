import Script from 'next/script';
import { CLARITY_PROJECT_ID, CLARITY_SKIP_PREFIXES, clarityOn } from '@/lib/clarity';

/**
 * Loads Microsoft Clarity in the browser's idle time, after the page has
 * finished loading, so it never slows the first view. Renders nothing while
 * no project ID is set (src/lib/clarity.ts).
 *
 * Admin pages: Clarity is not loaded when a visit starts on /admin, and if a
 * visitor moves to /admin inside the site, recording stops for that visit
 * (Clarity's own "stop" command). Text typed into fields is masked by
 * Clarity by default.
 */
export default function Clarity() {
  if (!clarityOn()) return null;
  const code = `
(function (c, l, a, r, i, t, y) {
  var skip = ${JSON.stringify(CLARITY_SKIP_PREFIXES)};
  function isSkipped(path) {
    for (var k = 0; k < skip.length; k++) {
      if (path === skip[k] || path.indexOf(skip[k] + '/') === 0) return true;
    }
    return false;
  }
  if (isSkipped(location.pathname)) return;
  c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
  t = l.createElement(r); t.async = 1; t.src = 'https://www.clarity.ms/tag/' + i;
  y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
  function check(url) {
    try { if (isSkipped(new URL(url, location.href).pathname)) c[a]('stop'); } catch (e) {}
  }
  ['pushState', 'replaceState'].forEach(function (name) {
    var orig = history[name];
    history[name] = function (state, title, url) {
      if (url != null) check(url);
      return orig.apply(this, arguments);
    };
  });
  window.addEventListener('popstate', function () { check(location.href); });
})(window, document, 'clarity', 'script', ${JSON.stringify(CLARITY_PROJECT_ID)});`;
  return <Script id="ms-clarity" strategy="lazyOnload" dangerouslySetInnerHTML={{ __html: code }} />;
}

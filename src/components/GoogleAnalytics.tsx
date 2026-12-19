import Script from 'next/script';
import { GA_MEASUREMENT_ID, GA_SKIP_PREFIXES, analyticsOn } from '@/lib/analytics';

/**
 * Loads Google Analytics in the browser's idle time, after the page has
 * finished loading, so it never slows the first view. Renders nothing while
 * no measurement ID is set (src/lib/analytics.ts).
 *
 * Page views: the config call counts the first page, and Analytics' own
 * "page changes based on browser history events" (on by default in every
 * new web stream) counts each move between pages inside the site.
 *
 * Admin pages are skipped with Google's own switch, window['ga-disable-<ID>'],
 * which is checked before every hit. It is set from the address before the
 * first hit and again on every move between pages, before Analytics sees it.
 */
export default function GoogleAnalytics() {
  if (!analyticsOn()) return null;
  const id = GA_MEASUREMENT_ID;

  const init = `
(function () {
  var id = ${JSON.stringify(id)};
  var skip = ${JSON.stringify(GA_SKIP_PREFIXES)};
  function setSkip(path) {
    var off = false;
    for (var i = 0; i < skip.length; i++) {
      if (path === skip[i] || path.indexOf(skip[i] + '/') === 0) off = true;
    }
    window['ga-disable-' + id] = off;
  }
  function pathOf(url) {
    try { return new URL(url, location.href).pathname; } catch (e) { return location.pathname; }
  }
  setSkip(location.pathname);
  ['pushState', 'replaceState'].forEach(function (name) {
    var orig = history[name];
    history[name] = function (state, title, url) {
      if (url != null) setSkip(pathOf(url));
      return orig.apply(this, arguments);
    };
  });
  window.addEventListener('popstate', function () { setSkip(location.pathname); });
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', id);
})();`;

  return (
    <>
      <Script id="ga-init" strategy="lazyOnload" dangerouslySetInnerHTML={{ __html: init }} />
      <Script
        id="ga-tag"
        strategy="lazyOnload"
        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`}
      />
    </>
  );
}

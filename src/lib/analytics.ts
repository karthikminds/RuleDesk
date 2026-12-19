/**
 * Google Analytics 4 for the website (not the Android app).
 *
 * Paste the property's measurement ID here (it looks like G-ABC123XYZ9) to
 * switch Analytics on. While it is empty, no Google script loads and the
 * Privacy policy keeps saying that we run no third-party analytics. The ID
 * is not a secret: it shows in every page that sends visits to Analytics.
 */
export const GA_MEASUREMENT_ID = 'G-YQF1YCME1V';

/** Paths that never send anything to Analytics (the admin pages). */
export const GA_SKIP_PREFIXES = ['/admin'];

/** True once a measurement ID in the right shape is set. */
export const analyticsOn = () => /^G-[A-Z0-9]{4,}$/.test(GA_MEASUREMENT_ID);

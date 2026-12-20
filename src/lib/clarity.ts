/**
 * Microsoft Clarity (heatmaps and session recordings) for the website.
 *
 * Paste the Clarity project ID here (Clarity > Settings > Setup, about ten
 * letters and digits) to switch it on. While it is empty, no Clarity script
 * loads and the Privacy policy does not mention Clarity. The ID is not a
 * secret: it shows in every page that loads Clarity.
 */
export const CLARITY_PROJECT_ID = 'zvu0ky5lzl';

/** Paths where Clarity never records (the admin pages). */
export const CLARITY_SKIP_PREFIXES = ['/admin'];

/** True once a project ID in the right shape is set. */
export const clarityOn = () => /^[a-z0-9]{6,16}$/.test(CLARITY_PROJECT_ID);

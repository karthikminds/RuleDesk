/**
 * The Android app people download from ruledesk.in. The download page, the strip
 * on top of every page, the file's address and the "new version" notice inside
 * the app all read this one place.
 *
 * For a new version: build and sign it (direct-apk.yml on native-app), put it out
 * (publish-apk.yml), then change the lines below. Change them only after the file
 * is out, or phones are sent to a file that isn't there.
 */
export const ANDROID_APP = {
  /** False takes the page, the strip and the notice down again. */
  live: true,
  version: '2.3.0',
  /** The day this version came out. */
  date: '29 December 2026',
  sizeMB: 48,
  /** The oldest Android it was tried on. It also installs on Android 7, but that was never tried. */
  android: '8',
  /** Apps older than this are told to update without a "Later" button. Null: nobody is. */
  oldest: null as string | null,
  /** SHA-256 of the file, for those who want to check it. */
  sha256: '',
};

/** Where the file is kept: a release of the public GitHub repository, which has no limit on size like Cloudflare's 25 MB. */
export const androidFile = () =>
  `https://github.com/karthikminds/ruledesk/releases/download/app-v${ANDROID_APP.version}/RuleDesk-${ANDROID_APP.version}.apk`;

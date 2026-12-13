# RuleDesk Android app

A Trusted Web Activity (TWA): the app opens https://ruledesk.in full screen in
Chrome, so every website update shows in the app with no new upload. A new app
version is only needed when the name, icon, colours or package settings change.

- Package name: `in.ruledesk.app`
- Made with Bubblewrap from https://ruledesk.in/manifest.webmanifest
  (settings in `twa-manifest.json`).
- The site proves it owns the app through `public/.well-known/assetlinks.json`.
  After the first upload to Google Play with Play App Signing, add Google's
  app-signing SHA-256 fingerprint (Play Console > Test and release > App
  integrity) to that file, or the Play copy of the app shows an address bar.

## Building

GitHub > Actions > "Android app (unsigned)" > Run workflow builds an unsigned
`.aab` (for Play) and `.apk`. They are then signed with the upload key, which
is kept outside this repo. Never commit the keystore or its password.

For a new version, raise `appVersionCode` (and `appVersionName`) in
`twa-manifest.json` and `versionCode`/`versionName` in `app/build.gradle`.

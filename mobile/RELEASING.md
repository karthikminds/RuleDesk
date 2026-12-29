# Putting out a new version of the app

People download the app from ruledesk.in/download, not from a store.

**Small changes** (screens, words, vacancies): push to `native-app`. Phones with the
same `version` get them by themselves (eas-update.yml).

**A new version** is needed when a package, plugin, icon, permission or anything else
in the Android project changes:

1. Raise `version` and `versionCode` in `app.json`, and `version` in `package.json`.
2. Push the code to `app-release`. direct-apk.yml builds it, signs it with the app's own
   key and puts it on the `app-release-output` branch. Try that file on a phone.
3. After Karthik says yes, push the same code to `app-publish`. publish-apk.yml makes the
   GitHub release `app-v<version>` that everybody downloads. A version is never replaced.
4. On the website, change `src/lib/androidApp.ts` (version, date, size, SHA-256). The
   download page follows, and installed apps say that a new version is out.

Android updates an app only when the new file has the same key. `scripts/app-key.sha256`
holds the key's fingerprint, and both workflows refuse any other key. If the key or its
password is lost, nobody can update: they would have to uninstall and install again.

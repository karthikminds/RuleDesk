#!/usr/bin/env bash
# Signs an app bundle with the Play upload key.
#   sign-aab.sh <bundle made by gradle> <signed bundle to write>
# Reads KEYSTORE_FILE and KEYSTORE_PASSWORD from the environment; the password is
# never written to a file or printed.
set -euo pipefail
in="$1"; out="$2"
alias=$(keytool -list -v -keystore "$KEYSTORE_FILE" -storepass:env KEYSTORE_PASSWORD 2>/dev/null | sed -n 's/^Alias name: //p' | head -1) || true
if [ -z "$alias" ]; then
  echo "::error::The key could not be opened. Check that ANDROID_KEYSTORE_BASE64 holds the whole key text and ANDROID_KEYSTORE_PASSWORD the right password."
  exit 1
fi
cp "$in" "$out"
# Gradle signs with a throwaway debug key: take that off first.
zip -qd "$out" 'META-INF/*.SF' 'META-INF/*.RSA' 'META-INF/*.DSA' 'META-INF/*.EC' 'META-INF/MANIFEST.MF' >/dev/null || true
jarsigner -sigalg SHA256withRSA -digestalg SHA-256 -keystore "$KEYSTORE_FILE" \
  -storepass:env KEYSTORE_PASSWORD -keypass:env KEYSTORE_PASSWORD "$out" "$alias" >/dev/null
jarsigner -verify "$out" | grep -q 'jar verified'
want=$(keytool -list -v -keystore "$KEYSTORE_FILE" -storepass:env KEYSTORE_PASSWORD -alias "$alias" 2>/dev/null | sed -n 's/^.*SHA256: //p' | head -1)
got=$(keytool -printcert -jarfile "$out" | sed -n 's/^.*SHA256: //p' | head -1)
if [ -z "$got" ] || [ "$want" != "$got" ]; then echo "::error::The bundle is not signed with the upload key."; exit 1; fi
echo "Signed with the upload key. SHA-256 fingerprint: $got"

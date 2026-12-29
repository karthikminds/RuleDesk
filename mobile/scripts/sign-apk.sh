#!/usr/bin/env bash
# Signs the app people download from ruledesk.in with Karthik's own key.
#   sign-apk.sh <apk made by gradle> <signed apk to write>
# Reads KEYSTORE_FILE and KEYSTORE_PASSWORD from the environment; the password is
# never written to a file or printed. Android only updates an installed app when
# the new one has the same key, so once scripts/app-key.sha256 holds the key's
# fingerprint, any other key is refused.
set -euo pipefail
in="$1"; out="$2"
here=$(cd "$(dirname "$0")" && pwd)
tools=$(ls -d "${ANDROID_HOME:?}"/build-tools/*/ | sort -V | tail -1)
alias=$(keytool -list -v -keystore "$KEYSTORE_FILE" -storepass:env KEYSTORE_PASSWORD 2>/dev/null | sed -n 's/^Alias name: //p' | head -1) || true
if [ -z "$alias" ]; then
  echo "::error::The key could not be opened. Check that ANDROID_KEYSTORE_BASE64 holds the whole key text and ANDROID_KEYSTORE_PASSWORD the right password."
  exit 1
fi
want=$(keytool -list -v -keystore "$KEYSTORE_FILE" -storepass:env KEYSTORE_PASSWORD -alias "$alias" 2>/dev/null | sed -n 's/^.*SHA256: //p' | head -1 | tr -d ':' | tr 'A-F' 'a-f')
if [ -f "$here/app-key.sha256" ] && [ "$(tr -d ' \r\n' < "$here/app-key.sha256")" != "$want" ]; then
  echo "::error::This is not the key the earlier versions were signed with. Phones would refuse the new version."
  exit 1
fi
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
"${tools}zipalign" -P 16 -f 4 "$in" "$tmp/aligned.apk"
"${tools}apksigner" sign --ks "$KEYSTORE_FILE" --ks-key-alias "$alias" --ks-pass env:KEYSTORE_PASSWORD \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --v4-signing-enabled false \
  --out "$out" "$tmp/aligned.apk"
"${tools}zipalign" -c -P 16 4 "$out"
got=$("${tools}apksigner" verify --print-certs "$out" | sed -n 's/^.*certificate SHA-256 digest: //p' | sort -u)
if [ -z "$got" ] || [ "$want" != "$got" ]; then echo "::error::The app is not signed with the right key."; exit 1; fi
echo "Signed. SHA-256 fingerprint of the key: $got"

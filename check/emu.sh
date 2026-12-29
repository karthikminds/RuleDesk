#!/usr/bin/env bash
# emu.sh <api level> <apk> <real|mock> <out folder>
set -uo pipefail
api=$1 apk=$2 which=$3 out=$4
sdk="$ANDROID_HOME/cmdline-tools/latest/bin"
img="system-images;android-$api;google_apis;x86_64"
"$sdk/sdkmanager" --install "$img" emulator platform-tools < /dev/null | tail -3
echo no | "$sdk/avdmanager" create avd -n t --force -k "$img" -d pixel_4 | tail -1
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
emulator -avd t -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -memory 4096 -cores 3 > /tmp/emu.log 2>&1 &
timeout 420 adb wait-for-device
for _ in $(seq 120); do [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break; sleep 3; done
adb shell input keyevent 82; adb shell settings put global window_animation_scale 0; adb shell settings put global transition_animation_scale 0; adb shell settings put global animator_duration_scale 0
adb shell settings put secure show_ime_with_hard_keyboard 1
sleep 15
adb install -r "$apk"
timeout 1200 python3 check/drive.py "$which" "$out" 2>&1 | tee "$out.txt"; mv "$out.txt" "$out/run.txt"
adb emu kill || true

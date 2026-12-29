#!/usr/bin/env bash
# emu.sh <api level> <apk> <real|mock> <out folder>
set -uo pipefail
api=$1 apk=$2 which=$3 out=$4
export ANDROID_AVD_HOME="$HOME/avd"; mkdir -p "$ANDROID_AVD_HOME"
sdk="$ANDROID_HOME/cmdline-tools/latest/bin"
img="system-images;android-$api;google_apis;x86_64"
"$sdk/sdkmanager" --install "$img" emulator platform-tools < /dev/null > /tmp/sdk.log 2>&1; tail -c 300 /tmp/sdk.log
sudo rm -rf /usr/share/dotnet /opt/ghc /usr/local/share/boost; df -h / | tail -1; ls -l /dev/kvm
echo no | "$sdk/avdmanager" create avd -n t --force -k "$img" -d pixel_4 | tail -1
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
emulator -avd t -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader -memory 4096 -cores 3 -partition-size 4096 > /tmp/emu.log 2>&1 &
sleep 25; echo '--- emulator'; head -40 /tmp/emu.log; pgrep -fa qemu | cut -c1-80 || { echo NO EMULATOR; exit 1; }
timeout 200 adb wait-for-device
for _ in $(seq 120); do [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break; sleep 3; done
echo booted; timeout 20 adb shell input keyevent 82; adb shell settings put global window_animation_scale 0; adb shell settings put global transition_animation_scale 0; adb shell settings put global animator_duration_scale 0
adb shell settings put secure show_ime_with_hard_keyboard 1
sleep 15
adb shell getprop ro.build.version.release; timeout 150 adb install -r "$apk" || { adb logcat -d | tail -50; }
timeout 500 python3 check/drive.py "$which" "$out" 2>&1 | tee "$out.txt"; mv "$out.txt" "$out/run.txt"
timeout 10 adb emu kill || true; pkill -f qemu || true

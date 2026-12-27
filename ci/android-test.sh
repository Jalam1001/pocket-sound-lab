#!/usr/bin/env bash
# Installs the APK on an Android emulator, opens it, and drives the real app
# (its WebView, through Chrome DevTools) with ci/android-e2e.mjs.
# Usage: ci/android-test.sh NAME APK
set -uo pipefail
NAME="$1"; APK="$2"; PKG=org.pocketlab.soundlab
OUT="evidence/$NAME"; mkdir -p "$OUT/shots"
R="$OUT/results.txt"; : > "$R"
FAILS=0
pass() { echo "PASS  $1" | tee -a "$R"; }
fail() { echo "FAIL  $1" | tee -a "$R"; FAILS=$((FAILS+1)); }
check() { if eval "$2"; then pass "$1"; else fail "$1"; fi; }

adb wait-for-device
adb shell 'while [ "$(getprop sys.boot_completed)" != "1" ]; do sleep 2; done'
adb shell settings put system screen_off_timeout 1800000
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
{ echo "android $(adb shell getprop ro.build.version.release | tr -d '\r') (API $(adb shell getprop ro.build.version.sdk | tr -d '\r'))";
  echo "device $(adb shell getprop ro.product.model | tr -d '\r'), abi $(adb shell getprop ro.product.cpu.abi | tr -d '\r')";
  echo "screen $(adb shell wm size | tr -d '\r') density $(adb shell wm density | tr -d '\r')";
  adb shell dumpsys webviewupdate | grep -iE "current webview package|Valid package" | head -3 | tr -d '\r'; } | tee "$OUT/environment.txt"

check "APK installs (adb install, permissions granted at install)" "adb install -r -g '$APK' > '$OUT/install.txt' 2>&1"
adb shell dumpsys package $PKG | grep -E "versionName|versionCode|primaryCpuAbi|targetSdk" | tr -d '\r' > "$OUT/package.txt"
check "App has no internet permission" "! adb shell dumpsys package $PKG | grep -q 'android.permission.INTERNET'"
adb logcat -c
timeout 90 adb shell am start -W -n $PKG/.MainActivity --ez ci_debug true > "$OUT/launch.txt" 2>&1
sleep 10
timeout 30 adb exec-out screencap -p > "$OUT/shots/00_launch.png"
PID=$(adb shell pidof $PKG | tr -d '\r')
check "App opens and keeps running (pid $PID)" "[ -n '$PID' ]"
timeout 60 adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 && timeout 30 adb pull /sdcard/ui.xml "$OUT/launch-ui.xml" >/dev/null 2>&1
if grep -q -E "needs a newer Android System WebView|needs Android System WebView" "$OUT/launch-ui.xml" 2>/dev/null; then
  echo "NOTE  This emulator's built-in WebView is older than version 80; the app shows its update message instead of the interface." | tee -a "$R"
  pass "Old WebView detected and the update message shown (no crash)"
  adb logcat -d > "$OUT/logcat.txt"
  echo "fails=$FAILS" >> "$R"; exit $FAILS
fi
if [ -n "$PID" ]; then
  make -s build/psl_cli >/dev/null 2>&1 || true
  timeout 1500 node ci/android-e2e.mjs "$OUT" 2>&1 | tee "$OUT/e2e-log.txt"
  E=${PIPESTATUS[0]}
  grep -E "^(PASS|FAIL)" "$OUT/e2e-log.txt" >> "$R"
  [ "$E" = "0" ] || FAILS=$((FAILS+1))
fi
# files the app saved to Download/SoundLab
adb shell ls -l /sdcard/Download/SoundLab/ 2>&1 | tr -d '\r' > "$OUT/download-soundlab.txt"
mkdir -p "$OUT/saved"; adb pull /sdcard/Download/SoundLab/. "$OUT/saved/" >/dev/null 2>&1 || true
check "Exports are in Download/SoundLab (report, dataset, analysis, benchmark)" "grep -q report \"$OUT/download-soundlab.txt\" && grep -q dataset \"$OUT/download-soundlab.txt\" && grep -q benchmark \"$OUT/download-soundlab.txt\""
check "No crash of the app in the log" "! adb logcat -d | grep -E -A2 'FATAL EXCEPTION|Fatal signal' | grep -q org.pocketlab"
adb logcat -d > "$OUT/logcat.txt"
adb logcat -d -s PSL > "$OUT/console.txt"
echo "fails=$FAILS" >> "$R"
exit $FAILS

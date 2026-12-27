#!/usr/bin/env bash
# Builds PocketSoundLab-v<version>.apk without Gradle, from the Android SDK
# build tools, platform android.jar and NDK (preinstalled on GitHub's Ubuntu
# runners). The C engine is compiled for all four Android ABIs from the same
# sources and flags as the WebAssembly build.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VERSION_NAME="${VERSION_NAME:-0.1.0}"
VERSION_CODE="${VERSION_CODE:-1}"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}"
BT="$SDK/build-tools/$(ls "$SDK/build-tools" | sort -V | tail -1)"
PLAT="${ANDROID_PLATFORM:-$(ls "$SDK/platforms" | grep -E '^android-[0-9]+$' | sort -V | grep -E 'android-3[4-9]' | head -1)}"
JAR="$SDK/platforms/$PLAT/android.jar"
NDK="${ANDROID_NDK_ROOT:-${ANDROID_NDK_HOME:-$SDK/ndk/$(ls "$SDK/ndk" | sort -V | tail -1)}}"
TC="$NDK/toolchains/llvm/prebuilt/linux-x86_64/bin"
B="$ROOT/build/android"
SRC="$ROOT/android/app/src/main"
echo "build-tools $BT, platform $PLAT, NDK $NDK"
rm -rf "$B" && mkdir -p "$B/gen" "$B/classes" "$B/apk/lib" "$B/assets"

# 1. native engine, four ABIs
CSRC="core/src/jsonw.c core/src/dsp.c core/src/decoder.c core/src/analyzer.c core/src/live.c core/src/signals.c core/src/dispatch.c research/src/stats.c android/app/src/main/cpp/psl_jni.c"
for pair in arm64-v8a:aarch64-linux-android armeabi-v7a:armv7a-linux-androideabi x86_64:x86_64-linux-android x86:i686-linux-android; do
  abi=${pair%%:*}; tri=${pair##*:}
  mkdir -p "$B/apk/lib/$abi"
  (cd "$ROOT" && "$TC/${tri}26-clang" -O2 -ffp-contract=off -std=c11 -D_POSIX_C_SOURCE=200809L -fPIC -shared -fvisibility=default \
     -Wl,-z,max-page-size=16384 -Wl,--build-id=none -o "$B/apk/lib/$abi/libpsl.so" $CSRC -lm -llog)
  "$TC/llvm-strip" --strip-unneeded "$B/apk/lib/$abi/libpsl.so"
done
ls -l "$B"/apk/lib/*/libpsl.so

# 2. web interface and samples as assets (same files as the web app)
python3 "$ROOT/tools/stage_web.py" --app-only "$B/assets/app"
rm -f "$B/assets/app/sw.js" "$B/assets/app/manifest.webmanifest"

# 3. resources, manifest, Java
"$BT/aapt2" compile --dir "$SRC/res" -o "$B/res.zip"
"$BT/aapt2" link -I "$JAR" --manifest "$SRC/AndroidManifest.xml" \
  --min-sdk-version 26 --target-sdk-version 34 --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" \
  -A "$B/assets" --java "$B/gen" -o "$B/base.apk" "$B/res.zip"
find "$SRC/java" "$B/gen" -name '*.java' > "$B/sources.txt"
javac -nowarn -encoding UTF-8 --release 11 -classpath "$JAR" -d "$B/classes" @"$B/sources.txt" 2>&1 | grep -v '^Picked up' || true
test -f "$B/classes/org/pocketlab/soundlab/MainActivity.class"
"$BT/d8" --min-api 26 --release --lib "$JAR" --output "$B" $(find "$B/classes" -name '*.class') 2>&1 | grep -v '^Picked up' || true
test -s "$B/classes.dex"

# 4. package, align, sign with the project's fixed key
cp "$B/base.apk" "$B/unsigned.apk"
(cd "$B" && zip -q -X unsigned.apk classes.dex && cd apk && zip -q -X -r ../unsigned.apk lib)
"$BT/zipalign" -f -p 4 "$B/unsigned.apk" "$B/aligned.apk"
mkdir -p "$ROOT/apk"
OUT="$ROOT/apk/PocketSoundLab-v$VERSION_NAME.apk"
"$BT/apksigner" sign --ks "$ROOT/signing/pocket-sound-lab.keystore" --ks-pass pass:android \
  --ks-key-alias pocketsoundlab --key-pass pass:android \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --out "$OUT" "$B/aligned.apk" 2>&1 | grep -v '^Picked up' || true
"$BT/apksigner" verify --verbose --print-certs "$OUT" 2>&1 | grep -v '^Picked up' | head -20
ls -l "$OUT"; sha256sum "$OUT"

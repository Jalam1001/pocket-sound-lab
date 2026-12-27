#!/usr/bin/env bash
# Builds web/app/engine/psl.wasm from the same C sources as the Android NDK build.
# Needs Zig (used here only as a C compiler with a bundled WASI libc).
# WebAssembly features are limited to those in Chrome/WebView 80+, Firefox 79+
# and Safari 15+ (no multi-value or reference types, which newer compilers
# enable by default and older WebViews cannot load).
set -euo pipefail
cd "$(dirname "$0")/.."
ZIG="${ZIG:-python3 -m ziglang}"
mkdir -p web/app/engine
$ZIG cc --target=wasm32-wasi -mcpu=mvp -mmutable-globals -msign-ext -mnontrapping-fptoint -mbulk-memory -mexec-model=reactor -O2 -ffp-contract=off -std=c11 -D_POSIX_C_SOURCE=200809L \
  -o web/app/engine/psl.wasm \
  core/src/jsonw.c core/src/dsp.c core/src/decoder.c core/src/analyzer.c core/src/live.c \
  core/src/signals.c core/src/dispatch.c research/src/stats.c tools/wasm_glue.c \
  -Wl,--export=psl_dispatch -Wl,--export=psl_free -Wl,--export=malloc -Wl,--export=free \
  -Wl,--initial-memory=33554432 -Wl,--max-memory=4294901760 -Wl,-z,stack-size=1048576 -Wl,--strip-all
ls -l web/app/engine/psl.wasm

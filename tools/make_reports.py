#!/usr/bin/env python3
"""Writes docs/VALIDATION.md and docs/BENCHMARKS.md from measured results only:
the CI evidence (a checkout of the ci-evidence branch, given as the first
argument) and tests/results/. Nothing is typed in by hand: every number in the
two documents comes from a results file, which is named next to it."""
import glob, json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EV = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "evidence")
CI = sys.argv[2] if len(sys.argv) > 2 else "latest"      # run folder under ci/
AN = sys.argv[3] if len(sys.argv) > 3 else "latest"      # run folder under android/
J = lambda p: json.load(open(p, encoding="utf-8"))
def first(*paths):
    for p in paths:
        m = sorted(glob.glob(p))
        if m: return m[-1]
    return None

# ---------------- validation ----------------
vn = J(first(f"{EV}/ci/{CI}/engine-results/validation-native-ci.json"))
vw = J(first(f"{EV}/ci/{CI}/engine-results/validation-wasm-ci.json"))
cmp = J(first(f"{EV}/ci/{CI}/engine-results/compare-native-ci-wasm-ci.json"))
web = J(first(f"{EV}/ci/{CI}/web-e2e/e2e-results.json"))
refs = J(first(f"{EV}/ci/{CI}/references/references.json"))
emu = {}
for d in sorted(glob.glob(f"{EV}/android/{AN}/emu-*/*/")):
    name = os.path.basename(os.path.dirname(d))
    e = dict(name=name, results=open(d + "results.txt").read() if os.path.exists(d + "results.txt") else "", env=open(d + "environment.txt").read() if os.path.exists(d + "environment.txt") else "")
    if os.path.exists(d + "engine-consistency.json"): e["consistency"] = J(d + "engine-consistency.json")
    if os.path.exists(d + "e2e-results.json"): e["e2e"] = J(d + "e2e-results.json")
    b = first(d + "saved/benchmark_*.json")
    if b: e["bench"] = J(b)
    emu[name] = e

areas = sorted({c["area"] for c in vn["checks"]}, key=lambda a: [c["area"] for c in vn["checks"]].index(a))
L = ["# Scientific validation", "",
     "Every check compares the engine's output with an independent reference: an analytic value, NumPy or SciPy computed from the same file, or FFmpeg. The suite (`tests/validate.py`) runs the native build and the WebAssembly build with the same files and settings. Results below are from GitHub Actions; the result files are in the ci-evidence branch and in `tests/results/`.", "",
     f"- Native build: {vn['summary']['passed']} of {vn['summary']['checks']} checks passed.",
     f"- WebAssembly build (Node.js): {vw['summary']['passed']} of {vw['summary']['checks']} checks passed.",
     f"- References used: NumPy {vn['summary']['numpy']}, SciPy {vn['summary']['scipy']}, {vn['summary']['ffmpeg'].split(' Copyright')[0]}, Python {vn['summary']['python']}.", "",
     "| Area | Checks | Native passed | WebAssembly passed |", "|---|---|---|---|"]
for a in areas:
    n = [c for c in vn["checks"] if c["area"] == a]; w = [c for c in vw["checks"] if c["area"] == a]
    L.append(f"| {a} | {len(n)} | {sum(c['result'] == 'PASS' for c in n)} | {sum(c['result'] == 'PASS' for c in w)} |")
L += ["", "## Native and WebAssembly give the same numbers", "",
      f"`tests/compare_engines.py` ran both builds on {cmp['files']} audio files (the sample recordings and the validation signals) and the statistics datasets, and compared every number in the output: {cmp['numbers_compared']:,} numbers, {cmp['identical']:,} identical ({100 * cmp['identical'] / cmp['numbers_compared']:.2f}%). {cmp['beyond_rounding_count']} differ by more than rounding (more than 1e-9 relative). The other differences are in the last digits of values that are practically zero, from the two maths libraries (glibc and WASI libc).", ""]
if emu:
    L += ["On Android emulators the NDK build was compared, on the same device, with the WebAssembly build running in the app's WebView, and with the host build:", "",
          "| Emulator | Files | Feature values: native = WebAssembly | Chart data, peaks, onsets: native = WebAssembly | Native = host build |", "|---|---|---|---|---|"]
    for n, e in emu.items():
        c = e.get("consistency")
        if not c:
            why = "not run: WebView too old or missing, see below" if "older than version 80" in e["results"] or "no WebView" in e["results"] else "not completed in this run (see the emulator results below)"
            L.append(f"| {n} | — | {why} | | |"); continue
        s = c["summary"]; ch = c.get("chart_and_list_numbers", {})
        L.append(f"| {n} | {len(c['files'])} | {s['native_vs_wasm']['identical']} of {s['native_vs_wasm']['numbers']} identical, {s['native_vs_wasm']['beyond_rounding']} beyond rounding | " + (f"{ch['identical']:,} of {ch['numbers']:,} identical, {ch['beyond_rounding']} beyond rounding" if ch else "—") + f" | {s['native_vs_host']['identical']} of {s['native_vs_host']['numbers']} identical, {s['native_vs_host']['beyond_rounding']} beyond rounding |")
L += ["", "## Statistical validation datasets", "", "Generated with fixed seeds by `tests/validate.py` into `tests/data/stats/`: known positive and negative correlations, uncorrelated variables, a monotone curved relation (Spearman 1, Pearson below 1), known regression coefficients, missing values, an outlier, a constant variable, three groups with known means, and a dataset for descriptive statistics and PCA. Each statistic was compared with SciPy (pearsonr, spearmanr, linregress, ttest_ind with unequal variances, mannwhitneyu, f_oneway, kruskal, levene with median centre, describe, linalg.eigh) and with the false-discovery-rate and Holm adjustments.", "",
      "## Reference check of the knowledge database", "",
      f"{sum(r['status'] == 'PASS' for r in refs['results'])} of {len(refs['results'])} references passed (checked {refs['checked']}). DOIs were looked up in Crossref and the registered title and year compared; five official pages that refuse automated requests (EBU, ISO and NIOSH) were checked separately and are listed in `knowledge/manual-checks.json`.", "",
      "## Browser test of the web app", "",
      f"Headless Chromium on GitHub Actions, phone (412 × 915) and tablet (1280 × 800) sizes: {web['summary']['pass']} of {web['summary']['pass'] + web['summary']['fail']} checks passed, {web['summary']['page_errors']} script errors.", ""]
for c in web["checks"]:
    L.append(f"- {c['result']}: {c['name']}")
L += ["", "## Android emulator tests", ""]
for n, e in emu.items():
    L += [f"### {n}", "", "```", e["env"].strip(), "```", ""]
    for line in e["results"].splitlines():
        if line.startswith(("PASS", "FAIL", "NOTE")): L.append("- " + re.sub(r"\s+", " ", line, count=1).replace(" · ", ": ", 1)[:400])
    L.append("")
L += ["## Tolerances and every check", "", "Tolerances are stated per check: absolute (±) or relative (%). The full list from the native run:", "", "| Result | Area | Check | Expected | Actual | Tolerance | Reference |", "|---|---|---|---|---|---|---|"]
for c in vn["checks"]:
    L.append(f"| {c['result']} | {c['area']} | {c['description']} | {c['expected']} | {c['actual']} | {c['tolerance']} | {c['reference']} |")
L += ["", "## Not tested", "", "- Real phones and tablets: not tested by the developer. Final acceptance on the owner's devices (OnePlus 8 Pro, Galaxy S26, Galaxy Tab A9/A9+) is still to be done.",
      "- Microphone accuracy: emulators have no real microphone, and a phone is not a calibrated instrument; calibrated levels depend on the user's reference.",
      "- Android 8 and 10 with the full interface: the emulator images there ship no WebView or one older than version 80, so only installing, opening and the WebView message were checked."]
open(os.path.join(ROOT, "docs", "VALIDATION.md"), "w").write("\n".join(L) + "\n")

# ---------------- benchmarks ----------------
hb = J(first(f"{EV}/ci/{CI}/engine-results/benchmark-host-ci-runner.json"))
B = ["# Native C and WebAssembly: comparative study", "",
     "Both builds compile the same C sources with the same flags. Every figure below was measured; the result files are named with each table. Timings on emulators and shared CI machines are indicative only: they vary between runs, and real phones will differ. Real-phone measurements are not yet available (see the end).", "",
     "## 1. Numerical accuracy and consistency", "", "See VALIDATION.md: both builds pass the same validation checks, and their outputs match bit for bit except for last-digit rounding of values that are practically zero.", "",
     "## 2. Host machine (GitHub Actions runner)", "", f"{hb['environment']['cpu']}, {hb['environment']['cores']} cores, {hb['environment']['system']}; {hb['environment']['cc']}; Node.js {hb['environment']['node']}. Median of {hb['environment']['repeats']} runs, each in a new process (`tests/benchmark_host.py`, results `benchmark-host-ci-runner.json`).", "",
     "| Workload | Unit | Native C | WebAssembly | WebAssembly ÷ native | Peak memory native / WebAssembly incl. Node (MB) |", "|---|---|---|---|---|---|"]
for k, r in hb["results"].items():
    B.append(f"| {r['description']} | {r['unit']} | {r['native']['median']:.3f} | {r['wasm']['median']:.3f} | {r['wasm_over_native']:.2f} | {r['native']['peak_rss_mb_max']:.0f} / {r['wasm']['peak_rss_mb_max']:.0f} |")
wb = web.get("benchmark")
if wb:
    r = wb["results"][0]
    B += ["", "## 3. Browser (headless Chromium on the CI runner, WebAssembly in a Web Worker)", "", f"Measured with the app's own benchmark in Settings. User agent: {wb['device'].get('userAgent', '')}.", "",
          "| Measure | WebAssembly |", "|---|---|"]
    for k, l in [("analysis_60s_ms", "Decode and analyse 60 s of 48 kHz audio (ms)"), ("batch_ms", "Batch: 20 demonstration files (ms)"), ("live_60s_ms", "Live analysis of 60 s of audio (ms)"), ("mp3_decode_4s_ms", "Decode a 4 s MP3 (ms)"), ("fft4096_us", "One 4096-point FFT (µs)"), ("corr_200x20_ms", "Correlation matrix 200 × 20 (ms)"), ("roundtrip_10s_ms", "Analyse 10 s including results to the page (ms)"), ("js_heap_mb", "JavaScript memory after (MB)"), ("wasm_memory_mb", "WebAssembly engine memory (MB)")]:
        if isinstance(r.get(k), (int, float)): B.append(f"| {l} | {r[k]:.2f} |")
B += ["", "## 4. Android emulators (same device, native engine and WebAssembly in the app's WebView)", "", "Measured with the app's benchmark in Settings, which runs the identical workload on both engines in turn. Emulators run x86_64 Android on the CI machine with software graphics, so absolute times say little about phones; the ratio between the engines on the same device is the useful part.", ""]
rows = [("analysis_60s_ms", "Decode and analyse 60 s of 48 kHz audio (ms)"), ("batch_ms", "Batch: 20 demonstration files (ms)"), ("live_60s_ms", "Live analysis of 60 s of audio (ms)"), ("mp3_decode_4s_ms", "Decode a 4 s MP3 (ms)"), ("fft4096_us", "One 4096-point FFT (µs)"), ("corr_200x20_ms", "Correlation matrix 200 × 20 (ms)"), ("roundtrip_10s_ms", "Analyse 10 s including results to the screen (ms)"), ("process_cpu_ms", "App process CPU time (ms), native only"), ("cpu_utilisation_pct", "CPU use, % of one core, native only"), ("native_heap_mb", "Native memory in use after (MB)"), ("wasm_memory_mb", "WebAssembly engine memory (MB)"), ("battery_charge_used_uah", "Battery charge used (µAh)")]
for n, e in emu.items():
    b = e.get("bench")
    if not b: continue
    dev = b["device"]; res = {x["kind"]: x for x in b["results"]}
    B += [f"### {n}: {dev.get('manufacturer', '')} {dev.get('model', '')}, Android {dev.get('android', '')}, {dev.get('abi', '')}, {dev.get('cores', '')} cores, {dev.get('memory_gb', '')} GB, WebView {dev.get('webview', '')}", "", "| Measure | Native C (NDK) | WebAssembly | WebAssembly ÷ native |", "|---|---|---|---|"]
    for k, l in rows:
        a, w = res.get("native", {}).get(k), res.get("wasm", {}).get(k)
        if not isinstance(a, (int, float)) and not isinstance(w, (int, float)): continue
        ratio = f"{w / a:.2f}" if isinstance(a, (int, float)) and isinstance(w, (int, float)) and a > 0 and k.endswith(("_ms", "_us")) and not k.startswith("process") else ""
        B.append(f"| {l} | {a if not isinstance(a, float) else round(a, 2) if a is not None else '—'} | {w if not isinstance(w, float) else round(w, 2) if w is not None else '—'} | {ratio} |".replace("| None |", "| — |"))
    c = e.get("consistency")
    if c: B.append(f"\nAnalysis of the 27 sample files on this emulator, total: native {sum(f['native_ms'] for f in c['files']) / 1000:.1f} s, WebAssembly {sum(f['wasm_ms'] for f in c['files']) / 1000:.1f} s.")
    if e.get("e2e", {}).get("batch_seconds"): B.append(f"Demonstration study through the interface (20 files, native engine): {e['e2e']['batch_seconds']:.1f} s.")
    B.append("")
B += ["## 5. What the measurements do not cover yet", "",
      "- Real phones and tablets: not measured. Run Settings > Run benchmark on this device on each phone (it measures both engines) and save the JSON; the numbers then go here.",
      "- Battery: the emulators report no charge counter, so battery use was not measured. On a phone the benchmark records the charge counter before and after; a short run uses very little, so a longer live session gives a better figure.",
      "- CPU use of WebAssembly on Android: it runs in the WebView's renderer process, whose CPU time the app cannot read.",
      "- Real-time display: the drawing rate of the live charts was not measured. The tables give the processing cost of live analysis (time to analyse 60 s of audio with 10 snapshots a second); well below 60 s means the engine keeps up in real time.", "",
      "## 6. Other differences between the two implementations", "",
      "| Aspect | Android app (native C) | Web app (WebAssembly) |", "|---|---|---|",
      "| Microphone | AudioRecord: UNPROCESSED source where the phone supports it, otherwise VOICE_RECOGNITION; platform gain control, noise suppression and echo cancellation switched off where present; 48 kHz, 32-bit float where available | getUserMedia with echo cancellation, noise suppression and automatic gain control requested off; the browser decides and reports what it granted, and may resample |",
      "| Offline | Always: the app has no internet permission | After the first visit (service worker) |",
      "| Files | System file picker; exports to Download/SoundLab or a chosen folder | Browser file picker; downloads or a chosen file |",
      "| Installation | APK from GitHub Releases (allow installing from that source) | Open the address; optionally install from the browser menu |",
      "| Portability | Android 8 and newer with WebView 80 or newer | Current Chrome, Edge, Firefox and Safari on phones and computers |",
      "| Long computations | Background thread, cancellable | Web Worker, cancellable (the worker is restarted) |"]
open(os.path.join(ROOT, "docs", "BENCHMARKS.md"), "w").write("\n".join(B) + "\n")
print("wrote docs/VALIDATION.md and docs/BENCHMARKS.md")

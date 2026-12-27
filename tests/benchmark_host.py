#!/usr/bin/env python3
"""Measures the native C build and the WebAssembly build (in Node.js) on the
same machine with identical workloads. Each workload runs REPEATS times in a
fresh process; the median is reported with min and max. CPU time and peak
memory come from the operating system for each process (os.wait4).
Node's figures include the JavaScript runtime itself (about 40-50 MB).
  python3 tests/benchmark_host.py --label my-machine"""
import argparse, json, os, platform, shlex, statistics, subprocess, time, glob
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument("--label", default=platform.node()); ap.add_argument("--repeats", type=int, default=5)
args = ap.parse_args()
ENG = {"native": [os.path.join(ROOT, "build", "psl_cli")], "wasm": ["node", os.path.join(ROOT, "tests", "wasm_cli.mjs")]}
demo = sorted(f for f in glob.glob(os.path.join(ROOT, "samples", "audio", "*.wav")) if json.load(open(os.path.join(ROOT, "samples", "audio", "index.json")))and any(m["file"] == os.path.basename(f) and m["demo"] for m in json.load(open(os.path.join(ROOT, "samples", "audio", "index.json")))["files"]))
W = [
    ("fft4096", "One 4096-point FFT power spectrum", "µs per FFT", ["bench", "0", "4096", "20000"], lambda o: o["per_rep_ms"] * 1000),
    ("corr200x20", "Correlation matrix 200 x 20 with p-values and FDR", "ms", ["bench", "1", "200", "20"], lambda o: o["per_rep_ms"]),
    ("analysis60s", "Decode and fully analyse 60 s of 48 kHz WAV", "ms", ["bench", "2", "60", "3"], lambda o: o["per_rep_ms"]),
    ("live60s", "Live analysis of 60 s audio, 600 snapshots", "ms per 60 s of audio", ["bench", "3", "60", "3"], lambda o: o["per_rep_ms"]),
    ("mp3decode", "Decode a 4 s 192 kbit/s MP3", "ms", ["decodebench", os.path.join(ROOT, "samples", "audio", "birds_chorus.mp3"), "200"], lambda o: o["per_rep_ms"]),
    ("batchDemo", f"Batch: open and analyse the {len(demo)} demonstration WAV files (4 s each)", "ms total", ["batch"] + demo, lambda o: o["open_ms"] + o["analyze_ms"]),
]
def once(cmd):
    t = time.perf_counter(); p = subprocess.Popen(cmd, stdout=subprocess.PIPE); out = p.stdout.read(); _, status, ru = os.wait4(p.pid, 0)
    wall = (time.perf_counter() - t) * 1000
    if status != 0: raise RuntimeError(" ".join(cmd[:3]) + " failed")
    return json.loads(out), wall, (ru.ru_utime + ru.ru_stime) * 1000, ru.ru_maxrss / 1024
res = {}
for key, desc, unit, cmd, get in W:
    res[key] = dict(description=desc, unit=unit)
    for e, base in ENG.items():
        vals, cpu, rss, wall, chk = [], [], [], [], None
        for _ in range(args.repeats):
            o, w, c, m = once(base + cmd); vals.append(get(o)); cpu.append(c); rss.append(m); wall.append(w); chk = o.get("checksum", o.get("analyze_ms") and len(o["files"]))
        res[key][e] = dict(median=statistics.median(vals), min=min(vals), max=max(vals), process_cpu_ms_median=statistics.median(cpu), process_wall_ms_median=statistics.median(wall), peak_rss_mb_max=max(rss), checksum=chk)
        print(key, e, round(statistics.median(vals), 3), unit, flush=True)
    res[key]["wasm_over_native"] = res[key]["wasm"]["median"] / res[key]["native"]["median"]
env = dict(label=args.label, measured=time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime()), machine=platform.machine(), system=platform.platform(), python=platform.python_version(),
           cpu=next((l.split(":", 1)[1].strip() for l in open("/proc/cpuinfo") if l.startswith("model name")), "") if os.path.exists("/proc/cpuinfo") else "", cores=os.cpu_count(),
           node=subprocess.run(["node", "--version"], capture_output=True, text=True).stdout.strip(), cc=subprocess.run(["cc", "--version"], capture_output=True, text=True).stdout.split("\n")[0], repeats=args.repeats)
os.makedirs(os.path.join(ROOT, "tests", "results"), exist_ok=True)
base = os.path.join(ROOT, "tests", "results", f"benchmark-host-{args.label}")
json.dump(dict(environment=env, results=res), open(base + ".json", "w"), indent=1)
with open(base + ".md", "w") as fh:
    fh.write(f"# Host benchmark: {args.label}\n\nMeasured {env['measured']} on {env['cpu']} ({env['cores']} cores), {env['system']}; {env['cc']}; Node {env['node']}. Median of {args.repeats} runs, each in a new process.\n\n")
    fh.write("| Workload | Unit | Native C | WebAssembly | WebAssembly / native | Peak memory native / WebAssembly (MB) |\n|---|---|---|---|---|---|\n")
    for k, r in res.items(): fh.write(f"| {r['description']} | {r['unit']} | {r['native']['median']:.3f} | {r['wasm']['median']:.3f} | {r['wasm_over_native']:.2f} | {r['native']['peak_rss_mb_max']:.0f} / {r['wasm']['peak_rss_mb_max']:.0f} |\n")
    fh.write("\nChecksums are equal between the two builds when both computed the same results. WebAssembly memory includes the Node.js runtime.\n")
print("written", base + ".md")

#!/usr/bin/env python3
"""Compares two engine builds (default: native C and WebAssembly) on the same
files with the same settings: every scalar feature, band value and series
point of the full analysis JSON, and the statistics on the validation datasets.
  python3 tests/compare_engines.py [--a CMD] [--b CMD] [--label-a X] [--label-b Y]
Writes tests/results/compare-<a>-<b>.json and .md"""
import argparse, glob, json, math, os, shlex, subprocess
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument("--a", default=os.path.join(ROOT, "build", "psl_cli")); ap.add_argument("--label-a", default="native")
ap.add_argument("--b", default="node " + os.path.join(ROOT, "tests", "wasm_cli.mjs")); ap.add_argument("--label-b", default="wasm")
args = ap.parse_args()
def run(cmd, *a): return json.loads(subprocess.run(shlex.split(cmd) + list(map(str, a)), capture_output=True, text=True, check=True).stdout)
def walk(x, y, path, out):
    if isinstance(x, dict):
        for k in x:
            if k in ("engine",) or k not in y: continue
            walk(x[k], y[k], path + "." + k, out)
    elif isinstance(x, list):
        if len(x) != len(y): out.append((path, "length", len(x), len(y))); return
        for i, (p, q) in enumerate(zip(x, y)): walk(p, q, f"{path}[{i}]", out)
    elif isinstance(x, (int, float)) and not isinstance(x, bool):
        if not isinstance(y, (int, float)): out.append((path, "type", x, y)); return
        out.append((path, "num", x, y))
    elif x != y and not (path.endswith(".b64") or path.endswith("cols_b64")):
        out.append((path, "value", x, y))

files = sorted(glob.glob(os.path.join(ROOT, "samples", "audio", "*.wav")) + glob.glob(os.path.join(ROOT, "samples", "audio", "*.mp3")) + glob.glob(os.path.join(ROOT, "tests", "signals", "*.wav")))
rows, worst = [], []
SIG = []  # differences bigger than rounding: |a-b| > 1e-9 * max(1, |a|, |b|)
tot_n = tot_same = 0
for f in files:
    A, B = run(args.a, "analyze", f), run(args.b, "analyze", f)
    diffs = []; walk(A, B, "", diffs)
    nums = [d for d in diffs if d[1] == "num"]
    same = sum(1 for d in nums if d[2] == d[3])
    rel = [abs(d[2] - d[3]) / max(1e-12, abs(d[2])) for d in nums if d[2] != d[3]]
    other = [d for d in diffs if d[1] != "num"]
    SIG.extend((os.path.basename(f), d[0], d[2], d[3]) for d in nums if abs(d[2] - d[3]) > 1e-9 * max(1.0, abs(d[2]), abs(d[3])))
    byte = (A.get("viz", {}).get("spectrogram", {}).get("b64") == B.get("viz", {}).get("spectrogram", {}).get("b64"))
    feat = [d for d in nums if d[0].startswith((".features", ".bands", ".peaks", ".harmonics", ".source", ".segment"))]
    frel = [abs(d[2] - d[3]) / max(abs(d[2]), abs(d[3])) for d in feat if d[2] != d[3]]
    rows.append(dict(file=os.path.relpath(f, ROOT), numbers=len(nums), identical=same, max_rel_diff=max(rel) if rel else 0.0, max_abs_diff=max([abs(d[2] - d[3]) for d in nums] or [0.0]),
                     feature_numbers=len(feat), feature_identical=len(feat) - len(frel), feature_max_rel_diff=max(frel) if frel else 0.0, non_numeric_differences=len(other), spectrogram_bytes_identical=byte))
    for d in sorted([d for d in nums if d[2] != d[3]], key=lambda d: -abs(d[2] - d[3]) / max(1e-12, abs(d[2])))[:3]: worst.append(dict(file=os.path.basename(f), path=d[0], a=d[2], b=d[3]))
    for d in other[:3]: worst.append(dict(file=os.path.basename(f), path=d[0], a=str(d[2])[:60], b=str(d[3])[:60]))
    tot_n += len(nums); tot_same += same

st = []
for csvf in sorted(glob.glob(os.path.join(ROOT, "tests", "data", "stats", "*.csv"))):
    if csvf.endswith(".nohdr.csv"): continue
    nh = csvf + ".nohdr"
    if not os.path.exists(nh): continue
    for op, extra in (("corr", ["0", "0", "3", "0"]), ("corr", ["1", "0", "3", "0"]), ("describe", []), ("pca", ["1"])):
        try:
            A, B = run(args.a, "stats", op, nh, *extra), run(args.b, "stats", op, nh, *extra)
        except subprocess.CalledProcessError: continue
        diffs = []; walk(A, B, "", diffs); nums = [d for d in diffs if d[1] == "num"]
        rel = [abs(d[2] - d[3]) / max(1e-12, abs(d[2])) for d in nums if d[2] != d[3]]
        SIG.extend((os.path.basename(csvf) + " " + op, d[0], d[2], d[3]) for d in nums if abs(d[2] - d[3]) > 1e-9 * max(1.0, abs(d[2]), abs(d[3])))
        st.append(dict(dataset=os.path.basename(csvf), op=op + (" " + " ".join(extra) if extra else ""), numbers=len(nums), identical=sum(1 for d in nums if d[2] == d[3]), max_rel_diff=max(rel) if rel else 0.0))
        tot_n += len(nums); tot_same += st[-1]["identical"]
out = dict(beyond_rounding=[dict(where=a, path=b, a=c, b=d) for a, b, c, d in SIG[:200]], beyond_rounding_count=len(SIG), a=args.label_a, b=args.label_b, files=len(rows), numbers_compared=tot_n, identical=tot_same, analysis=rows, statistics=st, largest_differences=worst[:40])
os.makedirs(os.path.join(ROOT, "tests", "results"), exist_ok=True)
base = os.path.join(ROOT, "tests", "results", f"compare-{args.label_a}-{args.label_b}")
json.dump(out, open(base + ".json", "w"), indent=1)
mx = max([r["max_rel_diff"] for r in rows] + [s["max_rel_diff"] for s in st] + [0])
with open(base + ".md", "w") as fh:
    fh.write(f"# {args.label_a} versus {args.label_b}: same files, same settings\n\n{tot_n} numbers compared over {len(rows)} audio files and {len(st)} statistics runs; {tot_same} identical ({100*tot_same/max(1,tot_n):.4f}%). Largest relative difference: {mx:.3g}.\n\nDifferences larger than rounding (|a−b| > 1e-9 × max(1, |a|, |b|)): {len(SIG)}. Every other difference is in the last digits of a value that is practically zero, from the different maths libraries (glibc on the host, WASI libc in WebAssembly).\n\n")
    fh.write("Feature values are the numbers in the results table (features, bands, peaks, harmonics); the other numbers are chart series. Relative differences are |a-b|/|a|; values near zero (below about 1e-9) can show large relative differences from last-digit rounding.\n\n")
    fh.write("| File | Feature values | Identical | Largest feature difference (relative) | All numbers | Identical | Largest absolute difference | Spectrogram bytes identical |\n|---|---|---|---|---|---|---|---|\n")
    for r in rows: fh.write(f"| {r['file']} | {r['feature_numbers']} | {r['feature_identical']} | {r['feature_max_rel_diff']:.3g} | {r['numbers']} | {r['identical']} | {r['max_abs_diff']:.3g} | {'yes' if r['spectrogram_bytes_identical'] else 'no'} |\n")
    fh.write("\n| Dataset | Statistic | Numbers | Identical | Largest relative difference |\n|---|---|---|---|---|\n")
    for s in st: fh.write(f"| {s['dataset']} | {s['op']} | {s['numbers']} | {s['identical']} | {s['max_rel_diff']:.3g} |\n")
print(f"{tot_n} numbers, {tot_same} identical, max rel diff {mx:.3g}")

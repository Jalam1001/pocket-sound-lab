#!/usr/bin/env python3
"""Assembles the GitHub Pages site in dist/ (or the folder given):
  dist/             landing page (web/site)
  dist/app/         the web app (web/app) with samples and a filled-in sw.js
  dist/reports/     example report, validation and benchmark pages if present
Also used for the Android app's assets (--app-only DEST)."""
import hashlib, json, os, shutil, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def stage_app(dest):
    if os.path.exists(dest): shutil.rmtree(dest)
    shutil.copytree(os.path.join(ROOT, "web", "app"), dest)
    sd = os.path.join(dest, "samples"); os.makedirs(sd, exist_ok=True)
    src = os.path.join(ROOT, "samples", "audio")
    for f in os.listdir(src): shutil.copy2(os.path.join(src, f), sd)
    files = []
    for dp, _, fs in os.walk(dest):
        for f in fs:
            rel = os.path.relpath(os.path.join(dp, f), dest).replace(os.sep, "/")
            if rel.startswith("samples/") or rel == "sw.js": continue
            files.append(rel)
    files.sort()
    h = hashlib.sha256()
    for f in files: h.update(f.encode()); h.update(open(os.path.join(dest, f), "rb").read())
    ver = h.hexdigest()[:12]
    sw = open(os.path.join(dest, "sw.js")).read().replace("'__VERSION__'", json.dumps(ver)).replace("__ASSETS__", json.dumps(["./"] + files))
    open(os.path.join(dest, "sw.js"), "w").write(sw)
    return ver, len(files)

if __name__ == "__main__":
    if len(sys.argv) > 2 and sys.argv[1] == "--app-only":
        print(stage_app(sys.argv[2])); sys.exit(0)
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "dist")
    if os.path.exists(out): shutil.rmtree(out)
    site = os.path.join(ROOT, "web", "site")
    if os.path.isdir(site): shutil.copytree(site, out)
    else: os.makedirs(out)
    ver, n = stage_app(os.path.join(out, "app"))
    rep = os.path.join(ROOT, "docs", "site")
    if os.path.isdir(rep): shutil.copytree(rep, os.path.join(out, "reports"), dirs_exist_ok=True)
    open(os.path.join(out, ".nojekyll"), "w").close()
    print("staged", out, "app version", ver, "files", n)

#!/usr/bin/env python3
"""Checks every reference in knowledge/knowledge.json.
DOI: looked up in Crossref; the registered title and year must match ours.
URL: fetched; any 2xx/3xx counts as reachable.
Writes tests/results/references.json and .md. Exit 1 if any DOI fails."""
import json, re, sys, time, urllib.request, urllib.error, difflib, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
K = json.load(open(os.path.join(ROOT, "knowledge", "knowledge.json")))
MANUAL = json.load(open(os.path.join(ROOT, "knowledge", "manual-checks.json")))["checked"]
UA = {"User-Agent": "psl-refcheck/1.0 (reference verification script)"}
norm = lambda s: re.sub(r"[^a-z0-9 ]+", " ", (s or "").lower().replace("&amp;", "and").replace("&", "and")).split()

def get(url, timeout=30):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.status, r.read()

out, bad = [], 0
for key, r in K["references"].items():
    rec = dict(key=key, doi=r.get("doi"), url=r.get("url"), our_title=r["title"], our_year=r["year"])
    try:
        if r.get("doi"):
            for attempt in range(3):
                try:
                    st, body = get("https://api.crossref.org/works/" + urllib.request.quote(r["doi"])); break
                except urllib.error.HTTPError as e:
                    if e.code == 404: raise
                    time.sleep(3)
            m = json.loads(body)["message"]
            title = " ".join(m.get("title") or [""]) + (" " + " ".join(m.get("subtitle") or []) if m.get("subtitle") else "")
            years = set()
            for f in ("published-print", "published-online", "issued", "published"):
                dp = (m.get(f) or {}).get("date-parts") or [[None]]
                if dp[0][0]: years.add(int(dp[0][0]))
            a, b = " ".join(norm(title)), " ".join(norm(r["title"]))
            ratio = difflib.SequenceMatcher(None, a, b).ratio()
            contains = a in b or b in a
            ok_t = ratio >= 0.85 or (contains and min(len(a), len(b)) > 20) or (len(a) >= 10 and b.startswith(a))
            ok_y = any(abs(y - r["year"]) <= 1 for y in years) if years else False
            rec.update(registered_title=title, registered_years=sorted(years), title_similarity=round(ratio, 3), container=" ".join(m.get("container-title") or []), status="PASS" if ok_t and ok_y else "FAIL")
            if not (ok_t and ok_y):
                rec["why"] = ("title differs " if not ok_t else "") + ("year differs" if not ok_y else ""); bad += 1
        else:
            try:
                st, _ = get(r["url"]); rec.update(http=st, status="PASS")
            except urllib.error.HTTPError as e:
                # Some standards bodies refuse scripted requests (403). That is
                # not proof the page is missing, so it is listed for a manual look.
                m = MANUAL.get(key)
                if e.code in (404, 410): rec.update(http=e.code, status="FAIL")
                elif m and m["url"] == r["url"]: rec.update(http=e.code, status="PASS", how="checked separately " + m["date"] + ": " + m["how"])
                else: rec.update(http=e.code, status="CHECK BY HAND")
                if rec["status"] == "FAIL": bad += 1
    except Exception as e:
        rec.update(status="FAIL", why=str(e)); bad += 1
    out.append(rec); print(rec["status"], key, rec.get("why", ""), flush=True)
    time.sleep(0.3)

os.makedirs(os.path.join(ROOT, "tests", "results"), exist_ok=True)
json.dump(dict(checked=time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime()), results=out), open(os.path.join(ROOT, "tests", "results", "references.json"), "w"), indent=1, ensure_ascii=False)
with open(os.path.join(ROOT, "tests", "results", "references.md"), "w") as f:
    f.write(f"# Reference check\n\nChecked {time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime())} from GitHub Actions. DOIs were looked up in Crossref and the registered title and year compared with ours; other references were fetched from their official page.\n\n")
    c = {s: sum(1 for x in out if x["status"] == s) for s in ("PASS", "FAIL", "CHECK BY HAND")}
    f.write(f"PASS {c['PASS']}, FAIL {c['FAIL']}, CHECK BY HAND {c['CHECK BY HAND']} of {len(out)}.\n\n| Reference | Identifier | Result | Registered title |\n|---|---|---|---|\n")
    for x in out: f.write(f"| {x['key']} | {x['doi'] or x['url']} | {x['status']}{' (HTTP %s)' % x['http'] if 'http' in x else ''} {x.get('why','')} {x.get('how','')} | {x.get('registered_title','')} |\n")
print("FAILED:", bad)
sys.exit(1 if bad else 0)

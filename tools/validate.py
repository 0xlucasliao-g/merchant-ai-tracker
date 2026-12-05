#!/usr/bin/env python3
"""Validate data/merchant-ai.json and data/changelog.json (no dependencies).
Usage:
  python3 tools/validate.py            # schema + evidence rules
  python3 tools/validate.py --links    # also GET every source URL (403/429 usually = bot protection, reported as warnings)
  python3 tools/validate.py --summary  # print headline stats and scores (same rubric as the site)
"""
import json, re, sys, datetime, urllib.request, concurrent.futures as cf
ROOT = __file__.rsplit("/tools/", 1)[0]
errors, warns = [], []
err = errors.append
warn = warns.append
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
def is_date(s):
    if not isinstance(s, str) or not DATE.match(s): return False
    try: datetime.date.fromisoformat(s); return True
    except ValueError: return False
def is_url(u): return isinstance(u, str) and re.match(r"^https?://", u) is not None

d = json.load(open(f"{ROOT}/data/merchant-ai.json"))
cl = json.load(open(f"{ROOT}/data/changelog.json"))
for k in ["meta", "segments", "mcp_states", "mcp_dims", "feature_values", "features", "levels", "tiers", "platforms"]:
    if k not in d: err(f"missing top-level key: {k}")
if not is_date(d["meta"].get("last_updated")): err("meta.last_updated must be YYYY-MM-DD")
segs = {s["id"] for s in d["segments"]}
states = {s["id"]: s for s in d["mcp_states"]}
dims = d["mcp_dims"]; feats = d["features"]
fvals = {v["id"]: v for v in d["feature_values"]}
tiers = {t["id"]: t for t in d["tiers"]}
if sum(x["weight"] for x in dims) + sum(x["weight"] for x in feats) != 100: err("rubric weights must sum to 100")
NEEDS_SRC_STATE = {"live", "beta", "partner", "announced", "community"}
NEEDS_SRC_FEAT = {"yes", "beta", "partner", "announced"}
ids = set(); urls = set()
def chk_sources(tag, srcs):
    if not isinstance(srcs, list): err(f"{tag}: sources must be a list"); return
    for u in srcs:
        if not is_url(u): err(f"{tag}: bad url {u!r}")
        else: urls.add(u)

def tier_of(p):
    s = p["scale"]
    if s.get("tier_override"): return s["tier_override"]
    f = s.get("figure")
    if f is None: return "tu"
    for t in d["tiers"]:
        if t["min"] is None: continue
        if f >= t["min"] and (t["max"] is None or f <= t["max"]): return t["id"]
    return "tu"
def score(p):
    tot = 0.0
    for dim in dims: tot += dim["weight"] * states[p["mcp"][dim["id"]]["status"]]["points"]
    for f in feats: tot += f["weight"] * fvals[p["ai"][f["id"]]["value"]]["points"]
    return round(tot)
def level(sc):
    for l in sorted(d["levels"], key=lambda x: -x["min"]):
        if sc >= l["min"]: return l["id"]
    return "none"

for p in d["platforms"]:
    tag = p.get("id", "?")
    if tag in ids: err(f"{tag}: duplicate id")
    ids.add(tag)
    for f in ["id", "name", "segment", "owner", "url", "clients", "regions", "size_focus", "scale", "mcp", "ai", "summary", "last_checked"]:
        if not p.get(f): err(f"{tag}: missing {f}")
    if p.get("segment") not in segs: err(f"{tag}: unknown segment {p.get('segment')}")
    for s in p.get("also_in", []):
        if s not in segs: err(f"{tag}: unknown also_in segment {s}")
    if not is_date(p.get("last_checked")): err(f"{tag}: bad last_checked")
    if not is_url(p.get("url")): err(f"{tag}: bad url")
    sc = p.get("scale", {})
    if sc.get("figure") is not None and (not isinstance(sc["figure"], int) or sc["figure"] <= 0): err(f"{tag}: scale.figure must be a positive int or null")
    if not sc.get("unit"): err(f"{tag}: scale.unit missing")
    if not isinstance(sc.get("estimate"), bool): err(f"{tag}: scale.estimate must be true/false")
    if not re.match(r"^\d{4}(-(\d{2}|Q[1-4]))?(-\d{2})?$", str(sc.get("as_of", ""))): err(f"{tag}: scale.as_of should be YYYY, YYYY-MM, YYYY-Qn or YYYY-MM-DD")
    if sc.get("figure") is not None and not sc.get("sources"): err(f"{tag}: scale figure without source")
    if sc.get("tier_override") and sc["tier_override"] not in tiers: err(f"{tag}: bad tier_override")
    chk_sources(f"{tag}.scale", sc.get("sources", []))
    for dim in dims:
        st = p.get("mcp", {}).get(dim["id"])
        if not st: err(f"{tag}: missing mcp.{dim['id']}"); continue
        if st.get("status") not in states: err(f"{tag}: mcp.{dim['id']} bad status {st.get('status')}"); continue
        chk_sources(f"{tag}.mcp.{dim['id']}", st.get("sources", []))
        if st["status"] in NEEDS_SRC_STATE and not st.get("sources"): err(f"{tag}: mcp.{dim['id']}={st['status']} needs a source")
        if st["status"] == "unknown" and not st.get("note"): warn(f"{tag}: mcp.{dim['id']} unknown without a note")
    for f in feats:
        fv = p.get("ai", {}).get(f["id"])
        if not fv: err(f"{tag}: missing ai.{f['id']}"); continue
        if fv.get("value") not in fvals: err(f"{tag}: ai.{f['id']} bad value {fv.get('value')}"); continue
        chk_sources(f"{tag}.ai.{f['id']}", fv.get("sources", []))
        if fv["value"] in NEEDS_SRC_FEAT and not fv.get("sources"): err(f"{tag}: ai.{f['id']}={fv['value']} needs a source")
        if fv["value"] in NEEDS_SRC_FEAT and not fv.get("name"): warn(f"{tag}: ai.{f['id']} has no name")
for i, e in enumerate(cl.get("entries", [])):
    if not is_date(e.get("date")): err(f"changelog[{i}]: bad date")
    if e.get("platform") not in ids and e.get("platform") != "all": err(f"changelog[{i}]: unknown platform {e.get('platform')}")
    if not e.get("summary"): err(f"changelog[{i}]: missing summary")
    if e.get("url") and not is_url(e["url"]): err(f"changelog[{i}]: bad url")
    if e.get("url"): urls.add(e["url"])

if "--links" in sys.argv:
    def get(u):
        try:
            req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36", "Accept": "text/html,application/xhtml+xml,*/*"})
            with urllib.request.urlopen(req, timeout=25) as r: return u, r.status
        except urllib.error.HTTPError as e: return u, e.code
        except Exception as e: return u, str(e)[:80]
    with cf.ThreadPoolExecutor(16) as ex:
        for u, st in ex.map(get, sorted(urls)):
            if st == 200 or (isinstance(st, int) and 200 <= st < 400): continue
            if st in (401, 403, 405, 429, 999) or (isinstance(st, int) and st >= 500): warn(f"link {st} (likely bot protection/transient): {u}")
            elif isinstance(st, str) and any(k in st for k in ("timed out", "SSL", "reset", "EOF")): warn(f"link unreachable from this network ({st}); verify in a browser: {u}")
            else: err(f"dead link {st}: {u}")

if "--summary" in sys.argv:
    P = d["platforms"]; N = len(P)
    def cnt(fn): return sum(1 for p in P if fn(p))
    print(f"N={N}")
    for dim in dims:
        c = cnt(lambda p: p["mcp"][dim["id"]]["status"] in ("live", "beta", "partner"))
        cl_ = cnt(lambda p: p["mcp"][dim["id"]]["status"] == "live")
        print(f"{dim['label']}: {c}/{N} live+beta+partner ({round(100*c/N)}%), live only {cl_}")
    for f in feats:
        c = cnt(lambda p: p["ai"][f["id"]]["value"] in ("yes", "beta"))
        print(f"{f['label']}: {c}/{N} yes/beta ({round(100*c/N)}%)")
    lv = {}
    for p in P: lv.setdefault(level(score(p)), []).append(p["name"])
    for k, v in lv.items(): print(k, len(v), ", ".join(v))
    for s in d["segments"]:
        ps = [p for p in P if p["segment"] == s["id"]]
        print(f"{s['label']}: n={len(ps)} avg={round(sum(score(p) for p in ps)/len(ps))}")
    for p in sorted(P, key=lambda p: -score(p)): print(f"  {score(p):3d} {level(score(p)):8s} {tier_of(p)} {p['name']}")

for w in warns: print("WARN ", w)
for e in errors: print("ERROR", e)
print(f"{len(d['platforms'])} platforms, {len(urls)} unique URLs, {len(errors)} errors, {len(warns)} warnings")
sys.exit(1 if errors else 0)

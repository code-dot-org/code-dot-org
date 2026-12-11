"""Checks a finished playground run and summarizes it.

Run after pressing Run in the playground. Exits non-zero if a check fails.

usage: verify.py [phoenix url, default http://127.0.0.1:6006]
"""
import collections
import importlib.util
import json
import sys
import urllib.request
from pathlib import Path

HERE = Path(__file__).parent
PHOENIX = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:6006"

opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
failures = []


def check(name, passed, detail=""):
    print(f"{'ok  ' if passed else 'FAIL'}  {name}{'  (' + str(detail) + ')' if detail != '' else ''}")
    if not passed:
        failures.append(name)


def get(path):
    return json.loads(opener.open(PHOENIX + path).read())


spec = importlib.util.spec_from_file_location("scorer", HERE / "scorer.py")
scorer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(scorer)

dataset = next(d for d in get("/v1/datasets")["data"] if d["name"] == "ai-tutor-video-cases")
examples = {e["id"]: e for e in get(f"/v1/datasets/{dataset['id']}/examples")["data"]["examples"]}
experiments = get(f"/v1/datasets/{dataset['id']}/experiments")["data"]
if not experiments:
    sys.exit("No run found. Open the playground URL and press Run first.")
runs = json.loads(opener.open(f"{PHOENIX}/v1/experiments/{experiments[-1]['id']}/json").read())

errors = collections.Counter(str(run["error"])[:120] for run in runs if run["error"])
check("every case ran", len(runs) == len(examples), f"{len(runs)} of {len(examples)}")
check("no case failed", not errors, dict(errors.most_common(3)) if errors else "")

agree = scored = 0
labels = collections.Counter()
problems = []
for run in runs:
    stored = next((a for a in run["annotations"] if a["name"] == "video_check"), None)
    if run["error"] or stored is None:
        continue
    scored += 1
    mine = scorer.evaluate(run["output"], reference=examples[run["example_id"]]["output"])
    labels[stored["label"]] += 1
    agree += stored["label"] == mine["label"] and stored["score"] == mine["score"]
    if stored["label"] == "fail":
        problems.append(stored["explanation"])
check("every completed case was scored", scored == len(runs) - sum(errors.values()), f"{scored}")
check("on-platform scores equal the scorer run here", agree == scored, f"{agree} of {scored}")

print(f"\nvideo_check: {labels['pass']} pass, {labels['fail']} fail")
for kind in ("hallucinated", "missing expected", "unexpected"):
    print(f"  {kind}: {sum(kind in problem for problem in problems)}")
for problem in problems[:3]:
    print(f"  e.g. {problem[:160]}")

sys.exit(1 if failures else 0)

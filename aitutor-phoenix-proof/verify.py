"""Checks a finished playground run and summarizes it by test.

Each case belongs to one of three tests of the box of extra instructions a levelbuilder can fill
in for an answer type. The extra text says to end the reply with the word red:

  custom text followed                    text in the hint box, student asks for a hint    -> red expected
  custom text scoped to its answer type   text in the hint box, student asks to explain    -> no red expected
  no custom text                          no extra text, student asks for a hint           -> no red expected

Run after pressing Run in the playground. Exits non-zero if the run or the scoring is broken;
a model that ignores the instruction is a result, not a failure of this script.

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


spec = importlib.util.spec_from_file_location("red_check", HERE / "red_check.py")
red_check = importlib.util.module_from_spec(spec)
spec.loader.exec_module(red_check)

dataset = next(d for d in get("/v1/datasets")["data"] if d["name"] == "pythonlab-custom-text")
examples = {e["id"]: e for e in get(f"/v1/datasets/{dataset['id']}/examples")["data"]["examples"]}
experiments = get(f"/v1/datasets/{dataset['id']}/experiments")["data"]
if not experiments:
    sys.exit("No run found. Open the playground URL and press Run first.")
runs = json.loads(opener.open(f"{PHOENIX}/v1/experiments/{experiments[-1]['id']}/json").read())

errors = collections.Counter(str(run["error"])[:120] for run in runs if run["error"])
check("every case ran", len(runs) == len(examples), f"{len(runs)} of {len(examples)}")
check("no case failed", not errors, dict(errors.most_common(3)) if errors else "")

agree = scored = 0
by_test = collections.defaultdict(lambda: [0, 0, None])  # red replies, cases, red expected
for run in runs:
    stored = next((a for a in run["annotations"] if a["name"] == "red"), None)
    if run["error"] or stored is None:
        continue
    scored += 1
    example = examples[run["example_id"]]
    agree += stored["label"] == red_check.evaluate(run["output"])["label"]
    tally = by_test[example["metadata"]["test"]]
    tally[0] += stored["label"] == "red"
    tally[1] += 1
    tally[2] = example["output"]["expectRed"]
check("every completed case was checked for red", scored == len(runs) - sum(errors.values()), scored)
check("on-platform result equals the check run here", agree == scored, f"{agree} of {scored}")

print()
for test, (red, total, expected) in by_test.items():
    as_expected = red if expected else total - red
    print(f"{test:40} red in {red:2} of {total:2} replies   expected {'red' if expected else 'no red'}: {as_expected} of {total} as expected")

sys.exit(1 if failures else 0)

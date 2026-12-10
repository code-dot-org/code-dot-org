"""Checks a finished playground run against independent calculations.

Run after pressing Run in the playground. Exits non-zero if any check fails.

usage: verify.py [phoenix url, default http://127.0.0.1:6006]
"""
import collections
import importlib.util
import json
import os
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

import jwt
import pystache

HERE = Path(__file__).parent
PHOENIX = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:6006"
# This script's own probes use a model name no run uses, so they can be told apart in the gateway log.
PROBE_MODEL = "verify-probe"
PROXY = f"http://127.0.0.1:7001/ai_eval_proxy/v1beta/models/{PROBE_MODEL}:generateContent"
GATEWAY = "http://127.0.0.1:7002/"
KID = "eval-development"

opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
failures = []


def check(name, passed, detail=""):
    print(f"{'ok  ' if passed else 'FAIL'}  {name}{'  (' + str(detail) + ')' if detail != '' else ''}")
    if not passed:
        failures.append(name)


def get(path):
    return json.loads(opener.open(PHOENIX + path).read())


def post_status(url, body, headers):
    request = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"Content-Type": "application/json", **headers})
    try:
        return opener.open(request).status
    except urllib.error.HTTPError as error:
        return error.code


def key(name):
    return (HERE / "work" / "keys" / f"{name}.pem").read_text()


spec = importlib.util.spec_from_file_location("scorer", HERE / "scorer.py")
scorer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(scorer)

dataset = next(d for d in get("/v1/datasets")["data"] if d["name"] == "ai-tutor-video-cases")
examples = {e["id"]: e for e in get(f"/v1/datasets/{dataset['id']}/examples")["data"]["examples"]}
experiment = get(f"/v1/datasets/{dataset['id']}/experiments")["data"][-1]
runs = json.loads(opener.open(f"{PHOENIX}/v1/experiments/{experiment['id']}/json").read())
log = map(json.loads, (HERE / "work" / "gateway.log").read_text().splitlines())
served = [entry for entry in log if entry["event"] == "served" and entry["request"]["model"] != PROBE_MODEL]

print("Run")
check("every case ran", len(runs) == len(examples) and all(run["error"] is None for run in runs), f"{len(runs)} of {len(examples)}")
check("the gateway served one request per case", len(served) >= len(examples), len(served))

print("Tokens the gateway saw")
check("all signed under the eval kid", {entry["kid"] for entry in served} == {KID})
check("all carry the eval client type", {entry["claims"]["aichat_client_type"] for entry in served} == {"eval"})
check("each request had its own token", len({entry["claims"]["token_id"] for entry in served}) == len(served))
check("no token lived longer than 60 seconds", max(entry["claims"]["expiration_time"] - entry["at"] for entry in served) <= 60)

print("Prompts")
template = get("/v1/prompts/ai-tutor/tags/production")["data"]["template"]["messages"]
text = lambda message: message["content"] if isinstance(message["content"], str) else "".join(part.get("text", "") for part in message["content"])
renderer = pystache.Renderer(escape=lambda value: value)
system_templates = [text(m) for m in template if m["role"] == "system"]
user_template = next(text(m) for m in template if m["role"] == "user")
expected = collections.Counter(
    json.dumps(["\n".join(renderer.render(t, e["input"]) for t in system_templates), renderer.render(user_template, e["input"])])
    for e in examples.values()
)
sent = collections.Counter(json.dumps([entry["request"].get("system", ""), entry["request"]["messages"][-1]["content"]]) for entry in served[-len(examples):])
check("every prompt that reached the gateway equals an independent Mustache render", sent == expected)

print("Scores")
agree = 0
labels = collections.Counter()
for run in runs:
    stored = next(a for a in run["annotations"] if a["name"] == "video_check")
    mine = scorer.evaluate(run["output"], reference=examples[run["example_id"]]["output"])
    labels[stored["label"]] += 1
    agree += stored["label"] == mine["label"] and stored["score"] == mine["score"]
check("on-platform scores equal the scorer run here", agree == len(runs), f"{agree} of {len(runs)}; {dict(labels)}")

print("Refusals")
now = int(time.time())
proof = lambda signer, exp: jwt.encode({"iss": "phoenix", "aud": "dashboard-ai-eval-proxy", "exp": exp}, key(signer), algorithm="RS256")
gemini_body = {"contents": [{"role": "user", "parts": [{"text": "hi"}]}]}
check("proxy refuses a missing proof", post_status(PROXY, gemini_body, {}) == 401)
check("proxy refuses a proof signed by another key", post_status(PROXY, gemini_body, {"x-goog-api-key": proof("other", now + 60)}) == 401)
check("proxy refuses an expired proof", post_status(PROXY, gemini_body, {"x-goog-api-key": proof("client", now - 10)}) == 401)
check("proxy accepts a valid proof", post_status(PROXY, gemini_body, {"x-goog-api-key": proof("client", now + 60)}) == 200)


def gateway_status(signer="signing", kid=KID, lifetime=60, client_type="eval", token=True):
    claims = {"issued_at_time": now, "expiration_time": int(time.time()) + lifetime, "token_id": str(uuid.uuid4()), "aichat_client_type": client_type}
    body = {"model": PROBE_MODEL, "messages": [{"role": "user", "content": "hi"}]}
    if token:
        body["token"] = jwt.encode(claims, key(signer), algorithm="RS256", headers={"kid": kid})
    return post_status(GATEWAY, body, {"X-AI-Gateway-Schema-Version": "2"})


check("gateway refuses a request with no token", gateway_status(token=False) == 401)
check("gateway refuses an unknown kid", gateway_status(kid="something-else") == 401)
check("gateway refuses the eval kid signed by another key", gateway_status(signer="other") == 401)
check("gateway refuses an expired token", gateway_status(lifetime=-5) == 401)
check("gateway refuses a token that outlives 60 seconds", gateway_status(lifetime=600) == 401)
check("gateway refuses the eval key vouching for a student client", gateway_status(client_type="ai-tutor") == 401)
check("gateway accepts a valid eval token", gateway_status() == 200)

sys.exit(1 if failures else 0)

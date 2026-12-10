"""Stand-in for the AI gateway, following the request and response shapes in
apps/src/aiGateway/contract/gatewaySchemas.ts: one POST, the access token in the
body, one JSON reply. It verifies the token against the public key its `kid`
names, records the request, and returns a canned reply.

Replies vary by a hash of the student message so a scorer sees passes and failures.

usage: gateway_standin.py <log file> <kid>=<public key pem> ...
"""
import datetime, hashlib, json, re, sys, time, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import jwt

LOG = sys.argv[1]
PUBLIC_KEYS = {kid: open(path).read() for kid, path in (arg.split("=", 1) for arg in sys.argv[2:])}
MAX_LIFETIME_SECONDS = 60


def check_token(token):
    kid = jwt.get_unverified_header(token).get("kid")
    if kid not in PUBLIC_KEYS:
        raise ValueError(f"unknown kid {kid}")
    claims = jwt.decode(token, PUBLIC_KEYS[kid], algorithms=["RS256"])
    now = time.time()
    if claims["expiration_time"] < now:
        raise ValueError("expired")
    if claims["expiration_time"] - now > MAX_LIFETIME_SECONDS:
        raise ValueError("lifetime over 60s")
    # Proposed rule, not known to exist in the real gateway: an eval key may only vouch for the eval client.
    if kid.startswith("eval") and claims.get("aichat_client_type") != "eval":
        raise ValueError("eval key used for a non-eval client")
    return kid, claims


def text_of(content):
    if isinstance(content, str):
        return content
    return "".join(part.get("text", "") for part in content or [])


def reply_for(request):
    messages = request.get("messages", [])
    system = (request.get("system") or "") + "".join(text_of(m["content"]) for m in messages if m["role"] == "system")
    user = "\n".join(text_of(m["content"]) for m in messages if m["role"] == "user")
    urls = re.findall(r'\{"url": "([^"]+)"', system)
    choice = int(hashlib.sha256(user.encode()).hexdigest(), 16) % 4
    if not urls or choice == 0:
        return "What have you tried so far?"
    if choice == 1:
        return f"Try creating the object first.\n[Watch this video]({urls[1 % len(urls)]})"
    if choice == 2:
        return f"Here is a hint.\n[Watch this video]({urls[0].lstrip('/')})"
    return f"Good start.\n[Watch this video]({urls[-1]})"


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def respond(self, status, body):
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(body).encode())

    def record(self, entry):
        with open(LOG, "a") as log:
            log.write(json.dumps(entry) + "\n")

    def do_POST(self):
        request = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))).decode() or "{}")
        try:
            if self.headers.get("X-AI-Gateway-Schema-Version") != "2":
                raise ValueError("missing or unsupported schema version")
            kid, claims = check_token(request.pop("token", ""))
        except Exception as error:
            self.record({"event": "rejected", "reason": str(error)})
            return self.respond(401, {"error": str(error)})
        self.record({"event": "served", "kid": kid, "claims": claims, "request": request, "at": time.time()})
        self.respond(200, {
            "text": reply_for(request),
            "finishReason": "stop",
            "usage": {"inputTokens": 10, "outputTokens": 5, "totalTokens": 15},
            "response": {"id": str(uuid.uuid4()), "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(), "modelId": request.get("model", "")},
        })


ThreadingHTTPServer(("127.0.0.1", 7002), Handler).serve_forever()

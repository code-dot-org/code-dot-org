"""Stand-in for the AI gateway, for running the demo without Cloudflare access.

It follows the real worker (code-dot-org/ai-gateway, src/auth.ts) where that
matters to a caller: one POST with the access token in the body, the public key
chosen by the token's `kid`, the same token checks and error texts, a provider
project that must exist for "<kid>-<product>", and a per-user rate limit. The
reply is canned and varies by a hash of the student message, so a scorer sees
passes and failures.

usage: gateway_standin.py <log file> <requests per minute per user> <kid>=<public key pem> ...
"""
import datetime, hashlib, json, re, sys, threading, time, uuid
from collections import defaultdict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import jwt

LOG = sys.argv[1]
RATE_LIMIT = int(sys.argv[2])
PUBLIC_KEYS = {kid: open(path).read() for kid, path in (arg.split("=", 1) for arg in sys.argv[3:])}
# The worker reads these from VERTEX_PROJECTS in wrangler.jsonc.
PROJECTS = {f"{kid}-{product}" for kid in PUBLIC_KEYS for product in ("ai-tutor", "ai-chat")}
windows, lock = defaultdict(list), threading.Lock()


class Refused(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def check_token(token):
    if not token:
        raise Refused(401, "Unauthorized: Missing token")
    kid = jwt.get_unverified_header(token).get("kid")
    if kid not in PUBLIC_KEYS:
        raise Refused(401, "Unauthorized: Unknown signing key")
    try:
        claims = jwt.decode(token, PUBLIC_KEYS[kid], algorithms=["RS256"])
    except jwt.InvalidTokenError:
        raise Refused(401, "Unauthorized: Invalid token")
    now = time.time()
    if now < claims["issued_at_time"]:
        raise Refused(401, "Unauthorized: Token not yet valid")
    if now > claims["expiration_time"]:
        raise Refused(401, "Unauthorized: Token expired")
    with lock:
        recent = windows[claims.get("user_log_token")] = [t for t in windows[claims.get("user_log_token")] if now - t < 60]
        if len(recent) >= RATE_LIMIT:
            raise Refused(429, "Rate limit exceeded")
        recent.append(now)
    product = "ai-tutor" if claims.get("aichat_client_type") == "ai-tutor" else "ai-chat"
    if f"{kid}-{product}" not in PROJECTS:
        raise Refused(500, f"No Vertex project for stored key {kid}-{product}")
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

    def respond(self, status, body, headers=()):
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        for name, value in headers:
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(json.dumps(body).encode())

    def record(self, entry):
        with open(LOG, "a") as log:
            log.write(json.dumps(entry) + "\n")

    def do_POST(self):
        request = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))).decode() or "{}")
        try:
            kid, claims = check_token(request.pop("token", None))
            if self.headers.get("X-AI-Gateway-Schema-Version") != "2":
                raise Refused(400, "Unsupported schema version")
            if "gemini" not in str(request.get("model")):
                raise Refused(400, f"Unsupported model: {request.get('model')}")
        except Refused as refusal:
            self.record({"event": "refused", "status": refusal.status, "reason": str(refusal)})
            return self.respond(refusal.status, {"error": str(refusal)}, [("Retry-After", "2")] if refusal.status == 429 else ())
        self.record({"event": "served", "kid": kid, "claims": claims, "request": request, "at": time.time()})
        self.respond(200, {
            "text": reply_for(request),
            "finishReason": "stop",
            "usage": {"inputTokens": 10, "outputTokens": 5, "totalTokens": 15},
            "response": {"id": str(uuid.uuid4()), "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(), "modelId": request["model"]},
        })


ThreadingHTTPServer(("127.0.0.1", 7002), Handler).serve_forever()

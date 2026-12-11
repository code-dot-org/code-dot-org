"""Runs Phoenix with model calls sent to the code.org AI gateway.

Phoenix's built-in clients speak each provider's own API. This adds a client
that sends the gateway's request shape (apps/src/aiGateway/contract) and signs
a fresh access token for every request, the way dashboard does for a browser.
Requests for Google and OpenAI models go to the gateway; other providers are
left alone.

usage: python codeorg_gateway.py serve     (any `phoenix` arguments)
       python codeorg_gateway.py check     (one request, to test the key and the gateway)

Environment:
  CODEORG_GATEWAY_URL            gateway address, e.g. a preview URL
  CODEORG_GATEWAY_SIGNING_KEY    path to the RSA private key that signs tokens
  CODEORG_GATEWAY_KID            key ID; the gateway verifies with
                                 AI_GATEWAY_JWT_AUTH_PUBLIC_KEY_<KID>
  CODEORG_GATEWAY_CLIENT_TYPE    aichat_client_type claim (default ai-tutor)
  CODEORG_GATEWAY_USER_LOG_TOKEN user_log_token claim; the gateway rate-limits
                                 per value (default phoenix-eval)
  CODEORG_GATEWAY_REQUESTS_PER_MINUTE
                                 pace of requests (default 25; the gateway
                                 allows 30 a minute per user_log_token)
"""
import asyncio
import json
import os
import sys
import time
import uuid
from collections.abc import AsyncIterator
from typing import Any

import httpx
import jwt
from phoenix.server.api.helpers import playground_clients as pc
from phoenix.server.api.types.ChatCompletionMessageRole import ChatCompletionMessageRole
from phoenix.server.api.types.ChatCompletionSubscriptionPayload import TextChunk
from phoenix.server.api.types.GenerativeProvider import GenerativeProviderKey

SCHEMA_VERSION = "2"
TOKEN_LIFETIME_SECONDS = 60
REQUEST_TIMEOUT_SECONDS = 120
GATEWAY_PROVIDERS = {GenerativeProviderKey.GOOGLE, GenerativeProviderKey.OPENAI}
ROLES = {
    ChatCompletionMessageRole.SYSTEM: "system",
    ChatCompletionMessageRole.USER: "user",
    ChatCompletionMessageRole.AI: "assistant",
}


class GatewayError(Exception):
    def __init__(self, status: int, body: str, retry_after: str | None) -> None:
        super().__init__(f"AI gateway returned {status}: {body[:500]}")
        self.status = status
        self.retry_after = retry_after


def mint_token() -> str:
    """Claim names match AiGatewayAuthController in dashboard."""
    now = int(time.time())
    claims = {
        "issued_at_time": now - 5,
        "expiration_time": now + TOKEN_LIFETIME_SECONDS,
        "token_id": str(uuid.uuid4()),
        "hostname": "phoenix",
        "user_log_token": os.environ.get("CODEORG_GATEWAY_USER_LOG_TOKEN", "phoenix-eval"),
        "aichat_client_type": os.environ.get("CODEORG_GATEWAY_CLIENT_TYPE", "ai-tutor"),
        "turnstile_enforcement_mode": "disabled",
    }
    with open(os.environ["CODEORG_GATEWAY_SIGNING_KEY"]) as key:
        return jwt.encode(claims, key.read(), algorithm="RS256", headers={"kid": os.environ["CODEORG_GATEWAY_KID"]})


def gateway_payload(model: str, messages: Any, invocation_parameters: Any) -> dict[str, Any]:
    """The same fields the browser sends: model, messages with their roles kept, and sampling settings."""
    payload: dict[str, Any] = {
        "model": model,
        "messages": [{"role": ROLES[message["role"]], "content": message["content"]} for message in messages],
    }
    # Each provider nests its settings under its own name, e.g. invocation_parameters.google.temperature.
    settings = next((getattr(invocation_parameters, name) for name in ("google", "openai") if hasattr(invocation_parameters, name)), None)
    if isinstance(getattr(settings, "temperature", None), float):
        payload["temperature"] = settings.temperature
    for name in ("max_output_tokens", "max_completion_tokens", "max_tokens"):
        if isinstance(getattr(settings, name, None), int):
            payload["maxTokens"] = getattr(settings, name)
            break
    return payload


_pace_lock = asyncio.Lock()
_next_slot = 0.0


async def wait_for_slot() -> None:
    """Spaces requests evenly so a dataset run stays under the gateway's per-user rate limit."""
    global _next_slot
    interval = 60 / float(os.environ.get("CODEORG_GATEWAY_REQUESTS_PER_MINUTE", "25"))
    async with _pace_lock:
        now = time.monotonic()
        wait = max(0.0, _next_slot - now)
        _next_slot = max(now, _next_slot) + interval
    await asyncio.sleep(wait)


async def post_to_gateway(payload: dict[str, Any]) -> dict[str, Any]:
    await wait_for_slot()
    async with httpx.AsyncClient(timeout=REQUEST_TIMEOUT_SECONDS) as http:
        response = await http.post(
            os.environ["CODEORG_GATEWAY_URL"],
            json={**payload, "token": mint_token()},
            headers={"X-AI-Gateway-Schema-Version": SCHEMA_VERSION},
        )
    if response.status_code != 200:
        raise GatewayError(response.status_code, response.text, response.headers.get("retry-after"))
    return response.json()  # type: ignore[no-any-return]


class _NoSdkClient:
    rate_limit_key = ("codeorg-gateway",)


class CodeOrgGatewayClient(pc.PlaygroundClient[Any]):
    @property
    def llm_system(self) -> str:
        return "codeorg-ai-gateway"

    @classmethod
    def dependencies(cls) -> list[pc.Dependency]:
        return []

    def is_rate_limit_error(self, e: Exception) -> bool:
        return isinstance(e, GatewayError) and e.status == 429

    def is_transient_error(self, e: Exception) -> bool:
        return isinstance(e, (httpx.TransportError, GatewayError)) and getattr(e, "status", 503) >= 500

    def get_retry_after_seconds(self, e: Exception) -> float | None:
        retry_after = getattr(e, "retry_after", None)
        return float(retry_after) if retry_after and retry_after.isdigit() else None

    async def _chat_completion_create(
        self,
        *,
        messages: Any,
        tools: Any,
        response_format: Any,
        invocation_parameters: Any = None,
        span: Any,
        stream_model_output: bool = True,
    ) -> AsyncIterator[TextChunk]:
        if tools:
            raise ValueError("The code.org gateway client does not support tools yet")
        if response_format:
            raise ValueError("The code.org gateway client does not support a response format yet")

        payload = gateway_payload(self.model_name, messages, invocation_parameters)
        span.set_attribute(pc.SpanAttributes.INPUT_VALUE, json.dumps(payload))
        span.set_attribute(pc.SpanAttributes.INPUT_MIME_TYPE, "application/json")

        # The gateway replies in one piece, so the whole reply is one chunk.
        result = await post_to_gateway(payload)
        chunk = TextChunk(content=result.get("text") or "")
        usage = result.get("usage") or {}
        counts = {
            pc.LLM_TOKEN_COUNT_PROMPT: usage.get("inputTokens"),
            pc.LLM_TOKEN_COUNT_COMPLETION: usage.get("outputTokens"),
            pc.LLM_TOKEN_COUNT_TOTAL: usage.get("totalTokens"),
        }
        span.set_attributes({name: count for name, count in counts.items() if count is not None})
        span.set_attributes(dict(pc._llm_output_messages([chunk], {})))
        yield chunk


def install() -> None:
    """Routes Google and OpenAI model requests to the gateway client."""
    builtin = pc._get_builtin_provider_client

    async def route(*, model_provider: Any, model_name: str, **kwargs: Any) -> Any:
        provider_key = GenerativeProviderKey.from_model_provider(model_provider)
        if provider_key not in GATEWAY_PROVIDERS:
            return await builtin(model_provider=model_provider, model_name=model_name, **kwargs)
        return CodeOrgGatewayClient(
            client_factory=_NoSdkClient(),  # type: ignore[arg-type]
            model_name=model_name,
            provider=pc.GENERATIVE_PROVIDER_KEY_TO_PROVIDER_STRING[provider_key],
        )

    pc._get_builtin_provider_client = route  # type: ignore[assignment]


CHECK_HINTS = {
    401: "The gateway does not accept this key. Is SIGNING_KEY the private half of the public key in the gateway's config?",
    429: "The gateway's rate limit was hit. Wait a minute and try again.",
    500: "The gateway accepted the token but its call to the model provider failed. The gateway's Sentry project (ai-gateway) has the provider's error.",
}


def check() -> int:
    payload = {"model": "gemini-2.5-flash", "messages": [{"role": "user", "content": "Reply with the single word: ready"}]}
    try:
        result = asyncio.run(post_to_gateway(payload))
    except GatewayError as error:
        print(f"Gateway check failed: {error}\n{CHECK_HINTS.get(error.status, '')}", file=sys.stderr)
        return 1
    except httpx.HTTPError as error:
        print(f"Gateway check failed: could not reach {os.environ['CODEORG_GATEWAY_URL']}: {error}", file=sys.stderr)
        return 1
    print(f"Gateway check passed. The model replied: {(result.get('text') or '').strip()!r}")
    return 0


if __name__ == "__main__":
    for name in ("CODEORG_GATEWAY_URL", "CODEORG_GATEWAY_SIGNING_KEY", "CODEORG_GATEWAY_KID"):
        if not os.environ.get(name):
            sys.exit(f"{name} is not set")
    if sys.argv[1:] == ["check"]:
        sys.exit(check())
    install()
    from phoenix.server.main import main

    sys.exit(main())

# AI Tutor prompt evaluation on Phoenix: proof of concept

Shows that AI Tutor prompts can be stored, run over a dataset and scored in
[Phoenix](https://github.com/Arize-ai/phoenix), with Phoenix calling the AI
gateway the way a browser does: the gateway's own request shape, and a fresh
60-second access token on every request.

Nothing here is used by dashboard. Unless `GATEWAY_URL` is set the gateway is a
local stand-in with canned replies, so the replies and the pass rate mean
nothing; the demo checks everything around them.

## What runs

```
Phoenix playground ──gateway request, token signed with the Arize key──▶ AI gateway
   (port 6006)                                                    (stand-in on port 7002, or GATEWAY_URL)
```

- **Phoenix** holds one prompt, `ai-tutor` (persona, video prompt and editor
  context as Mustache templates, tagged `production`), a dataset of 348 student
  cases, and a Python scorer that runs on every row.
- **`codeorg_gateway.py`** starts Phoenix with one addition: a model client that
  sends what `apps/src/aiGateway` sends (model, messages with their roles,
  temperature, token in the body) instead of a provider's API. It signs each
  token with its own private key under the key ID `arize`.
- **`gateway_standin.py`** mirrors the token checks in
  `code-dot-org/ai-gateway` `src/auth.ts` and returns canned replies.

## Run it

Needs Python 3.11 or newer and OpenSSL.

```
./demo.sh start
```

The first run installs Phoenix 22.1.0 into `work/`, generates a test signing
key, starts Phoenix with a local stand-in gateway, and loads the prompt, the
dataset and the scorer. It prints a playground URL: open it and press Run. When
the 348 rows finish:

```
./demo.sh verify
./demo.sh stop
```

`verify` checks that every request reaching the gateway carries the three
system messages and the user message, each equal to an independent Mustache
render; that the on-platform scores equal the scorer run locally; that every
request carried its own short-lived token; and that bad tokens are refused.
`./demo.sh reset` discards Phoenix's data.

## Against a real gateway

```
GATEWAY_URL=https://<worker-url>/ SIGNING_KEY=/path/to/arize.pem ./demo.sh start
```

`verify` reads the stand-in's log, so it does not apply. The gateway needs, in
the vars of the environment being called in `wrangler.jsonc`:

- `AI_GATEWAY_JWT_AUTH_PUBLIC_KEY_ARIZE`: the public half of `SIGNING_KEY`. No
  code change; the worker finds the key by the token's key ID.
- `VERTEX_PROJECTS["arize-ai-tutor"]`, and a stored provider key under that
  alias in Cloudflare AI Gateway. The worker fails with "No Vertex project for
  stored key" otherwise.

code-dot-org/ai-gateway#70 adds both for the development worker. Runs are
limited to 30 requests a minute; see "For later discussion".

The worker's own code was run locally (`wrangler dev`) with those two config
entries. A token from this client passed its checks and reached the outbound
provider call; a missing token, an unknown key ID, a wrong signature and an
expired token were each refused with 401.

## For later discussion

Rate limits for eval traffic. The gateway knows which key signed a token, so it
could apply a separate limit to the `arize` key ID, vary it by time of day, or
give evals their own provider project and quota. None of this is built. Until
it is, a full run against a real gateway will be throttled at 30 requests a
minute.

## What is not real

- The model. Stand-in replies are canned and chosen by a hash of the student
  message. No request has reached a provider.
- Hosting. Phoenix runs as one local process with no login and a file database.

## Findings

- Phoenix renders Mustache sections from dataset columns. A list typed into the
  playground's input box is treated as text, so loops only fill from a dataset.
- Phoenix's model clients are replaceable. `codeorg_gateway.py` swaps the one
  that serves Google and OpenAI models; it depends on Phoenix internals, so the
  version is pinned.
- The gateway allows 30 requests a minute per `user_log_token`, and this client
  sends one fixed value. With the stand-in limited to 120 a minute, Phoenix
  slowed itself to about 24 a minute after the first refusals, had finished 152
  of 348 rows after six minutes, and failed 2 rows with "rate limit after 3
  retries".
- Phoenix stops an experiment after 5 consecutive failed rows.
- The client refuses tools and response formats, so levels that use a JSON
  response schema are not covered.
- Phoenix contacts `static.scarf.sh` while running.

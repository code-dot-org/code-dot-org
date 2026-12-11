# AI Tutor prompt evaluation on Phoenix: proof of concept

Runs AI Tutor prompts over a dataset and scores them in
[Phoenix](https://github.com/Arize-ai/phoenix), with Phoenix calling the AI
gateway the way a browser does: the gateway's own request shape, and a fresh
60-second access token on every request.

Nothing here is used by dashboard.

## What runs

```
Phoenix playground ──gateway request, token signed with the Arize key──▶ AI gateway ──▶ model
   (port 6006)
```

- **Phoenix** holds one prompt, `ai-tutor` (persona, video prompt and editor
  context as Mustache templates, tagged `production`), a dataset of 348 student
  cases, and a Python scorer that runs on every row.
- **`codeorg_gateway.py`** starts Phoenix with one addition: a model client that
  sends what `apps/src/aiGateway` sends (model, messages with their roles,
  temperature, token in the body) instead of a provider's API. It signs each
  token with a private key under the key ID `arize`, and spaces requests to 25
  a minute because the gateway allows 30 a minute per user.

## Run it

Needs Python 3.11 or newer, and the private key whose public half the gateway
holds as `AI_GATEWAY_JWT_AUTH_PUBLIC_KEY_ARIZE`.

```
SIGNING_KEY=/path/to/arize.pem ./demo.sh start
```

The first run installs Phoenix 22.1.0 into `work/`. Every run sends the gateway
one test request and stops with the reason if it fails, then starts Phoenix and,
the first time, loads the prompt, the dataset and the scorer. It prints a
playground URL: open it and press Run. The 348 rows take about 14 minutes at 25
a minute. Then:

```
./demo.sh verify
./demo.sh stop
```

`verify` checks that every case ran and that the on-platform scores equal the
scorer run locally, and prints the pass rate and the kinds of failure.
`./demo.sh reset` discards Phoenix's data.

The gateway called is the preview of code-dot-org/ai-gateway#70. Set
`GATEWAY_URL` to call another one. A gateway needs, in the vars of the
environment being called in `wrangler.jsonc`:

- `AI_GATEWAY_JWT_AUTH_PUBLIC_KEY_ARIZE`. No code change; the worker finds the
  key by the token's key ID.
- `VERTEX_PROJECTS["arize-ai-tutor"]`, and a stored provider key under that
  alias in Cloudflare AI Gateway. The worker fails with "No Vertex project for
  stored key" otherwise.

## What has been run, and what has not

- With a local stand-in for the gateway that followed `src/auth.ts` and logged
  what it received: all 348 requests carried the three system messages and the
  user message, each equal to an independent Mustache render, and each carried
  its own token. The stand-in is no longer in this directory.
- The worker's own code, run locally with `wrangler dev`: a token from this
  client passed its checks and reached the outbound provider call; a missing
  token, an unknown key ID, a wrong signature and an expired token were each
  refused with 401.
- The deployed preview: it answers "Invalid token" to a wrong signature under
  the key ID `arize` and "Unknown signing key" to an unknown key ID, so it
  holds the key.
- Not run: a request signed with the real private key, and so any request that
  reached a model.
- Hosting. Phoenix runs as one local process with no login and a file database.

## For later discussion

Rate limits for eval traffic. The gateway knows which key signed a token, so it
could apply a separate limit to the `arize` key ID, vary it by time of day, or
give evals their own provider project and quota. None of this is built. Until
it is, this client paces itself under the limit, which is why a full run takes
about 14 minutes.

## Findings

- Phoenix renders Mustache sections from dataset columns. A list typed into the
  playground's input box is treated as text, so loops only fill from a dataset.
- Phoenix's model clients are replaceable. `codeorg_gateway.py` swaps the one
  that serves Google and OpenAI models; it depends on Phoenix internals, so the
  version is pinned.
- Without pacing, a rate-limited run goes badly: with a limit of 120 a minute,
  Phoenix slowed itself to about 24 a minute after the first refusals and
  failed 2 rows with "rate limit after 3 retries".
- Phoenix stops an experiment after 5 consecutive failed rows.
- The client refuses tools and response formats, so levels that use a JSON
  response schema are not covered.
- Phoenix contacts `static.scarf.sh` while running.

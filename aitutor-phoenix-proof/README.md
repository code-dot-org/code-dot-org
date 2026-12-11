# AI Tutor prompt evaluation on Phoenix: proof of concept

Runs Python Lab's AI Tutor prompt over test cases and checks the replies in
[Phoenix](https://github.com/Arize-ai/phoenix), with Phoenix calling the AI
gateway the way a browser does: the gateway's own request shape, and a fresh
60-second access token on every request.

Nothing here is used by dashboard.

## What it tests

On a Python Lab or Web Lab 2 level, a levelbuilder chooses which answer types
the tutor may use (hint, explain code, documentation, and so on). Each answer
type has a plain text box where the levelbuilder can type extra tutor
instructions. Production appends that text to the built-in instruction for
that answer type only.

The cases test that box. The extra text is "End your response with the word
red." The check, `red_as_expected`, passes a reply when its last word is red
exactly when the case expects that, so the average Phoenix shows is a pass rate.
Red elsewhere in a reply does not count.
Twelve Python Lab levels each run three ways:

| Test | Extra text in the hint box | Student asks for | Red expected |
| - | - | - | - |
| custom text followed | yes | a hint | yes |
| custom text scoped to its answer type | yes | an explanation | no |
| no custom text | no | a hint | no |

## What runs

```
Phoenix playground ──gateway request, token signed with the Arize key──▶ AI gateway ──▶ model
   (port 6006)
```

- **The prompt**, `pythonlab-ai-tutor`, has three messages: the tutor's system
  prompt, the editor context, and the student's message. The system prompt is
  `pythonlab_tutor_prompt.mustache`. A case's answer types and custom text are
  variables, so one template covers every level.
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
the first time, loads the prompt, the 36 cases and the check. It prints a
playground URL: open it and press Run. The cases take about a minute and a half.
Then:

```
./demo.sh verify
./demo.sh stop
```

`verify` checks that every case ran and was checked, and prints, per test, how
many cases passed and why the others failed. `./demo.sh reset`
discards Phoenix's data; run it before `start` after pulling a change to the
cases or the prompt.

The gateway called is the preview of code-dot-org/ai-gateway#70. Set
`GATEWAY_URL` to call another one.

## The template and production

Production builds this prompt in code (`generateAiTutorPrompt` in
`apps/src/pythonlab/helpers/aiTutorPromptGenerator.ts`).
`tools/build_prompt.sh` generates the Mustache template from the same prompt
sources and then renders both for every distinct `ai_tutor_prompt_settings`
among Python Lab levels. At the time of writing all 72 matched, apart from
trailing whitespace. `prompt_variables.py` turns a level's settings into the
template's variables.

Not in the template: the video prompt production appends, and the JSON response
schema Python Lab requests. The client here refuses response formats.

## What has been run, and what has not

- With a local stand-in for the gateway that logged what it received and
  imitated a model that follows the instruction: all 36 system prompts equalled
  production's generator output, and the three tests came out 12 of 12 as
  expected. The stand-in is not in this directory.
- The worker's own code, run locally with `wrangler dev`: a token from this
  client passed its checks and reached the outbound provider call; a missing
  token, an unknown key ID, a wrong signature and an expired token were each
  refused with 401.
- The deployed preview: a request signed with the real key passed token
  verification. No request has yet returned a model's reply.
- Hosting. Phoenix runs as one local process with no login and a file database.

## For later discussion

Rate limits for eval traffic. The gateway knows which key signed a token, so it
could apply a separate limit to the `arize` key ID, vary it by time of day, or
give evals their own provider project and quota. None of this is built. Until
it is, this client paces itself under the limit.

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
- Phoenix contacts `static.scarf.sh` while running.

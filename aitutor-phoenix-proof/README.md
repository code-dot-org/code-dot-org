# AI Tutor prompt evaluation on Phoenix: proof of concept

Shows that AI Tutor prompts can be stored, run over a dataset and scored in
[Phoenix](https://github.com/Arize-ai/phoenix), with model calls going through
the AI gateway instead of a provider key held by Phoenix.

Nothing here is used by dashboard. The model and the gateway are stand-ins, so
the replies and the pass rate mean nothing; the demo checks everything around
them.

## What runs

```
Phoenix playground ──Gemini REST──▶ eval proxy ──gateway contract──▶ gateway stand-in
   (port 6006)                      (port 7001)                        (port 7002)
```

- **Phoenix** holds one prompt, `ai-tutor` (persona, video prompt and editor
  context as Mustache templates, tagged `production`), a dataset of 348 student
  cases, and a Python scorer that runs on every row.
- **Eval proxy** is what dashboard would serve at `/ai_eval_proxy`. Phoenix can
  only send a fixed credential, so it sends a proof signed with the eval
  client's private key. The proxy checks the proof, mints a 60-second gateway
  token under the `eval-development` key ID, and translates the Gemini request
  into the gateway's request and the reply back. `eval_proxy.ru` is a
  stand-in for `AiEvalProxyController`; both call `AiGatewayEvalHelper`.
- **Gateway stand-in** follows `apps/src/aiGateway/contract/gatewaySchemas.ts`:
  one POST with the token in the body, one JSON reply. It verifies the token
  against the public key its key ID names.

## Run it

Needs Python 3.11+, Ruby and OpenSSL.

```
./demo.sh setup            # virtualenv with Phoenix 22.1.0, gems, three test key pairs; all under work/
./demo.sh start
work/venv/bin/python seed.py
```

Open the URL `seed.py` prints and press Run. When the 348 rows finish:

```
work/venv/bin/python verify.py
./demo.sh stop
```

`verify.py` checks that every prompt reaching the gateway equals an
independent Mustache render, that the on-platform scores equal the scorer run
locally, that every request carried its own short-lived eval token, and that
bad proofs and bad tokens are refused. `./demo.sh reset` discards Phoenix's
data.

To put a running dashboard in the middle instead of the stand-in, set the three
`ai_*eval*` keys from `config.yml.erb` in `locals.yml` using the keys in
`work/keys`, then start with
`EVAL_PROXY_URL=http://localhost:3000/ai_eval_proxy ./demo.sh start`.
This path has not been run.

## What is not real

- The gateway. Whether the real one accepts a token with no student in it, a
  new key ID, or the `eval` client type is unknown. The rule that the eval key
  may only vouch for the eval client is a proposal.
- The model. Replies are canned and chosen by a hash of the student message.
- Hosting. Phoenix runs as one local process with no login and a file database.

## Findings

- Phoenix renders Mustache sections from dataset columns. A list typed into the
  playground's input box is treated as text, so loops only fill from a dataset.
- Phoenix merges the three system messages into Gemini's single system
  instruction, joined by newlines.
- Phoenix's provider settings take a fixed key and address only. It cannot
  fetch or refresh a token, which is why the proxy mints one per request.
- The gateway does not speak Gemini's format and does not stream, so the proxy
  translates both ways and answers a streaming call with a single event.
- The translation covers text messages, temperature and max tokens. Structured
  output, tools and file parts are refused with a 400.
- Phoenix contacts `static.scarf.sh` while running.

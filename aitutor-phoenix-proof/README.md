# AI Tutor prompts in Phoenix: prototype

Keeps the Python Lab AI Tutor prompt in a local [Phoenix](https://github.com/Arize-ai/phoenix)
as Mustache templates, and uses that one stored prompt two ways:

- **Experiments.** Phoenix runs the prompt over a dataset of student cases and scores the replies.
- **Live tutor.** The tutor on a development machine reads the same prompt from Phoenix instead of
  building it in code.

Development only. Nothing here runs outside a developer's machine.

## Get it running

Needs Python 3.11 or newer, and the usual AWS access for development secrets.

```
./aitutor-phoenix-proof/demo.sh start
```

The first run installs Phoenix 22.1.0 into `work/`. Every run:

1. reads the gateway signing key from the secret store (`CDO.ai_gateway_arize_jwt_auth_key`);
2. sends the AI gateway one test request, and stops with the reason if it fails;
3. starts Phoenix at http://127.0.0.1:6006;
4. the first time, loads the prompt `pythonlab-ai-tutor`, the dataset and the check.

Without AWS access, pass the key as a file: `SIGNING_KEY=/path/to/arize.pem ./aitutor-phoenix-proof/demo.sh start`.

`demo.sh stop` stops Phoenix. `demo.sh reset` also discards its data, so the next `start` reloads
the prompt and dataset from this directory; edits made in the Phoenix UI are lost.

### Run an experiment

Open the playground URL that `start` prints and press Run. The 36 cases take about a minute and a
half. Then:

```
./aitutor-phoenix-proof/demo.sh verify
```

It prints how many cases passed in each test and how the failing replies ended.

![The Phoenix playground after a run](docs/eval-run.png)

The playground after a run: the stored prompt above, and below it one row per dataset case with
the reply and the `red_as_expected` result. This run used a stand-in for the gateway.

### Drive the live tutor

With Phoenix running, start dashboard and apps as usual, open a Python Lab level that has AI Tutor,
and add `?use-phoenix-prompt=1` to the URL. The browser console logs
`🤖: tutor prompt from Phoenix: pythonlab-ai-tutor <version>` when the prompt was loaded.

To see an edit take effect: in Phoenix open Prompts → `pythonlab-ai-tutor`, open it in the
playground, change the text, save it as a new version with the `production` tag, and reload the
level. If Phoenix is stopped or the prompt is missing, the tutor uses the prompt built in code.

## What is in the prompt

One Phoenix prompt with three messages. The first two start with a Mustache comment naming the
part, which is how the live tutor finds them; a comment renders to nothing.

| Message | Template | Replaces in production |
| - | - | - |
| system | `prompts/system_prompt.mustache` | `generateAiTutorPrompt` (answer types and the text a levelbuilder typed for each) followed by `getJsonVideoPrompt` |
| system | `prompts/editor_context.mustache` | the hidden context built in `AiTutorContextHelper` |
| user | `{{studentMessage}}` | the student's message |

Level settings stay in levelbuilder. They reach the templates as variables:
`pythonLabSystemPromptVariables` and `editorContextVariables` under `apps/src` turn a level's
settings and the editor's state into the flags and text the templates read.

`tools/build.sh` generates both templates and `dataset.json` from the code under `apps/src`, then
renders them for every distinct tutor setting among Python Lab levels and for 300 sampled editor
states, and compares each with what production's code builds. It does this with mustache.js, which
the live tutor uses, and with pystache, which Phoenix uses. All 516 comparisons matched when this
was written, apart from leading and trailing whitespace. Run it again after changing the prompt
sources.

## What the experiment tests

On a Python Lab level a levelbuilder chooses which answer types the tutor may use (hint, explain
code, documentation, and so on). Each answer type has a plain text box for extra tutor
instructions, which production appends to the built-in instruction for that answer type only.

The cases in `cases.json` test that box. The extra text is "End your response with the word red."
The check, `red_as_expected`, passes a reply when its last word is red exactly when the case
expects that. Twelve levels each run three ways:

| Test | Extra text in the hint box | Student asks for | Red expected |
| - | - | - | - |
| custom text followed | yes | a hint | yes |
| custom text scoped to its answer type | yes | an explanation | no |
| no custom text | no | a hint | no |

The cases have no videos, so the video section of the system prompt is not exercised by the
experiment. The live tutor does exercise it.

## How Phoenix reaches the model

```
Phoenix playground ──gateway request, token signed with the Arize key──▶ AI gateway ──▶ model
```

`codeorg_gateway.py` starts Phoenix with one addition: a model client that sends what
`apps/src/aiGateway` sends instead of a provider's API. It signs a 60-second token per request
under the key ID `arize`, and spaces requests to 25 a minute because the gateway allows 30 a minute
per user. The gateway trusts that key ID in code-dot-org/ai-gateway#70, and `demo.sh` calls that
change's preview deployment by default; set `GATEWAY_URL` to call another gateway.

The live tutor does not call models through Phoenix. Its requests go to the gateway as they do
today; only its prompt text comes from Phoenix.

## The signing key

`ai_gateway_arize_jwt_auth_key` is declared `!Secret` in `config/development.yml.erb`, so it is
stored as `development/cdo/ai_gateway_arize_jwt_auth_key`. To create or replace it, follow
`config/secrets.md`: put the private key in `config/secrets.yml` and run `bin/update_secrets`.
The matching public key goes in the gateway's `wrangler.jsonc` as
`AI_GATEWAY_JWT_AUTH_PUBLIC_KEY_ARIZE`.

Whoever holds the key can call models through the gateway without the browser bot check, limited
by the gateway's per-user rate limit.

## Phoenix behaviour worth knowing

- A row must carry every variable the template names, or Phoenix refuses to run it. A field a case
  does not use is an empty string in `dataset.json`, not absent.
- Loops fill from dataset columns only. A list typed into the playground's input box is treated as
  text.
- An experiment stops after 5 consecutive failed rows.
- The model client depends on Phoenix internals, so the Phoenix version is pinned.

## Not covered

- JSON response format in experiments. Python Lab's live tutor requests structured output;
  the Phoenix model client refuses response formats, so experiment replies are plain text.
- Web Lab 2. It has its own prompt generator and settings, including a level system prompt.
- Hosting. Phoenix runs as one local process with no login and a file database.
- Rate limits for eval traffic. A full run paces itself under the gateway's limit.
- Phoenix contacts `static.scarf.sh` while running.

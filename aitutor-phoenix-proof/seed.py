"""Loads a fresh Phoenix with the Python Lab tutor prompt, the test cases and the check.

The cases test the box of extra instructions a levelbuilder can fill in for each answer type.
The extra text says to end the reply with the word red. The check passes a reply when its last
word is red exactly when the case expects that, so the average shown in Phoenix is a pass rate.

usage: seed.py [phoenix url, default http://127.0.0.1:6006]
"""
import json
import os
import sys
import urllib.request
from pathlib import Path

os.environ.setdefault("NO_PROXY", "127.0.0.1,localhost")
from phoenix.client import Client
from phoenix.client.types import PromptVersion

from prompt_variables import prompt_variables

HERE = Path(__file__).parent
PHOENIX = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:6006"
MODEL = "gemini-2.5-flash"

# The tutor's system prompt, generated from the production prompt sources by tools/build_prompt.sh.
TUTOR_PROMPT = (HERE / "pythonlab_tutor_prompt.mustache").read_text().rstrip()

EDITOR_CONTEXT = """{{#sourceCode}}
Here is the student's current code: {{sourceCode}}

{{/sourceCode}}
{{#hasNotRun}}
The student has not run the source code.

{{/hasNotRun}}
{{#hasNotEdited}}
The student has not edited the source code.

{{/hasNotEdited}}
{{#validationResults}}
Here are the validation test names along with their results, in JSON: {{validationResults}}

{{/validationResults}}
{{#longInstructions}}
Here are the instructions: {{longInstructions}}

{{/longInstructions}}
{{#consoleOutput}}
Here is the output currently shown in the student's debug console, limited to the last 50 lines: {{consoleOutput}}
{{/consoleOutput}}"""

DATASET = "pythonlab-custom-text"
PROMPT = "pythonlab-ai-tutor"


opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def graphql(query, variables=None):
    request = urllib.request.Request(
        PHOENIX + "/graphql",
        data=json.dumps({"query": query, "variables": variables or {}}).encode(),
        headers={"Content-Type": "application/json"},
    )
    result = json.loads(opener.open(request).read())
    if result.get("errors"):
        raise RuntimeError(result["errors"])
    return result["data"]


cases = json.loads((HERE / "cases.json").read_text())["cases"]
context_keys = ["studentMessage", "sourceCode", "hasNotRun", "hasNotEdited", "longInstructions", "consoleOutput", "validationResults"]


def playground_url(dataset_id):
    prompts = json.loads(opener.open(PHOENIX + "/v1/prompts").read())["data"]
    prompt_id = next(prompt["id"] for prompt in prompts if prompt["name"] == PROMPT)
    return f"{PHOENIX}/playground?datasetId={dataset_id}&promptId={prompt_id}"


existing = [d for d in json.loads(opener.open(PHOENIX + "/v1/datasets").read())["data"] if d["name"] == DATASET]
if existing:
    print(f"Open {playground_url(existing[0]['id'])} and press Run")
    sys.exit(0)

client = Client(base_url=PHOENIX)
dataset = client.datasets.create_dataset(
    name=DATASET,
    # All answer types are enabled; customText is what the levelbuilder typed in each type's box.
    inputs=[{**prompt_variables(None, case["customText"]), **{key: case[key] for key in context_keys}} for case in cases],
    outputs=[{"expectRed": case["expectRed"]} for case in cases],
    metadata=[{key: case[key] for key in ("test", "description", "customText", "levelId", "state")} for case in cases],
)
print(f"dataset {DATASET}: {len(cases)} cases")

version = client.prompts.create(
    name=PROMPT,
    prompt_description="Python Lab AI Tutor: answer-type prompt with per-level custom text, and editor context",
    version=PromptVersion(
        [
            {"role": "system", "content": TUTOR_PROMPT},
            {"role": "system", "content": EDITOR_CONTEXT},
            {"role": "user", "content": "{{studentMessage}}"},
        ],
        model_name=MODEL,
        model_provider="GOOGLE",
        template_format="MUSTACHE",
        description="Generated from apps/src/pythonlab/prompts",
    ),
)
client.prompts.tags.create(prompt_version_id=version.id, name="production", description="Live")
print(f"prompt {PROMPT}: version {version.id} tagged production")

sandboxes = [config for provider in graphql("{ sandboxProviders { configs { id name language enabled } } }")["sandboxProviders"] for config in provider["configs"]]
sandbox = next(config for config in sandboxes if config["language"] == "PYTHON" and config["enabled"])
graphql(
    "mutation($input: CreateDatasetCodeEvaluatorInput!) { createDatasetCodeEvaluator(input: $input) { evaluator { id } } }",
    {
        "input": {
            "datasetId": dataset.id,
            "name": "red_as_expected",
            "source": {"definition": {"sourceCode": (HERE / "red_check.py").read_text(), "language": "PYTHON", "sandboxConfigId": sandbox["id"]}},
            # Empty: the scorer's arguments are named after the fields Phoenix passes by default.
            "inputMapping": {"literalMapping": {}, "pathMapping": {}},
            "outputConfigs": [
                {
                    "categorical": {
                        "name": "red_as_expected",
                        "optimizationDirection": "MAXIMIZE",
                        "values": [{"label": "pass", "score": 1}, {"label": "fail", "score": 0}],
                    }
                }
            ],
        }
    },
)
print(f"evaluator red_as_expected on sandbox {sandbox['name']}")
print(f"Open {playground_url(dataset.id)} and press Run")

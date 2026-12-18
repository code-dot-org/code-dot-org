"""Loads a fresh Phoenix with the Python Lab tutor prompt, the test cases and the check.

The prompt's two templates and the dataset are generated from production code by tools/build.sh.
The cases test the box of extra instructions a levelbuilder can fill in for each answer type: the
extra text says to end the reply with the word red, and the check passes a reply when its last
word is red exactly when the case expects that.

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

HERE = Path(__file__).parent
PHOENIX = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:6006"
MODEL = "gemini-2.5-flash"
DATASET = "pythonlab-custom-text"
# The live tutor asks for this name; see PYTHONLAB_PHOENIX_PROMPT in apps/src/pythonlab.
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


rows = json.loads((HERE / "dataset.json").read_text())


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
    inputs=[row["input"] for row in rows],
    outputs=[row["output"] for row in rows],
    metadata=[row["metadata"] for row in rows],
)
print(f"dataset {DATASET}: {len(rows)} cases")

version = client.prompts.create(
    name=PROMPT,
    prompt_description="Python Lab AI Tutor: system prompt (answer types, levelbuilder text, videos) and editor context",
    version=PromptVersion(
        [
            {"role": "system", "content": (HERE / "prompts" / "system_prompt.mustache").read_text()},
            {"role": "system", "content": (HERE / "prompts" / "editor_context.mustache").read_text()},
            {"role": "user", "content": "{{studentMessage}}"},
        ],
        model_name=MODEL,
        model_provider="GOOGLE",
        template_format="MUSTACHE",
        description="Generated from apps/src by tools/build.sh",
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

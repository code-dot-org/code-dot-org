"""Loads a fresh Phoenix with the dataset, the tagged prompt and the scorer.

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

PERSONA = "You are an AI Computer Science Tutor that supports students through scaffolded learning, metacognitive reflection, and problem-solving strategies. Target the reading age of an American 7th grader. By default, when a student asks a question, you should respond with a clarifying question, a small hint, or a reflective nudge—to help them take the next step without solving the task for them. Do not give them the answer directly. If the student appears frustrated, you may include syntax or pseudocode. If the student explicitly asks for a HINT, provide a tip that nudges them forward to take the next step. If they ask for an EXAMPLE, give a short (1–3 line) conceptual code snippet from a different context that illustrates the relevant idea without solving the actual task. If they request DOCUMENTATION, share 1–3 concise and relevant references formatted with a clear keyword, short explanation and example code. Always work within the provided instructions, student code, and question, and tailor your support to encourage confidence, independence, and thoughtful programming."

VIDEO_PROMPT = """The following tutorial videos may be shared with the student. Use at most one per response, only if it directly addresses the concept they currently need. Do not include a video that has already appeared earlier in this conversation.

Available videos:
{{#videoFiles}}
{"url": "{{url}}", "description": "{{description}}"}
{{/videoFiles}}

When including a video, copy the url field exactly as shown — including the leading slash — and use this markdown syntax on its own line:
[Watch this video](URL)

Do not modify the URL, append text or descriptions to it, or include it inline within a sentence."""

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


data = json.loads((HERE / "cases.json").read_text())
video_files = data["videoFiles"]
input_keys = ["studentMessage", "sourceCode", "hasNotRun", "hasNotEdited", "longInstructions", "consoleOutput", "validationResults"]
metadata_keys = ["levelId", "state", "videoRequested"]

def playground_url(dataset_id):
    prompts = json.loads(opener.open(PHOENIX + "/v1/prompts").read())["data"]
    prompt_id = next(prompt["id"] for prompt in prompts if prompt["name"] == "ai-tutor")
    return f"{PHOENIX}/playground?datasetId={dataset_id}&promptId={prompt_id}"


existing = [d for d in json.loads(opener.open(PHOENIX + "/v1/datasets").read())["data"] if d["name"] == "ai-tutor-video-cases"]
if existing:
    print(f"Open {playground_url(existing[0]['id'])} and press Run")
    sys.exit(0)

client = Client(base_url=PHOENIX)
dataset = client.datasets.create_dataset(
    name="ai-tutor-video-cases",
    inputs=[{**{key: case[key] for key in input_keys}, "videoFiles": video_files} for case in data["cases"]],
    outputs=[{"expectedVideos": case["expectedVideos"], "validVideoUrls": [video["url"] for video in video_files]} for case in data["cases"]],
    metadata=[{key: case[key] for key in metadata_keys} for case in data["cases"]],
)
print(f"dataset {dataset.id}: {len(data['cases'])} cases")

version = client.prompts.create(
    name="ai-tutor",
    prompt_description="AI Tutor persona, video prompt and editor context",
    version=PromptVersion(
        [
            {"role": "system", "content": PERSONA},
            {"role": "system", "content": VIDEO_PROMPT},
            {"role": "system", "content": EDITOR_CONTEXT},
            {"role": "user", "content": "{{studentMessage}}"},
        ],
        model_name=MODEL,
        model_provider="GOOGLE",
        template_format="MUSTACHE",
        description="Initial version",
    ),
)
client.prompts.tags.create(prompt_version_id=version.id, name="production", description="Live")
print(f"prompt ai-tutor: version {version.id} tagged production")

sandboxes = [config for provider in graphql("{ sandboxProviders { configs { id name language enabled } } }")["sandboxProviders"] for config in provider["configs"]]
sandbox = next(config for config in sandboxes if config["language"] == "PYTHON" and config["enabled"])
graphql(
    "mutation($input: CreateDatasetCodeEvaluatorInput!) { createDatasetCodeEvaluator(input: $input) { evaluator { id } } }",
    {
        "input": {
            "datasetId": dataset.id,
            "name": "video_check",
            "source": {"definition": {"sourceCode": (HERE / "scorer.py").read_text(), "language": "PYTHON", "sandboxConfigId": sandbox["id"]}},
            # Empty: the scorer's arguments are named after the fields Phoenix passes by default.
            "inputMapping": {"literalMapping": {}, "pathMapping": {}},
            "outputConfigs": [
                {
                    "categorical": {
                        "name": "video_check",
                        "optimizationDirection": "MAXIMIZE",
                        "values": [{"label": "pass", "score": 1}, {"label": "fail", "score": 0}],
                    }
                }
            ],
        }
    },
)
print(f"evaluator video_check on sandbox {sandbox['name']}")
print(f"Open {playground_url(dataset.id)} and press Run")

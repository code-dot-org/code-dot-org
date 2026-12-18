"""Renders the templates with pystache, the library Phoenix uses, for every case tools/build.ts
compared, and checks the result against production's output."""
import json
import sys
from pathlib import Path

import pystache

HERE = Path(__file__).parent.parent
renderer = pystache.Renderer(escape=lambda value: value)
templates = {name: (HERE / "prompts" / f"{name}.mustache").read_text() for name in ("system_prompt", "editor_context")}
cases = json.loads((HERE / "work" / "parity.json").read_text())
different = [case for case in cases if renderer.render(templates[case["template"]], case["variables"]).strip() != case["expected"].strip()]
print(f"pystache: {len(cases) - len(different)} of {len(cases)} renders equal production")
if different:
    print("first difference:", json.dumps(different[0]["variables"])[:300])
    sys.exit(1)

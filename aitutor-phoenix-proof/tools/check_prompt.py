"""Compares the Mustache template with production's prompt generator.

usage: check_prompt.py collect <repo root> <settings.json>
       check_prompt.py compare <settings.json> <expected.json>
"""
import glob
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).parent.parent
sys.path.insert(0, str(HERE))


def collect(repo, out):
    """Every distinct ai_tutor_prompt_settings among Python Lab levels, plus the cases the demo runs."""
    settings = {}
    for path in glob.glob(f"{repo}/dashboard/config/levels/custom/pythonlab/*.level"):
        config = re.search(r"<config><!\[CDATA\[(.*?)\]\]></config>", open(path, errors="ignore").read(), re.S)
        value = json.loads(config.group(1))["properties"].get("ai_tutor_prompt_settings") if config else None
        if value:
            settings[json.dumps(value, sort_keys=True)] = value
    for case in json.loads((HERE / "cases.json").read_text())["cases"]:
        value = {"answerTypeCustomizations": case["customText"]}
        settings[json.dumps(value, sort_keys=True)] = value
    settings["{}"] = {}
    Path(out).write_text(json.dumps(list(settings.values())))
    print(f"collected {len(settings)} distinct level settings")


def compare(settings_path, expected_path):
    import pystache
    from prompt_variables import prompt_variables

    renderer = pystache.Renderer(escape=lambda value: value)
    template = (HERE / "pythonlab_tutor_prompt.mustache").read_text()
    settings, expected = json.loads(Path(settings_path).read_text()), json.loads(Path(expected_path).read_text())
    different = []
    for setting, production in zip(settings, expected):
        rendered = renderer.render(template, prompt_variables(setting.get("answerTypes"), setting.get("answerTypeCustomizations")))
        # Trailing whitespace is the one allowed difference: the template ends with a newline.
        if rendered.rstrip() != production.rstrip():
            different.append(setting)
    print(f"{len(settings) - len(different)} of {len(settings)} level settings render the same prompt as production")
    if different:
        print("first difference:", json.dumps(different[0])[:400])
        sys.exit(1)


if __name__ == "__main__":
    {"collect": collect, "compare": compare}[sys.argv[1]](*sys.argv[2:])

"""Turns a level's AI Tutor prompt settings into the variables pythonlab_tutor_prompt.mustache takes.

The settings are what a levelbuilder saves: the answer types the tutor may use on the level, and
for each one an optional box of extra instructions ("answerTypeCustomizations").
"""

ALL_ANSWER_TYPES = ["buildPython", "buildCSV", "buildJSON", "ask", "hint", "debug", "example", "explainCode", "documentation", "pseudocode", "testCase"]
GROUPS = {
    "build": ["buildPython", "buildCSV", "buildJSON"],
    "tutoring": ["ask", "debug", "documentation", "example", "explainCode", "hint", "pseudocode", "testCase"],
}


def prompt_variables(answer_types=None, custom_text=None):
    custom_text = custom_text or {}
    chosen = ALL_ANSWER_TYPES if answer_types is None else [t for t in answer_types if t in ALL_ANSWER_TYPES]
    chosen = list(chosen) or list(ALL_ANSWER_TYPES)
    # Production adds the refusal modes itself; the stricter one applies when the tutor may not write Python.
    chosen += ["refusal"] if "buildPython" in chosen else ["refusal", "refusalPythonSnippets"]
    return {
        "groups": {**{key: any(t in chosen for t in members) for key, members in GROUPS.items()}, "refusal": True},
        "enabled": {t: True for t in chosen},
        "answerTypes": [
            {"is": {t: True}, "customText": (custom_text.get(t) or "").strip(), "last": index == len(chosen) - 1}
            for index, t in enumerate(chosen)
        ],
    }

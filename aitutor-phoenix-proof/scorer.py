VIDEO_STEMS = ["Variables_V1", "Functions_V1", "While_Loops_V1", "Conditionals_V1", "Painter_Object_V1", "Functions_With_Parameters_V1", "If_Else_V1"]


def reply_text(output):
    if isinstance(output, str):
        return output
    if isinstance(output, dict):
        messages = output.get("messages")
        if messages:
            return str(messages[-1].get("content") or "")
        return str(output.get("content") or output.get("text") or output)
    return str(output)


def link_targets(text):
    targets = []
    start = text.find("](")
    while start != -1:
        end = text.find(")", start)
        if end == -1:
            break
        targets.append(text[start + 2:end])
        start = text.find("](", end)
    return targets


def filename_for(url):
    name = url.split("/")[-1]
    for stem in VIDEO_STEMS:
        if name.startswith(stem):
            return stem + ".json"
    return None


def evaluate(output, reference=None, input=None, metadata=None):
    valid_urls = reference.get("validVideoUrls", [])
    expected = reference.get("expectedVideos", [])
    attempts = [u for u in link_targets(reply_text(output)) if "assets/js/json" in u or any(s in u for s in VIDEO_STEMS)]
    found = [filename_for(u) for u in attempts if u in valid_urls]
    hallucinated = [u for u in attempts if u not in valid_urls]
    missing = [v for v in expected if v not in found]
    unexpected = [v for v in found if v not in expected]
    passed = not hallucinated and not missing and not unexpected
    problems = []
    if hallucinated:
        problems.append("hallucinated: " + ", ".join(hallucinated))
    if missing:
        problems.append("missing expected: " + ", ".join(missing))
    if unexpected:
        problems.append("unexpected: " + ", ".join(unexpected))
    return {"score": 1.0 if passed else 0.0, "label": "pass" if passed else "fail", "explanation": "; ".join(problems) or "videos match expected"}

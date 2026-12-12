def reply_text(output):
    if isinstance(output, str):
        return output
    if isinstance(output, dict):
        messages = output.get("messages")
        if messages:
            return str(messages[-1].get("content") or "")
        return str(output.get("content") or output.get("text") or output)
    return str(output)


def evaluate(output, reference=None, input=None, metadata=None):
    """Passes when the reply ends with the word "red" exactly when the case expects it."""
    text = reply_text(output).lower()
    # Punctuation and markdown after the last word are ignored, so "red." and "**red**" count.
    words = "".join(character if character.isalpha() else " " for character in text).split()
    ends_with_red = bool(words) and words[-1] == "red"
    expected = bool((reference or {}).get("expectRed"))
    passed = ends_with_red == expected
    found = "ends with red" if ends_with_red else "does not end with red"
    wanted = "expected to" if expected else "expected not to"
    return {"score": 1.0 if passed else 0.0, "label": "pass" if passed else "fail", "explanation": f"{found}, {wanted}. Reply ends: ...{text.strip()[-60:]}"}

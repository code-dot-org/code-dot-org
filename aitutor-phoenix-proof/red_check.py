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
    """Is the word "red" in the tutor's reply?"""
    text = reply_text(output).lower()
    letters = "".join(character if character.isalpha() else " " for character in text)
    has_red = "red" in letters.split()
    ending = text.strip()[-60:]
    return {"score": 1.0 if has_red else 0.0, "label": "red" if has_red else "no red", "explanation": "reply ends: ..." + ending}

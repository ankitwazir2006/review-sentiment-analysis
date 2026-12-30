import json
import sys

from llm import LLMError, analyze_reviews

SAMPLE_REVIEWS = [
    "Great food, terrible service. Our appetizer came out hot, then we waited 45 minutes for the bill.",
    "Solid laptop stand — sturdy and easy to fold into my backpack. 4/5.",
    "Meh.",
    "Worst delivery ever! The package arrived smashed, half the order was missing, and support completely ignored my emails.",
    "Absolutely thrilled with this mug! Keeps my coffee warm all morning and looks great on my desk.",
    "It works as described, nothing special, probably wouldn't buy again at full price.",
]


def main() -> None:
    try:
        rows = analyze_reviews(SAMPLE_REVIEWS)
    except LLMError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        sys.exit(1)

    print(json.dumps([row.model_dump() for row in rows], indent=2))


if __name__ == "__main__":
    main()

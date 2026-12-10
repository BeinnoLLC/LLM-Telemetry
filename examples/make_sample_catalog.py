#!/usr/bin/env python3
"""Write the fixed OpenRouter catalogue the sample price sheet is built from.

CI builds costs.html with no network, and the committed sheet must not churn
every time OpenRouter changes a price. So the sample build reads a small,
committed catalogue (examples/reports/sample-catalog.json) via
LLM_TELEMETRY_CATALOG instead of fetching.

Contents: every model the sample traffic uses, every ALIASES target, a slice
of unused models (so "listed but never used" is exercised), plus the two
shapes that once broke pricing: a ":batch" SKU and a "-1" router sentinel.
Prices are public OpenRouter list prices, nothing identifying.

Usage: python3 examples/make_sample_catalog.py <real pricing-cache.json>
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "src"))

# Cloud models the sample traffic exercises (issue #118). If the real cache
# does not carry them, synthesize public list prices so the committed catalogue
# always has them — the sheet must be buildable offline forever.
SYNTHETIC = {
    "qwen/qwen3-coder":     {"prompt": "0.0000003", "completion": "0.000001", "input_cache_read": "0.0000001"},
    "moonshotai/kimi-k3":   {"prompt": "0.0000006", "completion": "0.0000025", "input_cache_read": "0.00000015"},
}

OUT = os.path.join(HERE, "reports", "sample-catalog.json")

# Ids that must never be windowed out by the deterministic slices below (they
# sit outside the "first 25 sorted" cut once newer ids alphabetize ahead of
# them). The hard requirement is the rankings token snapshot inlined into
# dashboard.html: it lists anthropic/claude-opus-4.1 (33 occurrences), and any
# usage row for a listed-but-unpriced id would resolve to a latent $0 — so
# each KEEP id must stay priced in the committed catalogue.
#  * anthropic/claude-opus-4.1 - live OpenRouter/Bedrock rates $15/$75.
#  * anthropic/claude-haiku-4.5:batch - has its own cheaper rate ($0.50/$2.50);
#    dropping it priced batch rows at the non-batch rate (2x overcharge).
KEEP = (
    "anthropic/claude-opus-4.1",
    "anthropic/claude-haiku-4.5:batch",
)


def pick(real):
    from llm_telemetry import pricing as P
    want = set(P.ALIASES.values())
    data = json.load(open(os.path.join(HERE, "reports", "analytics-data.json")))
    for prof in data["profiles"].values():
        for r in prof.get("rows", []):
            oid = P.ALIASES.get(r["model"]) or r["model"]
            want.add(oid)
    # Unused but listed: the first 25 ids in sorted order, deterministic.
    want.update(sorted(real)[:25])
    # Shapes that once broke pricing.
    want.update(k for k in real if k.endswith(":batch"))
    want.update(k for k in real if str(real[k].get("prompt")) == "-1")
    # Ollama Cloud: the sample traffic must exercise the ollama-cloud class,
    # the :cloud tag, and the base-SKU fallback for :batch (issue #118).
    want.add("qwen/qwen3-coder")
    want.add("moonshotai/kimi-k3")
    want.update(KEEP)
    out = {k: real[k] for k in sorted(want) if k in real}
    # KEEP is an assertion, not a preference: a KEEP id missing from the real
    # cache must fail the generator loudly (a silently windowed id prices its
    # rows at $0 downstream).
    missing = sorted(k for k in KEEP if k not in out)
    if missing:
        raise SystemExit(
            "KEEP id(s) missing from the real cache: " + ", ".join(missing))
    return out


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser(
        "~/.hermes/reports/pricing-cache.json")
    real = json.load(open(src))["models"]
    models = pick(real)
    # Keep the :batch slice small: three windowed entries plus the KEEP batch
    # id is enough to exercise the shape.
    batch = [k for k in models if k.endswith(":batch") and k not in KEEP]
    for k in batch[3:]:
        del models[k]
    for k, v in SYNTHETIC.items():
        models.setdefault(k, v)
    doc = {"sample": True, "fetched": 1790000000, "models": models}
    with open(OUT, "w") as f:
        json.dump(doc, f, indent=1, sort_keys=True)
        f.write("\n")
    print(f"{OUT}  ({len(models)} models)")


if __name__ == "__main__":
    main()

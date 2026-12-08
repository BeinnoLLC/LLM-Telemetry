#!/usr/bin/env python3
"""Live-catalogue-wins pricing (Option A): precedence, overrides, mappings, dead ids.

Uses a fixture catalogue, so no network and no real agent data.
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src"))
from llm_telemetry import pricing as P
from llm_telemetry import build_costs as B

p = f = 0


def chk(ok, label, extra=None):
    global p, f
    print(f"  {'OK  ' if ok else 'FAIL'} {label}{('  ' + str(extra)) if extra is not None else ''}")
    if ok:
        p += 1
    else:
        f += 1


def per_m(r):
    return None if r is None else tuple(round(x * 1e6, 6) for x in r)


def ent(i, o, c=0.0):
    return {"prompt": str(i / 1e6), "completion": str(o / 1e6), "input_cache_read": str(c / 1e6)}


CAT = {
    "minimax/minimax-m3": ent(0.30, 1.20),
    "anthropic/claude-haiku-4.5": ent(1.00, 5.00),
    "anthropic/claude-haiku-4.5:batch": ent(0.50, 2.50, 0.05),
    "deepseek/deepseek-v4-flash": ent(0.091, 0.182),
    "deepseek/deepseek-v4.1-flash": ent(0.02, 1.00),
    "deepseek/deepseek-v4-pro": ent(0.749, 1.497),
    "moonshotai/kimi-k2.6": ent(0.65, 3.41),
    "moonshotai/kimi-k2.7-code": ent(0.671, 3.35),
    "openai/gpt-oss-20b": ent(0.018, 0.09),
    "z-ai/glm-5.3": ent(0.07, 1.40),
    "moonshotai/kimi-k3": ent(0.169, 20.0),
    "qwen/qwen3.5-397b-a17b": ent(0.50, 3.60),
    "nvidia/nemotron-3-nano-30b-a3b": ent(0.06, 0.24),
    "nvidia/nemotron-3-super-120b-a12b": ent(0.30, 2.40),
    "nvidia/nemotron-3-ultra-550b-a55b": ent(0.60, 2.40),
    "openai/gpt-5.1-codex": ent(1.25, 10.0),
    "openai/gpt-5.1-codex-max": ent(9.0, 9.0),
    "qwen/qwen3.7-max": ent(1.475, 4.425),
    "qwen/qwen3.7-max-preview": ent(8.0, 8.0),
    "google/gemma-4-26b-a4b-it": ent(0.09, 0.30),
    "google/gemma-4-31b-it": ent(0.20, 0.40),
}

print("live catalogue wins over WEB_RATES")
for m, want in [("minimax-m3", (0.30, 1.20)), ("deepseek-v4-flash", (0.091, 0.182)),
                ("deepseek-v4.1-flash", (0.02, 1.00)), ("deepseek-v4-pro", (0.749, 1.497)),
                ("kimi-k2.6", (0.65, 3.41)), ("kimi-k2.7-code", (0.671, 3.35))]:
    r = per_m(P.rates_for(m, CAT))
    chk(r is not None and r[:2] == want, f"{m} priced from the live entry", r)
chk(P.rate_origin("minimax-m3", CAT)[0] == "catalog", "origin is 'catalog' when a live entry exists")
chk(P.rate_origin("minimax-m3", {})[0] == "builtin" and per_m(P.rates_for("minimax-m3", {}))[:2] == (0.60, 2.40),
    "WEB_RATES is the fallback when the catalogue lacks the model")
chk(per_m(P.rates_for("gpt-oss:20b-cloud", CAT))[:2] == (0.018, 0.09),
    "a cloud-tagged gpt-oss id uses the live entry")

print("all-zero live entry does not win")
ZERO = {"minimax/minimax-m3": {"prompt": "0", "completion": "0", "input_cache_read": "0"}}
chk(per_m(P.rates_for("minimax-m3", ZERO))[:2] == (0.60, 2.40), "0/0 minimax-m3 uses the built-in 0.60/2.40",
    per_m(P.rates_for("minimax-m3", ZERO)))
chk(P.rate_origin("minimax-m3", ZERO)[0] == "builtin", "0/0 live entry is not a catalogue origin")
r = P.price_row({"provider": "ollama-cloud", "base_url": "https://ollama.com/v1", "model": "minimax-m3:cloud",
                 "input_tokens": 1_000_000, "output_tokens": 0}, ZERO)
chk(r["priced"] and abs(r["billed_usd"] - 0.60) < 1e-9, "0/0 entry is billed at the built-in rate, not $0", r["billed_usd"])
chk(P._live_rate("foo/bar:free", {"foo/bar:free": {"prompt": "0", "completion": "0"}}) == (0.0, 0.0, 0.0),
    "a :free id may keep a genuine 0/0 entry")

print("built-in fallbacks match the live catalogue")
chk(per_m(P.rates_for("nemotron-3-super", {}))[:2] == (0.30, 2.40), "nemotron-3-super fallback 0.30/2.40")
chk(per_m(P.rates_for("nemotron-3-ultra", {}))[:2] == (0.60, 2.40), "nemotron-3-ultra fallback 0.60/2.40")

print("corrupt cache while offline")
import tempfile, urllib.request
tmp = tempfile.mkdtemp()
_c, _u = P.CACHE, urllib.request.urlopen
P.CACHE = os.path.join(tmp, "pricing-cache.json")
open(P.CACHE, "w").write("{not json")


def _boom(*a, **k):
    raise OSError("offline")


urllib.request.urlopen = _boom
try:
    models, src = P._fetch_openrouter(force=True)
    chk(models == {} and src.startswith("unavailable"), "corrupt cache + offline -> empty catalogue, no raise", src)
    chk(per_m(P.rates_for("minimax-m3", models))[:2] == (0.60, 2.40), "built-in rates take over")
except Exception as ex:
    chk(False, "corrupt cache + offline must not raise", repr(ex))
finally:
    P.CACHE, urllib.request.urlopen = _c, _u

print("price sheet keeps cloud gpt-oss rows")
names = {m["model"] for m in B.assemble({"profiles": {}}, CAT)}
chk("openai/gpt-oss-20b" in names, "openai/gpt-oss-20b stays on the sheet")

print("override list")
chk(set(P.RATE_OVERRIDES) >= {"glm-5.3", "kimi-k3"}, "glm-5.3 and kimi-k3 are overrides")
chk(per_m(P.rates_for("glm-5.3", CAT))[:2] == (1.40, 4.40), "glm-5.3 keeps 1.40/4.40 over live 0.07/1.40")
chk(per_m(P.rates_for("kimi-k3", CAT))[:2] == (3.0, 15.0), "kimi-k3 keeps 3/15 over live 0.169/20")
fw = "accounts/fireworks/models/deepseek-v4p1-flash"
chk(per_m(P.rates_for(fw, CAT)) == tuple(round(x, 6) for x in P.RATE_OVERRIDES[fw]),
    "a Fireworks SKU keeps its provider-specific rate")
chk(P.RATE_OVERRIDES[fw] == (0.30, 1.20, 0.006), "DeepSeek V4.1 Flash on Fireworks is 0.30/1.20, cached 0.006")
print("fireworks spot SKUs are 30% below Standard")
for std in ("deepseek-v4p1-flash", "deepseek-v4p1-flash-1017", "glm-5p3", "kimi-k3"):
    a = P.RATE_OVERRIDES["accounts/fireworks/models/" + std]
    b = P.RATE_OVERRIDES.get("accounts/fireworks/models/" + std + "-spot")
    chk(b is not None and all(abs(y - 0.7 * x) < 1e-9 for x, y in zip(a, b)), std + "-spot = 0.7 x Standard", b)
print("free-tier: beam-free")
chk(P.is_free_tier("beam-free"), "beam-free is free-tier")
chk(P.rate_origin("glm-5.3", CAT)[0] == "override", "origin is 'override'")
extra = set(P.RATE_OVERRIDES) - {"glm-5.3", "kimi-k3"}
non_fw = {k for k in extra if not k.startswith("accounts/fireworks/")}
# the single allowed non-Fireworks override is the colon-spelled 0813 snapshot,
# pinned to the same rates as the Fireworks id it duplicates
chk(non_fw == {"deepseek-v4-pro:0813"}, "every other override is a Fireworks id (plus the colon-spelled 0813 snapshot)", sorted(non_fw))
chk(P.RATE_OVERRIDES["deepseek-v4-pro:0813"] == P.RATE_OVERRIDES["accounts/fireworks/models/deepseek-v4-pro-0813"], "colon 0813 == Fireworks 0813 rate")
chk(P.rate_origin("deepseek-v4-pro:0813", CAT)[0] == "override", "colon-spelled 0813 row bills via the override, not the web fallback")

# ":batch" rows must never fold onto the base SKU's rate: the full batch id is
# catalogued/aliased, and an unlisted batch name stays unpriced (visible), not
# silently priced at the base rate.
chk(P.rate_origin("claude-haiku-4.5:batch", CAT)[0] == "catalog", "batch row resolves via its own :batch catalogue entry")
_b = CAT["anthropic/claude-haiku-4.5:batch"]
chk(P.rates_for("claude-haiku-4.5:batch", CAT) == (float(_b["prompt"]), float(_b["completion"]), float(_b["input_cache_read"])), "batch row prices at the batch rate, not the base rate")
chk(P.rate_origin("claude-unlisted-model:batch", CAT) == (None, None), "an unlisted :batch name is not folded onto the base SKU")

print("typo")
chk("big-pickle" in P.ZEN_FREE_MODELS and P.is_free_tier("big-pickle"), "big-pickle is a free-list id")
chk(not P.is_free_tier("big-pikkle"), "the 'big-pikkle' typo is not a free id")
sample = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "examples", "reports", "analytics-data.json")
chk("pikkle" not in open(sample).read(), "the sample snapshot no longer carries the typo")

print("new mappings")
for m, oid, want in [("qwen3.5:397b", "qwen/qwen3.5-397b-a17b", (0.50, 3.60)),
                     ("nemotron-3-nano", "nvidia/nemotron-3-nano-30b-a3b", (0.06, 0.24)),
                     ("nemotron-3-super", "nvidia/nemotron-3-super-120b-a12b", (0.30, 2.40)),
                     ("nemotron-3-ultra", "nvidia/nemotron-3-ultra-550b-a55b", (0.60, 2.40)),
                     ("gpt-5.1-codex", "openai/gpt-5.1-codex", (1.25, 10.0)),
                     ("qwen3.7-max", "qwen/qwen3.7-max", (1.475, 4.425))]:
    chk(P.ALIASES.get(m) == oid, f"{m} is an exact alias")
    r = per_m(P.rates_for(m, CAT))
    chk(r is not None and r[:2] == want, f"{m} prices from {oid}", r)
chk("gemma4" not in P.ALIASES, "gemma4 stays unmapped (26b vs 31b is ambiguous)")
row = {"provider": "ollama-cloud", "base_url": "https://ollama.com/v1", "model": "nemotron-3-super",
       "input_tokens": 1_000_000, "output_tokens": 0}
r = P.price_row(row, CAT)
chk(r["cost_class"] == "metered" and abs(r["billed_usd"] - 0.30) < 1e-9,
    "ollama-cloud nemotron-3-super is metered at the live rate, not local energy", r)

print("dead test endpoints")
for u in ("http://127.0.0.1:9", "http://127.0.0.1:9/v1", "localhost:9", "http://localhost:9/"):
    chk(P.is_dead_endpoint(u), f"{u} is dead")
for u in ("http://127.0.0.1:9000/v1", "http://127.0.0.1:11434/v1", "https://api.anthropic.com", "", None):
    chk(not P.is_dead_endpoint(u), f"{u!r} is not dead")
data = {"profiles": {"w": {"rows": [
    {"model": "ghost-model", "provider": "custom", "base_url": "http://127.0.0.1:9/v1", "calls": 5},
    {"model": "real-model", "provider": "custom", "base_url": "http://127.0.0.1:11434/v1", "calls": 2},
]}}}
names = {m["model"] for m in B.assemble(data, {})}
chk("ghost-model" not in names and "real-model" in names, "dead-endpoint models stay out of the price sheet")

print("local / free labelling")
for m in ("gpt-oss:20b", "qwen3.8:latest", "qwen3:14b", "qwen3-coder:30b", "deepseek-r1:14b"):
    r = P.price_row({"provider": "custom", "base_url": "http://192.168.1.5:11434/v1", "model": m,
                     "input_tokens": 1000, "output_tokens": 1000}, CAT)
    chk(r["cost_class"] == "local" and r["priced"] and r["energy_usd"] > 0 and r["rate_source"] == "local",
        f"{m} is local, priced, energy-costed", r["cost_class"])
r = P.price_row({"provider": "", "base_url": "", "model": "stepfun/step-3.7-flash:free",
                 "input_tokens": 1000, "output_tokens": 1000}, CAT)
chk(r["cost_class"] == "free" and r["market_value_usd"] == 0 and r["priced"], "step-3.7-flash:free stays $0")

print("xAI / Grok provider key")
# serving_provider_hint must emit 'xai' — the same key provOf()/PROV/PROV_META
# use in JS — for every Grok shape, so the chip shows the brand mark, not a
# grey dot with a literal vendor slug.
for m in ("grok-4", "grok-code-fast-1", "x-ai/grok-4", "x-ai/grok-code-fast-1"):
    chk(P.serving_provider_hint(m, CAT) == "xai", f"{m} hints to the 'xai' provider key")
for m in ("grok-4", "grok-code-fast-1"):
    want = (3.0, 15.0) if m == "grok-4" else (1.00, 2.00)
    r = per_m(P.rates_for(m, CAT))
    chk(r is not None and r[:2] == want, f"{m} falls back to WEB_RATES", r)
    # cache_1m rate for grok-4 (0.75) is UNVERIFIED against billing data — do
    # not tighten this assertion to an exact value. grok-code-fast-1's 0.20
    # came with the verified 2026-08-12 xAI repricing ($0.20/$1.50/$0.02 ->
    # $1.00/$2.00/$0.20); keep asserting only >0 for the pair.
    chk(r is not None and len(r) > 2 and r[2] is not None and r[2] > 0,
        f"{m} carries a cache rate (value provenance noted in pricing.py)")

print(f"\n{p} passed, {f} failed")
if __name__ == "__main__":
    sys.exit(1 if f else 0)


def test_checks():
    """When pytest imports this script directly, run the same checks."""
    assert not f, str(f)

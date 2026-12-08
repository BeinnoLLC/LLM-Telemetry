#!/usr/bin/env python3
"""The committed sample artifacts must be reproducible from the sample inputs (#151).

`examples/reports/*.html` are committed, so every clone reads them as truth —
but nothing proved they still matched what the documented sample flow produces.
They could drift for months: a template fix shipped without re-running the flow
leaves a page that no longer represents the code, and a reviewer cannot tell by
looking.

This test rebuilds each page into a temporary directory from the committed
fixtures (never touching `examples/`) and compares byte for byte.

Both sides of the comparison come from the committed state (`git show HEAD:`)
when git is available, not from the working tree: a checkout where someone
rebuilt `examples/reports/` — refreshing `sample-catalog.json` from the live
pricing cache or re-running the build — must not fail a test whose job is to
prove the *committed* pair is reproducible (LLMTELEMET-305). A checkout
without git (tarball export) falls back to the on-disk files.

One field in the pages is genuinely time-dependent — the `Generated <date>`
line — and `normalise()` is the only place that forgives it. Everything else,
including the ranking windows and the price sheet, comes from the pinned inputs
and must match exactly.

Needs no network and no real agent home.
"""
import os
import json
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPORTS = os.path.join(ROOT, "examples", "reports")

failed = 0
total = 0


def chk(cond, label, extra=""):
    global failed, total
    total += 1
    print(("  OK   " if cond else "  FAIL ") + label + (f"  ({extra})" if extra else ""))
    if not cond:
        failed += 1


GENERATED = re.compile(r"Generated \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}")
PAYLOAD_TS = re.compile(r'"generated": ?"?(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2})"?')
CONFIG_PATH = None  # set by build() to the isolated sample config
SAMPLE_CONFIG = "examples/sample-config.json"
# Gitignored, machine-local files that can sit in examples/reports; never fixtures.
MACHINE_LOCAL = {"pricing-cache.json", "nous-pricing-cache.json",
                 "bandwidth-history.json", ".ollama-caps.json"}


def shown_path(f):
    """Mirror build_dashboard._shown_path for a build run with cwd=ROOT:
    relative inside ROOT, ~-form under HOME, else the bare file name."""
    f = os.path.abspath(f)
    if f.startswith(ROOT + os.sep):
        return os.path.relpath(f, ROOT)
    home = os.path.expanduser("~")
    return "~" + f[len(home):] if f.startswith(home + os.sep) else os.path.basename(f)


def normalise(text, config_path=None):
    """The one place that forgives a build-time field. Keep it that small."""
    text = PAYLOAD_TS.sub(r'"generated":"<timestamp>"', GENERATED.sub("Generated <timestamp>", text))
    config_path = config_path or CONFIG_PATH
    if config_path:
        # Only the exact config_file value the build embeds for the isolated config.
        token = re.compile(r'("config_file":\s*")' + re.escape(shown_path(config_path)) + '"')
        text = token.sub(lambda m: m.group(1) + SAMPLE_CONFIG + '"', text)
    return text


def width_and_offset(a, b):
    """How far two texts agree, for a useful failure message."""
    n = min(len(a), len(b))
    i = 0
    while i < n and a[i] == b[i]:
        i += 1
    line = a.count("\n", 0, i) + 1
    return i, line


def build(name, module, out_dir):
    global CONFIG_PATH
    cfg = os.path.join(out_dir, "sample-config.json")
    with open(os.path.join(ROOT, "examples", "sample-config.json"), encoding="utf-8") as fh:
        sample_cfg = json.load(fh)
    # Same config CI uses; only the reports dir moves to the isolated copy.
    sample_cfg["reports_dir"] = out_dir
    with open(cfg, "w", encoding="utf-8") as fh:
        json.dump(sample_cfg, fh)
    CONFIG_PATH = cfg
    env = dict(os.environ, PYTHONPATH=os.path.join(ROOT, "src"),
               LLM_TELEMETRY_NO_COLLECT="1",
               LLM_TELEMETRY_CONFIG=cfg,
               LLM_TELEMETRY_AGENT_HOME="examples/agent-home",
               LLM_TELEMETRY_CATALOG=os.path.join(out_dir, "sample-catalog.json"),
               PYTHONDONTWRITEBYTECODE="1")
    cmd = [sys.executable, "-m", module, os.path.join(out_dir, name)]
    proc = subprocess.run(cmd, cwd=ROOT, env=env, capture_output=True, text=True)
    return proc, " ".join(cmd)

def committed_text(rel):
    """The committed bytes of a repo file — the stable fixture the test runs
    against (LLMTELEMET-305). Working-tree rebuilds are deliberately ignored;
    without git (tarball export) fall back to the on-disk file."""
    try:
        proc = subprocess.run(["git", "show", "HEAD:" + rel], cwd=ROOT,
                              capture_output=True, text=True)
        if proc.returncode == 0:
            return proc.stdout
    except OSError:
        pass
    return open(os.path.join(ROOT, rel), encoding="utf-8").read()


def committed_reports():
    """JSON fixtures committed at HEAD; staged generated caches are not fixtures."""
    try:
        proc = subprocess.run(["git", "ls-tree", "-r", "--name-only", "HEAD", "examples/reports"],
                              cwd=ROOT, capture_output=True, text=True)
        prefix = "examples/reports/"
        if proc.returncode == 0:
            return [p[len(prefix):] for p in proc.stdout.splitlines()
                    if p.startswith(prefix) and p.endswith(".json")
                    and "/" not in p[len(prefix):]]
    except OSError:
        pass
    return [n for n in os.listdir(REPORTS) if n.endswith(".json") and n not in MACHINE_LOCAL]


targets = [
    ("dashboard.html", "llm_telemetry.build_dashboard"),
]

tmp = tempfile.mkdtemp(prefix="sample-artifacts-")
try:
    for name in committed_reports():
        with open(os.path.join(tmp, name), "w", encoding="utf-8") as fh:
            fh.write(committed_text(os.path.join("examples", "reports", name)))

    for name, module in targets:
        proc, cmd = build(name, module, tmp)
        built = os.path.join(tmp, name)
        if proc.returncode != 0 or not os.path.isfile(built):
            tail = (proc.stderr or proc.stdout).strip().splitlines()
            chk(False, f"{name}: builds from the sample inputs", tail[-1] if tail else "no output")
            continue
        chk(True, f"{name}: builds from the sample inputs")
        got = normalise(open(built, encoding="utf-8").read())
        want = normalise(committed_text(os.path.join("examples", "reports", name)))
        if got == want:
            chk(True, f"{name}: matches the committed artifact")
        else:
            off, line = width_and_offset(got, want)
            chk(False, f"{name}: matches the committed artifact",
                f"first difference at line {line} (offset {off})")
            print(f"        built:     {got[off:off + 90]!r}")
            print(f"        committed: {want[off:off + 90]!r}")
            print(f"        rebuild:   {cmd}")
finally:
    shutil.rmtree(tmp, ignore_errors=True)

chk("Generated 2026-01-02 03:04:05" != normalise("Generated 2026-01-02 03:04:05"),
    "normalise() hides the build timestamp")
chk(normalise("Generated 2026-01-02 03:04:05") == normalise("Generated 2027-11-12 23:59:59"),
    "normalise() treats two timestamps as equal")
chk(normalise("Generated yesterday") == "Generated yesterday",
    "normalise() leaves a non-timestamp alone")

_want = '"config_file":"examples/sample-config.json"'
_home = os.path.expanduser("~")
for _where, _cfg in (("outside HOME", "/nonexistent-tmp/sample-artifacts-x/sample-config.json"),
                     ("under HOME", os.path.join(_home, ".cache", "sample-artifacts-x", "sample-config.json")),
                     ("inside the repo", os.path.join(ROOT, ".tmp-sample-x", "sample-config.json"))):
    _built = '"config_file":"' + shown_path(_cfg) + '"'
    chk(normalise(_built, _cfg) == _want,
        f"normalise() maps the {_where} config path to the sample config")
chk(normalise(_want, "/nonexistent-tmp/sample-artifacts-x/sample-config.json") == _want,
    "normalise() leaves the committed config path alone")
chk(normalise('"config_file":"other.json"', "/nonexistent-tmp/x/sample-config.json")
    == '"config_file":"other.json"',
    "normalise() does not hide a different config file")

print()
print(f"{total - failed} passed, {failed} failed")
if __name__ == "__main__":
    sys.exit(1 if failed else 0)


def test_checks():
    """When pytest imports this script directly, run the same checks."""
    assert not failed, str(failed)

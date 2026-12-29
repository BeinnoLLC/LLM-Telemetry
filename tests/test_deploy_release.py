"""scripts/deploy-release.sh: deploys a good commit, holds or rolls back a bad one."""
import os
import subprocess
import sys
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent.parent / "scripts" / "deploy-release.sh"


def git(cwd, *args):
    env = dict(os.environ, GIT_AUTHOR_NAME="t", GIT_AUTHOR_EMAIL="t@t", GIT_COMMITTER_NAME="t",
               GIT_COMMITTER_EMAIL="t@t")
    return subprocess.run(["git", *args], cwd=cwd, env=env, check=True, capture_output=True, text=True).stdout.strip()


def stub(path, body):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("#!/bin/sh\n" + body)
    path.chmod(0o755)


def commit(origin, name, text):
    (origin / name).parent.mkdir(parents=True, exist_ok=True)
    (origin / name).write_text(text)
    git(origin, "add", "-A")
    git(origin, "commit", "-qm", name)
    return git(origin, "rev-parse", "HEAD")


def test_deploy_hold_and_rollback(tmp_path):
    origin, app, bin_ = tmp_path / "origin", tmp_path / "app", tmp_path / "bin"
    origin.mkdir()
    git(origin, "init", "-q", "-b", "main")
    commit(origin, ".gitignore", ".venv/\n.local/\n.worktrees/\n")
    commit(origin, "src/code.py", "OK = 1\n")
    commit(origin, "tests/test_ok.py", "def test_ok():\n    assert True\n")
    git(tmp_path, "clone", "-q", str(origin), str(app))
    stub(app / ".venv/bin/python", f'exec {sys.executable} "$@"\n')
    stub(app / ".venv/bin/llm-telemetry", "exit 0\n")
    stub(bin_ / "systemctl", "exit 0\n")
    # healthy unless the checked-out code contains BROKEN
    stub(bin_ / "curl", f'grep -q BROKEN {app}/src/code.py && echo 500 || echo 200\n')
    stub(bin_ / "sleep", "exit 0\n")

    def deploy(**extra):
        env = dict(os.environ, APP=str(app), PATH=f"{bin_}:{os.environ['PATH']}", **extra)
        return subprocess.run(["bash", str(SCRIPT)], env=env, capture_output=True, text=True, timeout=300)

    def head():
        return git(app, "rev-parse", "HEAD")

    start = head()
    assert "held" in deploy(REQUIRE="NOT_THERE_YET").stdout and head() == start

    good = commit(origin, "src/code.py", "OK = 2\n")
    assert deploy().returncode == 0 and head() == good

    commit(origin, "tests/test_ok.py", "def test_ok():\n    assert False\n")
    assert deploy().returncode == 1 and head() == good          # tests fail: never switched
    assert deploy().returncode == 0                             # and not retried

    commit(origin, "tests/test_ok.py", "def test_ok():\n    assert True\n")
    commit(origin, "src/code.py", "BROKEN = 1\n")
    (app / "src/code.py").write_text("OK = 2\nLOCAL = 1\n")     # a local edit survives a rollback
    result = deploy()
    assert result.returncode == 1 and "rolling back" in result.stdout
    assert head() == good and "LOCAL = 1" in (app / "src/code.py").read_text()

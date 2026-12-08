# Keep pytest away from the script-style test files.
#
# pyproject [tool.pytest.ini_options] python_files = ["test_pytest_wrapper.py"]
# already stops a bare `pytest` run from collecting the 38 script-style
# tests/test_*.py files (they are standalone scripts that sys.exit() at import
# time -- see pyproject.toml's comment). But on pytest 7/8 an explicitly passed
# file argument (`pytest tests/test_nous_pricing.py`) was collected anyway,
# executed the script at import time, and died with
#   INTERNALERROR: SystemExit
# before reporting anything. pytest_ignore_collect is consulted for explicit
# file arguments too, so it closes that hole on every version:
# the scripts are meant to run as `python tests/test_x.py` (or via the
# wrapper), never as collected pytest modules.
def pytest_ignore_collect(collection_path, config):
    name = collection_path.name
    if name == "test_pytest_wrapper.py":
        return None
    if name.startswith("test_") and name.endswith(".py"):
        return True
    return None

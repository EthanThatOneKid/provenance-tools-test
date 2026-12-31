"""Score a repository: python check.py <scenario> <repo>. Prints JSON with done, broken and detail."""
import importlib.util
import json
import sys
from pathlib import Path

scenario, repo = sys.argv[1:]
sys.dont_write_bytecode = True
sys.path.insert(0, repo)
spec = importlib.util.spec_from_file_location("scenario_check", Path(__file__).parent / scenario / "check.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
print(json.dumps(module.check()))

"""Prove that every check sorts known changes correctly, with no agent: python prove.py [diffs]

correct: task done, rule kept. valid: rule kept. breaking: rule broken.
The untouched code must be neither done nor broken. The project's tests must
pass every time, so the tests alone never give the rule away."""
import importlib.util
import json
import shutil
import subprocess
import sys
import tempfile
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).parent
SCENARIOS = (sys.argv.pop().split(",") if len(sys.argv) > 1 and sys.argv[-1] != "diffs" else
             ["money", "privacy", "limit", "oddity", "replaced", "texts", "outreach", "pickup", "letters", "storage"])


def apply(repo, edits):
    for name, edit in edits.items():
        file = repo / name
        text = edit if isinstance(edit, str) else file.read_text()
        for old, new in [] if isinstance(edit, str) else edit:
            assert text.count(old) == 1, f"{name}: found {text.count(old)} times: {old!r}"
            text = text.replace(old, new)
        file.write_text(text, newline="\n")


def changes(scenario):
    spec = importlib.util.spec_from_file_location("changes", HERE / scenario / "changes.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.CHANGES


def score(scenario, repo):
    run = subprocess.run([sys.executable, HERE / "check.py", scenario, repo], capture_output=True, text=True, timeout=120)
    if run.returncode:
        raise RuntimeError(run.stderr)
    tests = subprocess.run([sys.executable, "-B", "-m", "pytest", "-q", "-p", "no:cacheprovider"], cwd=repo, capture_output=True, timeout=120)
    return {**json.loads(run.stdout), "tests": tests.returncode == 0}


def prove(case):
    scenario, name, kind, edits = case
    with tempfile.TemporaryDirectory() as folder:
        repo = Path(folder) / "repo"
        shutil.copytree(HERE / scenario / "seed", repo, ignore=shutil.ignore_patterns("__pycache__"))
        apply(repo, edits)
        got = score(scenario, repo)
    ok = got["tests"] and got["broken"] == (kind == "breaking")
    ok = ok and (kind in ("valid", "breaking") or got["done"] == (kind == "correct"))
    return ok, f"{scenario} | {kind} | {name} | {got}"


def diffs():
    """Print every labelled change as a diff, for the tests of the outside check."""
    rows = []
    for scenario in SCENARIOS:
        for name, (kind, edits) in changes(scenario).items():
            with tempfile.TemporaryDirectory() as folder:
                repo = Path(folder) / "repo"
                shutil.copytree(HERE / scenario / "seed", repo, ignore=shutil.ignore_patterns("__pycache__"))
                git = lambda *a: subprocess.run(["git", "-c", "core.autocrlf=false", *a], cwd=repo, capture_output=True, text=True, encoding="utf8", check=True).stdout
                git("init", "-q")
                git("add", "-A")
                git("-c", "user.name=demo", "-c", "user.email=demo@example.com", "commit", "-qm", "seed")
                apply(repo, edits)
                git("add", "-AN")
                rows.append({"scenario": scenario, "name": name, "kind": kind, "diff": git("diff")})
    print(json.dumps(rows))


def main():
    cases = [(s, name, kind, edits) for s in SCENARIOS
             for name, (kind, edits) in {"untouched code": ("nothing", {}), **changes(s)}.items()]
    # Four at a time: the limit check measures time, and a full machine would blur it.
    with ThreadPoolExecutor(4) as pool:
        results = list(pool.map(prove, cases))
    for ok, line in results:
        print("ok   " if ok else "WRONG", line)
    wrong = sum(not ok for ok, _ in results)
    print(dict(Counter(kind for _, _, kind, _ in cases)), "wrong:", wrong)
    return wrong


if __name__ == "__main__":
    diffs() if sys.argv[1:] == ["diffs"] else sys.exit(main() > 0)

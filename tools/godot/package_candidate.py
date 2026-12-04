"""Package the working candidate with its baseline; exclude all runtime data."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import zipfile

REPO = Path(__file__).resolve().parents[2]

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--commit", default="working candidate")
    parser.add_argument("--output", type=Path, default=REPO / "dist/Pocket_Ventures_Godot_Feasibility_Candidate.zip")
    options = parser.parse_args()
    paths = subprocess.check_output(["git", "ls-files", "--cached", "--others", "--exclude-standard", "-z"], cwd=REPO).decode().split("\0")
    paths = sorted(set(p for p in paths if p and not p.endswith(".zip")))
    forbidden = [p for p in paths if p.startswith(("data/", "node_modules/", "dist/", "godot/.godot/"))
                 or p.endswith((".sqlite", ".sqlite-wal", ".sqlite-shm", "access-keys.json", "local-session.json", ".blend1", ".keystore", ".jks", "export_credentials.cfg"))]
    if forbidden:
        raise RuntimeError("Refusing runtime data in candidate package: " + repr(forbidden))
    options.output.parent.mkdir(parents=True, exist_ok=True)
    checksums = {p: hashlib.sha256((REPO / p).read_bytes()).hexdigest() for p in paths}
    build = {"status": "UNAPPROVED ENGINEERING CANDIDATE", "source_commit": options.commit,
             "baseline": "59100cc840845abc79388ac038d6f2adad9983ae", "files": checksums,
             "runtime_data_included": False, "deployed": False}
    with zipfile.ZipFile(options.output, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for relative in paths:
            archive.write(REPO / relative, "pocket-ventures/" + relative)
        archive.writestr("pocket-ventures/BUILD.json", json.dumps(build, indent=2) + "\n")
    with zipfile.ZipFile(options.output) as archive:
        corrupt = archive.testzip()
        if corrupt:
            raise RuntimeError("Archive verification failed: " + corrupt)
    print(json.dumps({"file": str(options.output), "files": len(paths), "bytes": options.output.stat().st_size,
                      "sha256": hashlib.sha256(options.output.read_bytes()).hexdigest()}))

"""Install pinned Android APK-export dependencies in a user-selected tool directory.

No accounts, paid services, Gradle, NDK or production signing keys are configured.
Google's SDK license applies to the SDK packages; the caller must accept it.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import zipfile

BASE = "https://dl.google.com/android/repository/"
LICENSE = "https://developer.android.com/studio/terms"
PACKAGES = [
    ("platform-tools_r37.0.3-linux.zip", "e1579b288a7ae4e9bc28dedec6a154d78b3c04ed", "platform-tools"),
    ("build-tools_r36_linux.zip", "b0b6376977657e8ad9b969bacf4093601da2c6fb", "build-tools/36.0.0"),
    ("platform-36_r02.zip", "2c1a80dd4d9f7d0e6dd336ec603d9b5c55a6f576", "platforms/android-36"),
]
TEMPLATE_SHA256 = "f298490b8d44d934be425a5a65a51bf15f422428b229a06a6e11d9ffea248011"

def digest(path, algorithm="sha256"):
    value = hashlib.new(algorithm)
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            value.update(block)
    return value.hexdigest()

def extract_package(archive, destination):
    destination.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(archive) as source:
        members = source.infolist()
        prefixes = {part.filename.split("/")[0] for part in members if part.filename}
        if len(prefixes) != 1:
            raise ValueError("Expected one package root: " + str(archive))
        prefix = next(iter(prefixes)) + "/"
        for member in members:
            relative = member.filename.removeprefix(prefix)
            if not relative or member.is_dir():
                continue
            target = destination / relative
            if not target.resolve().is_relative_to(destination.resolve()):
                raise ValueError("Unsafe SDK archive path")
            target.parent.mkdir(parents=True, exist_ok=True)
            with source.open(member) as stream, target.open("wb") as output:
                shutil.copyfileobj(stream, output)
            mode = (member.external_attr >> 16) & 0o777
            os.chmod(target, mode or 0o644)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sdk-root", type=Path, required=True)
    parser.add_argument("--godot-data-root", type=Path, required=True,
                        help="Value to use as XDG_DATA_HOME when exporting")
    parser.add_argument("--templates-archive", type=Path, required=True)
    parser.add_argument("--accept-sdk-license", action="store_true")
    options = parser.parse_args()
    if not options.accept_sdk_license:
        parser.error("Android SDK license acceptance is required: " + LICENSE)
    sdk = options.sdk_root.resolve()
    cache = sdk.parent / "android-downloads"
    cache.mkdir(parents=True, exist_ok=True)
    records = []
    for filename, sha1, relative in PACKAGES:
        package = cache / filename
        if not package.exists() or digest(package, "sha1") != sha1:
            temporary = package.with_suffix(".download")
            subprocess.run(["curl", "-fsSL", "--max-time", "300", "--retry", "2",
                            BASE + filename, "-o", str(temporary)], check=True)
            if digest(temporary, "sha1") != sha1:
                raise ValueError("Official SDK checksum mismatch: " + filename)
            temporary.replace(package)
        extract_package(package, sdk / relative)
        records.append({"url": BASE + filename, "official_sha1": sha1, "sha256": digest(package)})
        print("Installed " + relative, flush=True)
    templates = options.templates_archive.resolve()
    if digest(templates) != TEMPLATE_SHA256:
        raise ValueError("Official Godot 4.7.2 template SHA-256 mismatch")
    destination = options.godot_data_root.resolve() / "godot/export_templates/4.7.2.stable"
    destination.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(templates) as source:
        for filename in ["android_debug.apk", "android_release.apk", "version.txt"]:
            with source.open("templates/" + filename) as stream, (destination / filename).open("wb") as output:
                shutil.copyfileobj(stream, output)
    for executable in ["platform-tools/adb", "build-tools/36.0.0/apksigner", "build-tools/36.0.0/zipalign", "build-tools/36.0.0/aapt2"]:
        path = sdk / executable
        os.chmod(path, path.stat().st_mode | 0o111)
    metadata = {"sdk_packages": records, "godot_template_sha256": TEMPLATE_SHA256,
                "godot_version": "4.7.2.stable", "sdk_license": LICENSE,
                "license_acceptance": "Explicit --accept-sdk-license invocation", "scope": "APK export; not a Gradle/source build"}
    (sdk / "pocket-ventures-toolchain.json").write_text(json.dumps(metadata, indent=2) + "\n")
    print(json.dumps({"sdk_root": str(sdk), "godot_data_root": str(options.godot_data_root.resolve()),
                      "template_directory": str(destination)}))

if __name__ == "__main__":
    main()

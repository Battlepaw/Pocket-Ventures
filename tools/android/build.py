"""Build and inspect the ARM64 debug Terrain Lab APK. Does not deploy or install."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import socket
import struct
import subprocess
import tempfile
import zipfile

REPO = Path(__file__).resolve().parents[2]

def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sdk-root", type=Path, required=True)
    parser.add_argument("--godot-data-root", type=Path, required=True)
    options = parser.parse_args()
    sdk = options.sdk_root.resolve()
    evidence = REPO / "evidence/godot/android"
    evidence.mkdir(parents=True, exist_ok=True)
    output = REPO / "dist/Pocket_Ventures_Terrain_Lab_Debug.apk"
    output.parent.mkdir(parents=True, exist_ok=True)
    build_data = REPO / "data/android-build"
    build_data.mkdir(parents=True, exist_ok=True)
    key = build_data / "debug.keystore"
    java_properties = subprocess.run(["java", "-XshowSettings:properties", "-version"], capture_output=True, text=True, check=True)
    java_root = re.search(r"java.home = (.+)", java_properties.stderr).group(1).strip()
    environment = os.environ | {"JAVA_HOME": java_root, "XDG_DATA_HOME": str(options.godot_data_root.resolve()),
        "GODOT_ANDROID_KEYSTORE_DEBUG_PATH": str(key), "GODOT_ANDROID_KEYSTORE_DEBUG_USER": "androiddebugkey",
        "GODOT_ANDROID_KEYSTORE_DEBUG_PASSWORD": "android"}
    with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as probe:
        probe.bind(("127.0.0.1",0))
        adb_port = probe.getsockname()[1]
    environment["ADB_SERVER_SOCKET"] = "tcp:localhost:"+str(adb_port)
    godot = os.environ.get("PV_GODOT_BIN", "godot")
    version = subprocess.check_output([godot,"--version"],text=True).strip()
    if not version.startswith("4.7.2.stable."):
        raise RuntimeError("This pinned Android toolchain requires the validated Godot 4.7.2 editor")
    if not key.exists():
        subprocess.run([str(Path(java_root)/"bin/keytool"),"-genkeypair","-keystore",str(key),"-storepass","android",
            "-keypass","android","-alias","androiddebugkey","-keyalg","RSA","-keysize","2048","-validity","10000",
            "-dname","CN=Pocket Ventures Debug,O=Development,C=US"],check=True,capture_output=True)
        os.chmod(key,0o600)

    def run(command,label,accepted=(0,)):
        result = subprocess.run(command,cwd=REPO,env=environment,text=True,capture_output=True,timeout=180)
        log = result.stdout+result.stderr
        (evidence/(label+".log")).write_text(log)
        if result.returncode not in accepted or "SCRIPT ERROR" in log or "Parse Error" in log:
            raise RuntimeError(label+" failed: "+log[-3500:])
        return log

    def source_hashes():
        sources = {}
        for path in sorted((REPO/"godot").rglob("*")):
            if not path.is_file():
                continue
            relative = path.relative_to(REPO/"godot").as_posix()
            if relative.startswith((".godot/","tests/")) or relative in ["README.md","source-trace.json","export_credentials.cfg"]:
                continue
            sources[relative] = sha256(path)
        return sources

    adb = str(sdk/"platform-tools/adb")
    run([adb,"start-server"],"adb-start")
    try:
        inventory = run([adb,"devices","-l"],"device-inventory")
        device_states = [line.split()[1] for line in inventory.splitlines()[1:] if len(line.split())>=2]
        (evidence/"device-inventory.log").write_text("Connected ADB devices: "+str(len(device_states))+"\nSerials omitted.\n")
        # Isolated settings: preserve the owner's normal Godot editor profile.
        with tempfile.TemporaryDirectory(prefix="pv-android-export-") as temporary:
            config = Path(temporary)/"godot"
            config.mkdir()
            (config/"editor_settings-4.7.tres").write_text(
                '[gd_resource type="EditorSettings" format=3]\n\n[resource]\n'
                'export/android/android_sdk_path = '+json.dumps(str(sdk))+'\n'
                'export/android/java_sdk_path = '+json.dumps(java_root)+'\n'
                'export/android/shutdown_adb_on_exit = false\n')
            environment["XDG_CONFIG_HOME"] = temporary
            run([godot,"--headless","--path",str(REPO/"godot"),"--editor","--import","--quit"],"import")
            sources = source_hashes()
            run([godot,"--headless","--path",str(REPO/"godot"),"--export-debug","Android Terrain Lab",str(output)],"export")
            assert sources == source_hashes(), "Project changed during APK export"
    finally:
        subprocess.run([adb,"kill-server"],env=environment,capture_output=True,timeout=10)

    tools = sdk/"build-tools/36.0.0"
    signing = run([str(tools/"apksigner"),"verify","--verbose","--print-certs",str(output)],"signature")
    alignment = run([str(tools/"zipalign"),"-c","-P","16","-v","4",str(output)],"alignment")
    badging = run([str(tools/"aapt2"),"dump","badging",str(output)],"package")
    manifest = run([str(tools/"aapt2"),"dump","xmltree",str(output),"--file","AndroidManifest.xml"],"manifest")
    assert "org.pocketventures.terrainlab" in badging
    assert "android.permission.INTERNET" in badging
    assert "application-debuggable" in badging
    assert "native-code: 'arm64-v8a'" in badging
    assert "Verification successful" in alignment
    with zipfile.ZipFile(output) as archive:
        names = archive.namelist()
        assert not any(name.startswith("assets/tests/") for name in names), "Test harness exported"
        assert not any(any(secret in name for secret in ["access-keys.json","local-session.json","debug.keystore",".sqlite"]) for name in names)
        assert any(name.startswith("lib/arm64-v8a/") and name.endswith(".so") for name in names)
        native_alignment = {}
        for name in names:
            if not name.startswith("lib/arm64-v8a/") or not name.endswith(".so"):
                continue
            elf = archive.read(name)
            assert elf[:6]==b'\x7fELF\x02\x01', "Expected little-endian ELF64"
            offset = struct.unpack_from('<Q',elf,32)[0]
            entry_size,count = struct.unpack_from('<HH',elf,54)
            loads = [struct.unpack_from('<IIQQQQQQ',elf,offset+i*entry_size) for i in range(count)]
            loads = [segment for segment in loads if segment[0]==1]
            assert loads and all(segment[7]>=16384 and (segment[3]-segment[2])%16384==0 for segment in loads)
            native_alignment[name] = min(segment[7] for segment in loads)
    report = {"status":"APK BUILT AND INSPECTED; DEVICE EXECUTION NOT TESTED", "godot":version,
        "java":re.search(r'(?:openjdk|java) version "([^"]+)"',java_properties.stderr).group(1),"build_tools":"36.0.0","abi":"arm64-v8a",
        "package":"org.pocketventures.terrainlab","sdk_min":re.search(r"(?:minSdkVersion|sdkVersion):'([^']+)'",badging).group(1),
        "sdk_target":re.search(r"targetSdkVersion:'([^']+)'",badging).group(1),"bytes":output.stat().st_size,
        "sha256":sha256(output),"signature_verified":True,"alignment_16kb_verified":True,
        "debuggable":True,"internet_permission":True,"embedded_runtime_keys":False,"test_harness_excluded":True,
        "native_elf_load_alignment":native_alignment,
        "source_files_sha256":sources,"signing":"Local disposable debug key; excluded from Git and candidate ZIP",
        "connected_adb_device_count":len(device_states),"connected_adb_device_states":device_states,
        "server":"Uses the existing authenticated server interface; no server is bundled or deployed",
        "scope":"Build, package, signature and alignment inspection only; not Android rendering/performance acceptance"}
    (evidence/"build-report.json").write_text(json.dumps(report,indent=2)+"\n")
    print(json.dumps({key:report[key] for key in ["status","bytes","sha256","sdk_min","sdk_target","abi"]}))

if __name__ == "__main__":
    main()

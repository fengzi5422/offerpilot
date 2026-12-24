"""Cross-build from hash-pinned Windows wheels, official CPython, MinGW and NSIS."""

import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import tempfile
import tomllib
import zipfile
import sys

from desktop_runtime import validate_assets

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "backend"))
from app.version import VERSION  # noqa: E402

tools = root / ".tool-cache/win"
os.environ["PATH"] = str(tools / "usr/bin") + os.pathsep + os.environ["PATH"]
if (tools / "usr/share/nsis").exists():
    os.environ["NSISDIR"] = str(tools / "usr/share/nsis")
python_digest = "4acbed6dd1c744b0376e3b1cf57ce906f9dc9e95e68824584c8099a63025a3c3"


def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def build(payload):
    runtime = payload / "runtime"
    site = runtime / "Lib/site-packages"
    python = tools / "python.zip"
    if digest(python) != python_digest:
        raise ValueError("CPython 3.12.10 x64 mismatch")
    with zipfile.ZipFile(python) as z:
        z.extractall(runtime)
    (runtime / "python312._pth").write_text(
        "python312.zip\n.\nLib/site-packages\n../scripts\n../backend\n", encoding="ascii"
    )
    packages = tomllib.loads((root / "uv.lock").read_text())["package"]
    allowed = {
        w["url"].split("/")[-1]: w["hash"]
        for p in packages
        for w in [*p.get("wheels", []), *([p["sdist"]] if "sdist" in p else [])]
    }
    sources = sorted((tools / "downloads").glob("*"))
    if len(sources) != 44:
        raise ValueError("Expected 44 locked Windows production dependencies")
    for file in sources:
        if allowed.get(file.name) != "sha256:" + digest(file):
            raise ValueError("Invalid dependency " + file.name)
        if file.name == "proxy_tools-0.1.0.tar.gz":
            with tarfile.open(file) as t:
                dest = site / "proxy_tools/__init__.py"
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(t.extractfile("proxy_tools-0.1.0/proxy_tools/__init__.py").read())
        elif file.name.endswith(("any.whl", "win_amd64.whl")):
            with zipfile.ZipFile(file) as z:
                for entry in z.namelist():
                    if ".data/scripts/" not in entry:
                        z.extract(entry, site)
        else:
            raise ValueError(file.name)
    for folder in ["backend/app", "backend/migrations"]:
        shutil.copytree(
            root / folder, payload / folder, ignore=shutil.ignore_patterns("__pycache__", "*.pyc")
        )
    shutil.copytree(validate_assets(root), payload / "frontend/dist")
    (payload / "scripts").mkdir()
    for name in ["launcher.py", "desktop_runtime.py", "runtime_support.py"]:
        shutil.copyfile(root / "scripts" / name, payload / "scripts" / name)
    subprocess.run(
        [
            "x86_64-w64-mingw32-gcc-posix",
            "-municode",
            "-mwindows",
            "-Os",
            "-s",
            "-static",
            root / "packaging/windows_entry.c",
            "-o",
            payload / "OfferPilot.exe",
        ],
        check=True,
    )
    files = sorted(payload.rglob("*"), key=lambda f: len(f.parts), reverse=True)
    with (payload.parent / "delete.nsh").open("w", encoding="utf-8") as f:
        for file in files + [payload]:
            name = str(file.relative_to(payload.parent)).replace("/", chr(92)).replace("$", "$$")
            f.write(("RMDir" if file.is_dir() else "Delete") + ' "$INSTDIR\\' + name + '"\n')
    out = root / "dist" / f"OfferPilot-{VERSION}-Windows-x64.exe"
    subprocess.run(
        [
            "makensis",
            "-V2",
            f"-DVERSION={VERSION}",
            f"-DOUTPUT={out}",
            f"-DDELETE_LIST={payload.parent}/delete.nsh",
            f"-DPAYLOAD={payload}",
            root / "packaging/windows_setup.nsi",
        ],
        check=True,
    )
    print(out, out.stat().st_size, digest(out))


if __name__ == "__main__":
    (root / "dist").mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=tools) as work:
        build(Path(work) / "payload")

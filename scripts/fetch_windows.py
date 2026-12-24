"""Fetch and verify the production dependencies of the embedded Windows build."""

import os
import hashlib, subprocess, re, tomllib, concurrent.futures
from pathlib import Path
from packaging.requirements import Requirement
from packaging.markers import default_environment

os.chdir(Path(__file__).resolve().parents[1])
cache = Path(".tool-cache/win")
cache.mkdir(exist_ok=True, parents=True)
subprocess.run(
    ["uv", "export", "--frozen", "--no-dev", "--no-emit-project", "--output-file", str(cache / "deps.txt")],
    stdout=subprocess.DEVNULL,
    check=True,
)
python = cache / "python.zip"
if not python.exists():
    subprocess.run(
        [
            "curl",
            "-fsSL",
            "https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-amd64.zip",
            "-o",
            str(python),
        ],
        check=True,
    )
if (
    hashlib.sha256(python.read_bytes()).hexdigest()
    != "4acbed6dd1c744b0376e3b1cf57ce906f9dc9e95e68824584c8099a63025a3c3"
):
    raise ValueError("Invalid CPython package")
env = default_environment()
env.update(
    python_version="3.12",
    python_full_version="3.12.10",
    sys_platform="win32",
    platform_system="Windows",
    os_name="nt",
    platform_machine="AMD64",
)
wanted = set()
for line in open(".tool-cache/win/deps.txt"):
    if re.match("^[a-z]", line):
        r = Requirement(line.split("\\")[0].strip())
        if not r.marker or r.marker.evaluate(env):
            wanted.add(r.name)


def fetch(p):
    wheels = [w for w in p.get("wheels", []) if w["url"].endswith(("any.whl", "win_amd64.whl"))]
    wheel = wheels[0] if wheels else p["sdist"]
    url = wheel["url"]
    dest = Path(".tool-cache/win/downloads") / url.split("/")[-1]
    dest.parent.mkdir(exist_ok=True)
    for prefix in [
        "https://mirrors.aliyun.com/pypi",
        "https://pypi.tuna.tsinghua.edu.cn",
        "https://files.pythonhosted.org",
    ]:
        if dest.exists() and "sha256:" + hashlib.sha256(dest.read_bytes()).hexdigest() == wheel["hash"]:
            break
        tmp = dest.with_suffix(".part")
        rc = subprocess.call(
            [
                "curl",
                "-sfL",
                "--max-time",
                "110",
                "--connect-timeout",
                "9",
                url.replace("https://files.pythonhosted.org", prefix),
                "-o",
                str(tmp),
            ]
        )
        if not rc and "sha256:" + hashlib.sha256(tmp.read_bytes()).hexdigest() == wheel["hash"]:
            tmp.rename(dest)
            break
    else:
        raise ValueError("Download failed: " + p["name"])
    print("verified", dest.name, flush=True)


with concurrent.futures.ThreadPoolExecutor(6) as pool:
    list(pool.map(fetch, [p for p in tomllib.load(open("uv.lock", "rb"))["package"] if p["name"] in wanted]))

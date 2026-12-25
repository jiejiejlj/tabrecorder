"""Build the two TabRecorder release assets using the Python standard library."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo
import base64
import hashlib
import json
import re

ROOT = Path(__file__).resolve().parent.parent
EXT = ROOT / "extension"
DIST = ROOT / "dist"


def read(name):
    return (EXT / name).read_text(encoding="utf-8").rstrip()


def replace_once(text, old, new):
    if text.count(old) != 1:
        raise ValueError(f"Expected one occurrence of {old!r}")
    return text.replace(old, new, 1)


def standalone():
    page = read("recorder.html")
    code = read("recorder.js")
    css = read("studio.css")
    processor = read("pcm-worklet.js")
    # A file: page has an opaque origin in Chrome. Give the worklet a self-contained URL.
    if "</script" in processor.lower() or "</script" in code.lower():
        raise ValueError("Unexpected closing script tag")
    code = replace_once(
        code, "chrome.runtime.getURL('pcm-worklet.js')",
        "'data:text/javascript;charset=utf-8,' + encodeURIComponent("
        + json.dumps(processor, ensure_ascii=False) + ")",
    )
    policy = (
        "default-src 'none'; script-src 'unsafe-inline' data:; style-src 'unsafe-inline'; "
        "media-src blob: mediastream:; img-src data:; object-src 'none'; "
        "base-uri 'none'; form-action 'none'"
    )
    icon = base64.b64encode((EXT / "icons/icon32.png").read_bytes()).decode("ascii")
    page = replace_once(page, "<!doctype html>", "<!doctype html>\n<!--\n" + read("LICENSE") + "\n-->")
    page = replace_once(page, '<link rel="stylesheet" href="studio.css">',
                        f'<meta http-equiv="Content-Security-Policy" content="{policy}">\n<style>\n{css}\n</style>')
    page = replace_once(page, 'href="icons/icon32.png"', f'href="data:image/png;base64,{icon}"')
    page = replace_once(page, "点击扩展图标可回到已打开的录制台。", "请用桌面版 Chrome 打开本文件。")
    page = replace_once(page, '<script src="recorder.js"></script>', f'<script>\n{code}\n</script>')
    return (page + "\n").encode("utf-8")


def sync(path, data, check):
    if path.is_file() and path.read_bytes() == data:
        return
    if check:
        raise SystemExit(f"{path.relative_to(ROOT)} is out of date. Run python tools/build.py")
    path.write_bytes(data)


def build(*, check=False):
    DIST.mkdir(exist_ok=True)
    manifest = json.loads(read("manifest.json"))
    version = manifest["version"]
    if (not re.fullmatch(r"[0-9]{1,5}(?:\.[0-9]{1,5}){2}", version)
            or version == "0.0.0"
            or any(str(int(n)) != n or int(n) > 65535 for n in version.split("."))):
        raise ValueError(f"Invalid Chrome extension version (expected X.Y.Z): {version!r}")

    # Keep the unpacked extension usable without running a build at startup.
    page = EXT / "recorder.html"
    html, count = re.subn(r'<span class="version">[^<]*</span>',
                          f'<span class="version">{version}</span>', page.read_text(encoding="utf-8"))
    if count != 1:
        raise ValueError("Expected one version badge in recorder.html")
    sync(page, html.encode("utf-8"), check)
    sync(EXT / "LICENSE", (ROOT / "LICENSE").read_bytes(), check)
    files = {
        "manifest.json", "LICENSE", "launch.js", "recorder.html", "recorder.js",
        "pcm-worklet.js", "studio.css", *manifest["icons"].values(),
    }
    archive = DIST / "tabrecorder-extension.zip"
    with ZipFile(archive, "w") as out:
        for name in sorted(files):
            src = (EXT / name).resolve()
            if not src.is_relative_to(EXT) or src.relative_to(EXT).as_posix() != name:
                raise ValueError(f"Invalid extension path {name!r}")
            entry = ZipInfo(name)
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            out.writestr(entry, src.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
    single_file = DIST / "tabrecorder.html"
    single_file.write_bytes(standalone())
    if not check:
        (ROOT / "standalone").mkdir(exist_ok=True)
    sync(ROOT / "standalone" / single_file.name, single_file.read_bytes(), check)
    for asset in [archive, single_file]:
        print(hashlib.sha256(asset.read_bytes()).hexdigest(), asset.name)
    return version


if __name__ == "__main__":
    build()

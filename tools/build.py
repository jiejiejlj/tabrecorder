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
LOCALE_BUNDLE = "i18n/locales.generated.js"
I18N_SCRIPTS = (LOCALE_BUNDLE, "i18n/index.js")
ASR_CORE = "asr/core.js"
ASR_SCRIPTS = (ASR_CORE, "asr/index.js")
ASR_WORKER = "asr/worker.js"
ASR_RUNTIME = "asr/vendor/sherpa.js"
ASR_NOTICES = "asr/vendor/NOTICES.txt"
ASR_FILES = (ASR_WORKER, ASR_RUNTIME, ASR_NOTICES)
SCRIPTS = (*I18N_SCRIPTS, *ASR_SCRIPTS, "recorder.js")


def read(name):
    return (EXT / name).read_text(encoding="utf-8").rstrip()


def replace_once(text, old, new):
    if text.count(old) != 1:
        raise ValueError(f"Expected one occurrence of {old!r}")
    return text.replace(old, new, 1)


def asr_worker_source():
    # A blob: worker cannot resolve relative imports. Inline its two local dependencies.
    return replace_once(read(ASR_WORKER), "importScripts('core.js', 'vendor/sherpa.js');",
                        read(ASR_CORE) + "\n" + read(ASR_RUNTIME))


def standalone():
    page = read("recorder.html")
    code = "\n".join(read(name) for name in SCRIPTS)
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
    inline = json.dumps(asr_worker_source(), ensure_ascii=False).replace("<", r"\u003c")
    code = replace_once(code, f"chrome.runtime.getURL('{ASR_WORKER}')",
                        "URL.createObjectURL(new Blob([" + inline + "],{type:'text/javascript'}))")
    policy = (
        "default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' data:; "
        "worker-src blob: data:; style-src 'unsafe-inline'; "
        "media-src blob: mediastream:; img-src data:; object-src 'none'; "
        "base-uri 'none'; form-action 'none'"
    )
    icon = base64.b64encode((EXT / "icons/icon32.png").read_bytes()).decode("ascii")
    notices = read(ASR_NOTICES).replace("-->", "-- >")
    page = replace_once(page, "<!doctype html>", "<!doctype html>\n<!--\n" + read("LICENSE") + "\n"
                        + notices + "\n-->")
    page = replace_once(page, '<link rel="stylesheet" href="studio.css">',
                        f'<meta http-equiv="Content-Security-Policy" content="{policy}">\n<style>\n{css}\n</style>')
    page = replace_once(page, 'href="icons/icon32.png"', f'href="data:image/png;base64,{icon}"')
    page = replace_once(page, 'data-i18n="help.firstUse.extension"', 'data-i18n="help.firstUse.standalone"')
    tags = "\n".join(f'<script src="{name}"></script>' for name in SCRIPTS)
    page = replace_once(page, tags, f'<script>\n{code}\n</script>')
    return (page + "\n").encode("utf-8")


def sync(path, data, check):
    if path.is_file() and path.read_bytes() == data:
        return
    if check:
        raise SystemExit(f"{path.relative_to(ROOT)} is out of date. Run python tools/build.py")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def unique_keys(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"Duplicate key: {key}")
        result[key] = value
    return result


def build_locales(check):
    packs = {}
    sources = EXT / "i18n/locales"
    for path in sorted(sources.glob("*.json")):
        try:
            pack = json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique_keys)
        except ValueError as exc:
            raise ValueError(f"{path.name}: {exc}") from exc
        locale = pack["meta"]["locale"]
        if locale != path.stem or not re.fullmatch(r"[a-z]{2,3}(?:-[A-Za-z0-9]+)*", locale):
            raise ValueError(f"{path.name}: invalid or mismatched locale {locale!r}")
        packs[locale] = pack
    if not {"zh-CN", "en"} <= packs.keys():
        raise ValueError("Both zh-CN and en are required")

    # The recorder can change language independently of the Chrome UI.
    files = set()
    for locale, pack in packs.items():
        messages = pack["messages"]
        chrome = {
            "appName": {"message": messages["app.title"]},
            "appDescription": {"message": messages["app.description"]},
            "openRecorder": {"message": messages["app.open"]},
        }
        name = f"_locales/{locale.replace('-', '_')}/messages.json"
        sync(EXT / name, (json.dumps(chrome, ensure_ascii=False, indent=2) + "\n").encode(), check)
        files.add(name)

    # Keep the Chinese source language first. Escape '<' even inside JSON strings
    # because the same script will also appear inline in the standalone HTML.
    ordered = [packs.pop("zh-CN"), packs.pop("en"), *packs.values()]
    data = json.dumps(ordered, ensure_ascii=False, indent=2).replace("<", r"\u003c")
    script = (f"// Generated by tools/build.py from {sources.relative_to(ROOT).as_posix()}/*.json\n"
              f"const localePacks = {data};\n")
    sync(EXT / LOCALE_BUNDLE, script.encode(), check)
    return files


def version_numbers(version):
    if (not isinstance(version, str)
            or not re.fullmatch(r"[0-9]{1,5}(?:\.[0-9]{1,5}){2}", version)
            or version == "0.0.0"
            or any(str(int(n)) != n or int(n) > 65535 for n in version.split("."))):
        raise ValueError(f"Invalid Chrome extension version (expected X.Y.Z): {version!r}")
    return tuple(map(int, version.split(".")))


def display_version(manifest):
    version = manifest["version"]
    version_numbers(version)
    if "version_name" not in manifest:
        return version
    name = manifest["version_name"]
    if not isinstance(name, str) or not re.fullmatch(re.escape(version) + r"-(dev|rc\.[1-9][0-9]*)", name):
        raise ValueError(f"Expected {version}-dev or {version}-rc.N, got {name!r}")
    return name


def build(*, check=False):
    DIST.mkdir(exist_ok=True)
    manifest = json.loads(read("manifest.json"))
    version = display_version(manifest)

    # Keep the unpacked extension usable without running a build at startup.
    page = EXT / "recorder.html"
    html, count = re.subn(r'<span class="version">[^<]*</span>',
                          f'<span class="version">{version}</span>', page.read_text(encoding="utf-8"))
    if count != 1:
        raise ValueError("Expected one version badge in recorder.html")
    sync(page, html.encode("utf-8"), check)
    sync(EXT / "LICENSE", (ROOT / "LICENSE").read_bytes(), check)
    files = {
        "manifest.json", "LICENSE", "launch.js", "recorder.html", *SCRIPTS,
        "pcm-worklet.js", "studio.css", *ASR_FILES, *manifest["icons"].values(), *build_locales(check),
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
    sync(ROOT / "standalone" / single_file.name, single_file.read_bytes(), check)
    for asset in [archive, single_file]:
        print(hashlib.sha256(asset.read_bytes()).hexdigest(), asset.name)
    return version


if __name__ == "__main__":
    build()

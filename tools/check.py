"""Build and check both downloads without rewriting tracked files."""
import argparse
import json
import re
import subprocess
from zipfile import ZipFile

from build import (ASR_FILES, ASR_SCRIPTS, DIST, EXT, I18N_SCRIPTS, ROOT, SCRIPTS,
                   asr_worker_source, build, read, version_numbers)


def i18n_source():
    return "\n".join(read(name) for name in I18N_SCRIPTS)


def check_assets():
    with ZipFile(DIST / "tabrecorder-extension.zip") as archive:
        manifest = json.loads(archive.read("manifest.json"))
        required = {
            manifest["background"]["service_worker"], *manifest["icons"].values(),
            "manifest.json", "recorder.html", *SCRIPTS, *ASR_FILES, "pcm-worklet.js", "studio.css", "LICENSE",
            *(path.relative_to(EXT).as_posix() for path in (EXT / "_locales").glob("*/messages.json")),
        }
        for name in sorted(required):
            if archive.read(name) != (EXT / name).read_bytes():
                raise ValueError(f"Incorrect ZIP entry: {name}")

    for script in sorted(EXT.rglob("*.js")):
        subprocess.run(["node", "--check", script], check=True)
    page = (DIST / "tabrecorder.html").read_text(encoding="utf-8")
    scripts = re.findall(r"<script>(.*?)</script>", page, re.DOTALL)
    if len(scripts) != 1 or "chrome.runtime." in scripts[0] or "<script src=" in page:
        raise ValueError("Expected a single inline script independent of the extension")
    subprocess.run(["node", "--check", "-"], input=scripts[0].encode("utf-8"), check=True)
    if i18n_source() not in scripts[0]:
        raise ValueError("Missing translations in standalone HTML")
    # The embedded worker is a string literal, so checking the page alone misses syntax errors in it.
    worker = asr_worker_source()
    if "importScripts(" in worker or json.dumps(worker, ensure_ascii=False).replace("<", r"\u003c") not in scripts[0]:
        raise ValueError("Expected a self-contained ASR worker in standalone HTML")
    subprocess.run(["node", "--check", "-"], input=worker.encode(), check=True)


def check_locales():
    # Run the same locale selection and formatting code used by both pages.
    tests = (ROOT / "tools/check-i18n.js").read_text(encoding="utf-8")
    code = i18n_source() + "\n" + tests
    subprocess.run(["node", "-"], cwd=EXT, input=code.encode(), check=True)


def check_asr():
    tests = (ROOT / "tools/check-asr.js").read_text(encoding="utf-8")
    code = "\n".join(read(name) for name in ASR_SCRIPTS) + "\n" + tests
    subprocess.run(["node", "-"], cwd=EXT, input=code.encode(), check=True)


def release_notes(text, version, tag=None, channel=None):
    number, _, suffix = version.partition("-")
    actual = suffix.partition(".")[0] or "stable"
    if channel is not None and actual != channel:
        raise ValueError(f"Expected a {channel} build, got {version}")
    if tag is not None and (actual != "stable" or tag != f"v{number}"):
        raise ValueError(f"Tag {tag!r} requires a matching stable build, got {version}")

    sections = re.split(r"^## ", text, flags=re.MULTILINE)
    if len(sections) < 3:
        raise ValueError("Expected an unreleased section and a version section in CHANGELOG.md")
    heading, _, pending = sections[1].partition("\n")
    latest, _, notes = sections[2].partition("\n")
    if heading != "未发布" or not notes.strip():
        raise ValueError("Expected '## 未发布' followed by a version with release notes")
    if actual == "dev":
        if version_numbers(number) <= version_numbers(latest):
            raise ValueError(f"Development version {version} must be newer than {latest}")
    elif latest != number:
        raise ValueError(f"Expected '## {number}' immediately after '## 未发布'")
    if (tag is not None or actual == "rc") and pending.strip():
        raise ValueError("Move pending changes from 未发布 into the version section before release")
    return notes.strip() + "\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tag", help="Validate a release tag and extract its changelog entry")
    parser.add_argument("--channel", choices=("stable", "dev", "rc"), help="Require this kind of build")
    args = parser.parse_args()
    version = build(check=True)
    check_assets()
    check_locales()
    check_asr()
    text = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
    notes = release_notes(text, version, args.tag, args.channel)
    if args.tag is not None:
        (DIST / "release-notes.md").write_text(notes, encoding="utf-8", newline="\n")
    print(f"TabRecorder v{version} checks passed.")

"""Build TabRecorder and verify the unpacked extension, ZIP, tests and release metadata."""
import argparse
import json
import re
import subprocess
import sys
from zipfile import ZipFile

if __package__:
    from . import build as builder
else:
    import build as builder


def check_assets():
    ext = builder.EXT
    manifest = json.loads((ext / "manifest.json").read_text(encoding="utf-8"))
    if manifest["background"]["service_worker"] != "launch.js":
        raise ValueError("Unexpected background service worker")
    locales = {f"_locales/{p.stem.replace('-', '_')}/messages.json"
               for p in (builder.SRC / "i18n/locales").glob("*.json")}
    required = builder.runtime_files(manifest) | locales | {
        "recorder.html", "studio.css", "LICENSE", builder.LOCALE_BUNDLE,
    }
    actual = {path.relative_to(ext).as_posix() for path in ext.rglob("*") if path.is_file()}
    if actual != required:
        raise ValueError(f"Unexpected unpacked contents: {actual ^ required}")
    with ZipFile(builder.ARCHIVE) as archive:
        if sorted(archive.namelist()) != sorted(required):
            raise ValueError(f"Unexpected ZIP contents: {set(archive.namelist()) ^ required}")
        for name in sorted(required):
            if archive.read(name) != (ext / name).read_bytes():
                raise ValueError(f"Incorrect ZIP entry: {name}")
    for script in sorted(ext.rglob("*.js")):
        subprocess.run(["node", "--check", script], check=True)


def check_tests():
    root = builder.ROOT
    subprocess.run([sys.executable, "-m", "unittest", "discover", "-s", "tests"], cwd=root, check=True)
    for test in sorted((root / "tests").glob("check-*.js")):
        args = sorted(builder.PAGE_MODULES) if test.name == "check-i18n.js" else []
        subprocess.run(["node", test, *args], cwd=root, check=True)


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
        if builder.version_numbers(number) <= builder.version_numbers(latest):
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
    version = builder.build()
    check_assets()
    check_tests()
    text = (builder.ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
    notes = release_notes(text, version, args.tag, args.channel)
    if args.tag is not None:
        (builder.DIST / "release-notes.md").write_text(notes, encoding="utf-8", newline="\n")
    print(f"TabRecorder v{version} checks passed.")

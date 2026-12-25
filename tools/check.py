"""Build and check both downloads without rewriting tracked files."""
import argparse
import json
import re
import subprocess
from zipfile import ZipFile

from build import DIST, EXT, ROOT, SCRIPTS, build, read


def check_assets():
    with ZipFile(DIST / "tabrecorder-extension.zip") as archive:
        manifest = json.loads(archive.read("manifest.json"))
        required = {
            manifest["background"]["service_worker"], *manifest["icons"].values(),
            "recorder.html", *SCRIPTS, "pcm-worklet.js", "studio.css", "LICENSE",
            *(path.relative_to(EXT).as_posix() for path in (EXT / "_locales").glob("*/messages.json")),
        }
        for name in sorted(required):
            if archive.read(name) != (EXT / name).read_bytes():
                raise ValueError(f"Incorrect ZIP entry: {name}")

    for script in sorted(EXT.glob("*.js")):
        subprocess.run(["node", "--check", script], check=True)
    page = (DIST / "tabrecorder.html").read_text(encoding="utf-8")
    scripts = re.findall(r"<script>(.*?)</script>", page, re.DOTALL)
    if len(scripts) != 1 or "chrome.runtime." in scripts[0] or "<script src=" in page:
        raise ValueError("Expected a single inline script independent of the extension")
    subprocess.run(["node", "--check", "-"], input=scripts[0].encode("utf-8"), check=True)
    if read("locales.generated.js") not in scripts[0] or read("i18n.js") not in scripts[0]:
        raise ValueError("Missing translations in standalone HTML")


def check_locales():
    # Run the same locale selection and formatting code used by both pages.
    tests = (ROOT / "tools/check-i18n.js").read_text(encoding="utf-8")
    code = "\n".join([read("locales.generated.js"), read("i18n.js"), tests])
    subprocess.run(["node", "-"], cwd=EXT, input=code.encode(), check=True)


def check_changelog(version, tag):
    text = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
    sections = re.split(r"^## ", text, flags=re.MULTILINE)
    if len(sections) < 3:
        raise ValueError("Expected an unreleased section and a version section in CHANGELOG.md")
    heading, _, pending = sections[1].partition("\n")
    latest, _, notes = sections[2].partition("\n")
    if heading != "未发布" or latest != version or not notes.strip():
        raise ValueError(f"Expected '## 未发布' followed by '## {version}' with release notes")
    if tag is not None:
        if tag != f"v{version}":
            raise ValueError(f"Tag {tag!r} does not match manifest version v{version}")
        if pending.strip():
            raise ValueError("Move pending changes from 未发布 into the version section before tagging")
        (DIST / "release-notes.md").write_text(notes.strip() + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tag", help="Validate a release tag and extract its changelog entry")
    args = parser.parse_args()
    version = build(check=True)
    check_assets()
    check_locales()
    check_changelog(version, args.tag)
    print(f"TabRecorder v{version} checks passed.")

"""Check source composition and publication without touching the developer's dist/."""
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from zipfile import ZipFile

from tools import build


class PageTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.src = Path(folder.name).resolve()
        paths = patch.object(build, "SRC", self.src)
        paths.start()
        self.addCleanup(paths.stop)
        self.write("recorder.html", '<main>\n  <!-- include: ui/main.html -->\n</main>\n'
                  '<script type="module" src="recorder.js"></script>\n')
        self.write("ui/main.html", '<span class="version">{{version}}</span>\n<!-- include: asr/live.html -->')

    def write(self, name, text):
        path = self.src / name
        path.parent.mkdir(exist_ok=True)
        path.write_text(text, encoding="utf-8")

    def test_nested_includes_from_source_root(self):
        self.write("asr/live.html", '<label for="mic">麦克风</label>\n<input id="mic">')
        page = build.build_page("1.0.0-dev").decode()
        self.assertIn('<span class="version">1.0.0-dev</span>', page)
        self.assertIn('\n  <label for="mic">麦克风</label>\n  <input id="mic">', page)
        self.assertNotIn("include:", page)

    def test_invalid_includes(self):
        with self.assertRaisesRegex(ValueError, "Missing source file: src/asr/live.html"):
            build.build_page("1.0.0")
        for content, error in [
            ("<!-- include: ui/main.html -->", "Circular HTML include"),
            ("<!-- include: ../outside.html -->", "Invalid source path"),
            ("<!-- include: script.js -->", "invalid HTML include"),
            ("<p><!-- include: nested.html --></p>", "invalid HTML include"),
        ]:
            with self.subTest(content=content):
                self.write("asr/live.html", content)
                with self.assertRaisesRegex(ValueError, error):
                    build.build_page("1.0.0")

    def test_invalid_assembled_page(self):
        for content, error in [
            ('<input id="mic"><button id="mic"></button>', "duplicate HTML id"),
            ('<input aria-describedby="tip">', "Unknown HTML ids: tip"),
            ('<button popovertarget="lost"></button>', "Unknown HTML ids: lost"),
            ('<script src="extra.js"></script>', "one recorder module entry"),
            ("{{version}}", "Expected one"),
        ]:
            with self.subTest(content=content):
                self.write("asr/live.html", content)
                with self.assertRaisesRegex(ValueError, error):
                    build.build_page("1.0.0")


class PublishTests(unittest.TestCase):
    def test_temporary_windows_zip_lock(self):
        lock = PermissionError("ZIP in use")
        lock.winerror = 5
        with patch.object(Path, "replace", side_effect=[lock, None]) as replace, patch("time.sleep"):
            build.replace_archive(Path("pending.zip"))
        self.assertEqual(replace.call_count, 2)

    def test_repeatable_clean_build_and_rollback(self):
        with TemporaryDirectory() as folder, redirect_stdout(StringIO()):
            dist = Path(folder).resolve()
            ext, archive = dist / "extension", dist / "bundle.zip"
            note = dist / "keep.txt"
            note.write_bytes(b"unrelated")
            files = {"recorder.html": b"main", "ui/help.js": b"help"}
            with patch.multiple(build, DIST=dist, EXT=ext, ARCHIVE=archive):
                build.publish(files)
                first = archive.read_bytes()
                (ext / "obsolete.js").touch()
                build.publish(dict(reversed(list(files.items()))))
                self.assertEqual(archive.read_bytes(), first)
                self.assertFalse((ext / "obsolete.js").exists())
                with ZipFile(archive) as package:
                    self.assertEqual({key: package.read(key) for key in package.namelist()}, files)
                with patch.object(Path, "replace", side_effect=PermissionError("busy")):
                    with self.assertRaises(PermissionError):
                        build.publish({"recorder.html": b"new"})
                self.assertEqual(archive.read_bytes(), first)
                self.assertEqual({key: (ext / key).read_bytes() for key in files}, files)
                self.assertEqual(note.read_bytes(), b"unrelated")
                self.assertEqual(set(dist.iterdir()), {note, ext, archive})

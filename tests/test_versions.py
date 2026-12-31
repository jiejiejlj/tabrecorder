"""Version transitions used by dev, release candidates, stable builds and hotfixes."""
import unittest

from tools.build import display_version
from tools.check import release_notes


class VersionTests(unittest.TestCase):
    def test_display_version(self):
        manifest = {"version": "0.3.0"}
        self.assertEqual(display_version(manifest), "0.3.0")
        for suffix in ("-dev", "-rc.1", "-rc.12"):
            name = "0.3.0" + suffix
            self.assertEqual(display_version(dict(manifest, version_name=name)), name)

    def test_bad_versions(self):
        for number in ("0.0.0", "0.03.0", "0.3.0-dev", "0.3.65536", "0.3", None):
            with self.subTest(number=number), self.assertRaises(ValueError):
                display_version({"version": number})
        for name in ("0.3.0", "0.2.0-dev", "0.3.0-rc.0", "0.3.0-rc.01", "0.3.0-beta", "", None):
            with self.subTest(name=name), self.assertRaises(ValueError):
                display_version({"version": "0.3.0", "version_name": name})

    def test_development(self):
        log = "## 未发布\n\n- Feature\n\n## 0.9.1\n\n- Hotfix\n"
        release_notes(log, "0.10.0-dev", channel="dev")
        for version in ("0.9.1-dev", "0.8.0-dev", "0.9.1", "0.10.0-rc.1"):
            with self.subTest(version=version), self.assertRaises(ValueError):
                release_notes(log, version, channel="dev")

    def test_promote_candidate(self):
        log = "## 未发布\n\n## 0.3.0\n\n- Feature\n\n## 0.2.0\n\n- Previous\n"
        release_notes(log, "0.3.0-rc.1", channel="rc")
        self.assertEqual(release_notes(log, "0.3.0", "v0.3.0", "stable"), "- Feature\n")
        for version in ("0.3.0-rc.1", "0.4.0-dev"):
            with self.subTest(version=version), self.assertRaises(ValueError):
                release_notes(log, version, channel="stable")
            for tag in ("v0.3.0", "v" + version):
                with self.subTest(version=version, tag=tag), self.assertRaises(ValueError):
                    release_notes(log, version, tag)
        with self.assertRaises(ValueError):
            release_notes(log, "0.3.0", "v0.3.1")
        with self.assertRaises(ValueError):
            release_notes(log, "0.3.1", "v0.3.1")
        with self.assertRaises(ValueError):
            release_notes(log.replace("未发布", "未发布\n- Pending"), "0.3.0", "v0.3.0")

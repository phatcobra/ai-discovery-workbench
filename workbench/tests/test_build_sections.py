"""Check dashboard assembly and preview selection without generating any files."""
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import build_search as builder

SHELL = "<title>Find different solutions</title><body class='onGuide'>example</body>"


class DashboardAssembly(unittest.TestCase):
    def test_data_markers_must_be_unique(self):
        for markup in ("no marker", "/*slot*/ and /*slot*/"):
            with self.subTest(markup=markup), self.assertRaises(ValueError):
                builder.replace_slot(markup, "/*slot*/", "content")
        self.assertEqual(builder.replace_slot("x/*slot*/y", "/*slot*/", "a"), "xay")

    def test_all_previews_open_the_requested_section(self):
        names = set()
        for filename, title, section in builder.PREVIEWS:
            with self.subTest(filename=filename):
                self.assertNotIn(filename, names)
                names.add(filename)
                page = builder.preview(SHELL, title, section)
                self.assertIn(f"<title>{title}</title>", page)
                if section is None:
                    self.assertEqual(page, SHELL)
                else:
                    self.assertIn(f" data-start-{section}>", page)
                    self.assertEqual(page.count("data-start-"), 1)
        self.assertEqual(len(names), 39)
        with self.assertRaisesRegex(ValueError, "Search controls"):
            builder.preview("missing controls", "Example", "example")

    def test_single_preview_never_writes_other_pages_or_prompts(self):
        name = "When-rules-disagree.html"
        with patch.object(Path, "mkdir"), patch.object(Path, "write_text", autospec=True) as write:
            builder.write_previews(SHELL, name)
        write.assert_called_once_with(
            builder.ROOT.parent / "outputs" / name,
            "<title>Can a different plan work?</title><body class='onGuide' data-start-rules>example</body>",
            encoding="utf-8",
        )


if __name__ == "__main__":
    unittest.main()

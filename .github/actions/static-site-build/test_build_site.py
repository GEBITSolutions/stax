"""Regression checks for Zensical config overrides and output paths.

Run: python3 -m unittest discover -s .github/actions/static-site-build -p 'test_*.py'
"""

import os
from pathlib import Path
import subprocess
import sys
import tempfile
import tomllib
import unittest

from build_site import zensical_config


TRICKY = '''\
[project]
"site_name" = "Docs \\"quoted\\" \\u00e9 \\U0001F600"
site_description = """
[not a table]
site_dir = "inside a string"
"""
'site_url' = 'https://old.example.com/'
"site_dir" = 'old/site'
extra_css = ["a.css", 'b\\c.css']
control = "tab\\tdel\\u007f"

[project.theme]
features = ["navigation.tabs"]
palette = [{ scheme = "default" }, { scheme = "slate" }]

[[project.nav]]
Home = "index.md"

[other]
released = 1979-05-27T07:32:00-08:00
day = 1979-05-27
time = 07:32:00
ratio = 1e-3
infinite = inf
count = 3
on = true
'''


class ZensicalConfigTests(unittest.TestCase):
    def test_overrides_quoted_keys_and_keeps_every_other_value(self):
        with tempfile.TemporaryDirectory() as directory:
            original = Path(directory) / 'zensical.toml'
            original.write_text(TRICKY, encoding='utf-8')
            expected = tomllib.loads(TRICKY)
            expected['project']['site_dir'] = 'build/site'
            expected['project']['site_url'] = 'https://docs.example.com/'

            result = zensical_config(original, Path(directory) / 'build' / 'site', 'https://docs.example.com/')

            self.assertEqual(tomllib.loads(result), expected)

    def test_without_site_url_keeps_the_configured_url(self):
        with tempfile.TemporaryDirectory() as directory:
            original = Path(directory) / 'zensical.toml'
            original.write_text(TRICKY, encoding='utf-8')

            result = tomllib.loads(zensical_config(original, Path(directory) / 'site', ''))

            self.assertEqual(result['project']['site_url'], 'https://old.example.com/')
            self.assertEqual(result['project']['site_dir'], 'site')

    def test_missing_project_table_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            original = Path(directory) / 'zensical.toml'
            original.write_text('site_name = "x"\n', encoding='utf-8')
            with self.assertRaises(ValueError):
                zensical_config(original, Path(directory) / 'site', '')


class ZensicalOutputTests(unittest.TestCase):
    def test_resolved_ancestor_cannot_be_published(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / 'source_repo'
            (source / 'website' / 'docs').mkdir(parents=True)
            (source / 'publish').symlink_to('website', target_is_directory=True)
            github_output = root / 'github-output'
            result = subprocess.run(
                [sys.executable, str(Path(__file__).with_name('build_site.py').resolve())],
                cwd=root, capture_output=True, text=True,
                env={
                    **os.environ,
                    'SOURCE_TYPE': 'zensical',
                    'DOCS_RELATIVE_PATH': 'website/docs',
                    'APP_LOCATION': 'publish',
                    'DOCS_VERSION': '',
                    'PUBLISH_VERSION': 'false',
                    'GITHUB_OUTPUT': str(github_output),
                },
            )

            self.assertEqual(result.returncode, 1)
            self.assertIn('Zensical app-location must not be an ancestor of docs-path', result.stderr)
            self.assertFalse(github_output.exists())


if __name__ == '__main__':
    unittest.main()

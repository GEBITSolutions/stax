"""Build a site in source_repo/ without changing its checked-in configuration.

Run locally from a directory containing source_repo/ with SOURCE_TYPE,
DOCS_RELATIVE_PATH, APP_LOCATION, and INPUT_SITE_URL environment variables.
Zensical app-location may be inside or separate from docs-path, but must not contain it.
GITHUB_OUTPUT is optional outside GitHub Actions.
"""

import json
import os
from pathlib import Path, PurePosixPath
import shutil
import subprocess
import sys
import tempfile
import tomllib


MKDOCS_BUILD = """\
import mkdocs.commands.build
import mkdocs.config
import os
import sys

config = mkdocs.config.load_config(
    config_file=sys.argv[1],
    site_dir=sys.argv[2],
    site_url=os.environ.get('INPUT_SITE_URL') or None,
)
mkdocs.commands.build.build(config)
"""


def relative_path(value: str, name: str) -> Path:
    path = PurePosixPath(value)
    if not value or path.is_absolute() or any(part == '..' for part in path.parts):
        raise ValueError(f"{name} must be a non-empty relative path without '..': {value!r}")
    if any(char in value for char in ('\\', '\n', '\r', '\0')):
        raise ValueError(f"{name} contains an invalid character: {value!r}")
    return Path(*path.parts)


def inside_source(path: Path, source: Path, name: str) -> Path:
    resolved = path.resolve()
    if not resolved.is_relative_to(source):
        raise ValueError(f"{name} escapes source_repo: {path}")
    return resolved


def required_file(path: Path, source: Path) -> Path:
    inside_source(path, source, str(path))
    if not path.is_file():
        raise ValueError(f"Required file not found: {path}")
    return path


def toml_value(value: object) -> str:
    """Serialize a tomllib value as one-line TOML; tables become inline tables."""
    if isinstance(value, bool):
        return 'true' if value else 'false'
    if isinstance(value, (int, float)):
        return repr(value)
    if isinstance(value, str):
        # JSON escapes quotes, backslashes and U+0000-U+001F like TOML; TOML also forbids a raw U+007F.
        return json.dumps(value, ensure_ascii=False).replace('\x7f', '\\u007f')
    if isinstance(value, list):
        return '[' + ', '.join(toml_value(item) for item in value) + ']'
    if isinstance(value, dict):
        return '{' + ', '.join(f'{toml_value(key)} = {toml_value(item)}' for key, item in value.items()) + '}'
    return value.isoformat()  # date, time, datetime


def zensical_config(original: Path, site_dir: Path, site_url: str) -> str:
    """Return zensical.toml with project.site_dir (and site_url) overridden.

    The result is written as a temporary peer of zensical.toml: Zensical resolves
    relative docs/theme paths from the config directory and has no CLI flags for
    these settings. Re-serializing the parsed document keeps every other value intact.
    """
    parsed = tomllib.loads(original.read_text(encoding='utf-8'))
    project = parsed.get('project')
    if not isinstance(project, dict):
        raise ValueError(f"Missing [project] in {original}")
    project['site_dir'] = os.path.relpath(site_dir, original.parent)
    if site_url:
        project['site_url'] = site_url
    return ''.join(f'{toml_value(key)} = {toml_value(value)}\n' for key, value in parsed.items())


def build_mkdocs(project: Path, source: Path, output: Path, site_url: str) -> None:
    configs = [project / 'mkdocs.yml', project / 'mkdocs.yaml']
    config = next((path for path in configs if path.is_file()), None)
    if config is None:
        raise ValueError(f"No MkDocs config found (mkdocs.yml or mkdocs.yaml) in {project}")
    required_file(config, source)
    requirements = required_file(project / 'requirements.txt', source)
    with tempfile.TemporaryDirectory(prefix='stax-mkdocs-') as temporary:
        python = Path(temporary) / 'venv' / 'bin' / 'python'
        subprocess.run(['uv', 'venv', '--python', sys.executable, str(python.parent.parent)], check=True)
        subprocess.run(['uv', 'pip', 'install', '--python', str(python), '-r', str(requirements)], check=True)
        env = os.environ.copy()
        if site_url:
            env['SITE_URL'] = site_url
        subprocess.run([str(python), '-c', MKDOCS_BUILD, str(config), str(output)], env=env, check=True)


def build_zensical(project: Path, source: Path, output: Path, site_url: str) -> None:
    original = required_file(project / 'zensical.toml', source)
    required_file(project / 'pyproject.toml', source)
    required_file(project / 'uv.lock', source)
    with (tempfile.TemporaryDirectory(prefix='stax-zensical-') as temporary,
          tempfile.TemporaryDirectory(prefix='.stax-site-', dir=project) as staged):
        # Zensical refuses a site_dir outside its project: build beside the config, then copy out.
        target = output if output.is_relative_to(project) else Path(staged)
        override = zensical_config(original, target, site_url)
        env = os.environ.copy()
        env['UV_PROJECT_ENVIRONMENT'] = str(Path(temporary) / 'venv')
        # Keep the config beside the original so relative paths retain their meaning.
        with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', prefix='.stax-zensical-', suffix='.toml', dir=project, delete=False) as file:
            config = Path(file.name)
            file.write(override)
        try:
            subprocess.run(['uv', 'sync', '--locked', '--project', str(project)], env=env, check=True)
            subprocess.run(['uv', 'run', '--locked', '--project', str(project), 'zensical', 'build', '--config-file', str(config)], cwd=project, env=env, check=True)
        finally:
            config.unlink()
        if target != output:
            shutil.copytree(target, output, dirs_exist_ok=True)


def main() -> None:
    source_type = os.environ.get('SOURCE_TYPE', 'mkdocs')
    if source_type not in {'mkdocs', 'zensical', 'prebuilt'}:
        raise ValueError(f"Unsupported source-type: {source_type!r}; expected mkdocs, zensical, or prebuilt")
    source = (Path.cwd() / 'source_repo').resolve(strict=True)
    if not source.is_dir():
        raise ValueError('source_repo must be a directory')
    docs_relative = relative_path(os.environ.get('DOCS_RELATIVE_PATH', 'docs'), 'docs-path')
    app_location = os.environ.get('APP_LOCATION', '')
    site_relative = relative_path(app_location, 'app-location') if app_location else docs_relative / 'site'
    project = inside_source(source / docs_relative, source, 'docs-path')
    output = inside_source(source / site_relative, source, 'app-location')
    if output == source or output == project:
        raise ValueError('Site output must be a separate directory inside source_repo')
    if source_type != 'prebuilt' and not project.is_dir():
        raise ValueError(f"Documentation project directory not found: {project}")
    site_url = os.environ.get('INPUT_SITE_URL', '')
    version = os.environ.get('DOCS_VERSION', '')
    publish = os.environ.get('PUBLISH_VERSION', 'false')
    if publish not in {'true', 'false'}:
        raise ValueError(f"publish-version must be 'true' or 'false': {publish!r}")
    if (version or publish == 'true') and source_type != 'zensical':
        raise ValueError('docs-version and publish-version require a Zensical source')
    if publish == 'true' and not version:
        raise ValueError('publish-version requires docs-version')
    if source_type == 'mkdocs':
        build_mkdocs(project, source, output, site_url)
    elif source_type == 'zensical':
        if project.is_relative_to(output):
            raise ValueError('Zensical app-location must not be an ancestor of docs-path')
        if version:
            from versioned_site import build_versioned
            build_versioned(project, source, output, site_url, version, publish == 'true')
        else:
            build_zensical(project, source, output, site_url)
    if not output.is_dir() or not inside_source(output, source, 'site directory').is_dir():
        raise ValueError(f"Site directory not found: {output}")
    result = f"source_repo/{site_relative.as_posix()}"
    print(f"Site directory: {result}")
    if github_output := os.environ.get('GITHUB_OUTPUT'):
        with open(github_output, 'a', encoding='utf-8') as file:
            file.write(f"site-dir={result}\n")


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, subprocess.CalledProcessError, tomllib.TOMLDecodeError) as error:
        print(f"::error::{error}", file=sys.stderr)
        sys.exit(1)

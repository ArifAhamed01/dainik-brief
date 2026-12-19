#!/usr/bin/env python3
"""Validate data.js before committing auto-updated news data.
Uses only Python standard library and Node.js (`node --check`).
"""

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DATA_FILE = ROOT_DIR / "data.js"
MIN_SIZE_BYTES = 500
MIN_NEWS_TITLES = 10


def _fail(message: str) -> None:
    print(f"[FAIL] {message}", file=sys.stderr)
    sys.exit(1)


def _extract_json_block(raw: str, var_name: str):
    pattern = rf"window\.{re.escape(var_name)}\s*=\s*([{{\[].*?);\s*(?=window\.|\Z)"
    match = re.search(pattern, raw, flags=re.S)
    if not match:
        return None
    return json.loads(match.group(1))


def _is_js_url(value: str) -> bool:
    normalized = re.sub(r"[\s\x00-\x1f]+", "", value or "").lower()
    return normalized.startswith("javascript:")


def validate_data(data_path: Path = DEFAULT_DATA_FILE) -> None:
    if not data_path.is_file():
        _fail(f"{data_path.name} does not exist at {data_path}")

    size_bytes = data_path.stat().st_size
    if size_bytes < MIN_SIZE_BYTES:
        _fail(f"{data_path.name} is too small ({size_bytes} bytes < {MIN_SIZE_BYTES} bytes)")

    result = subprocess.run(
        ["node", "--check", str(data_path)],
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        err = (result.stderr or result.stdout).strip()
        _fail(f"Syntax check failed (`node --check {data_path.name}`): {err}")

    raw = data_path.read_text(encoding="utf-8")

    # Reject any javascript: URLs in raw text or parsed URL fields
    if re.search(r'(?i)(?:["\']|href\s*=)\s*javascript\s*:', raw):
        _fail("Found disallowed `javascript:` URL in data.js")

    try:
        category_news = _extract_json_block(raw, "CATEGORY_NEWS")
    except json.JSONDecodeError as exc:
        _fail(f"Failed to parse window.CATEGORY_NEWS JSON: {exc}")

    if not isinstance(category_news, dict):
        _fail("window.CATEGORY_NEWS is missing or not an object")

    titles = []
    for category, items in category_news.items():
        if not isinstance(items, list):
            _fail(f"Category {category!r} is not a list")
        for item in items:
            if not isinstance(item, dict):
                continue
            url = item.get("url", "")
            if isinstance(url, str) and _is_js_url(url):
                _fail(f"Disallowed `javascript:` URL in category {category!r}: {url!r}")
            title = (item.get("title") or "").strip()
            if title:
                titles.append(title)

    # Also check GitHub repo fallback URLs if present
    try:
        repos = _extract_json_block(raw, "FALLBACK_GITHUB_REPOS")
    except json.JSONDecodeError as exc:
        _fail(f"Failed to parse window.FALLBACK_GITHUB_REPOS JSON: {exc}")
    if isinstance(repos, list):
        for repo in repos:
            if isinstance(repo, dict):
                url = repo.get("url", "")
                if isinstance(url, str) and _is_js_url(url):
                    _fail(f"Disallowed `javascript:` URL in FALLBACK_GITHUB_REPOS: {url!r}")

    if len(titles) < MIN_NEWS_TITLES:
        _fail(f"Found only {len(titles)} news titles (minimum required: {MIN_NEWS_TITLES})")

    unique_titles = {t.lower() for t in titles}
    duplicate_count = len(titles) - len(unique_titles)

    print(
        f"[OK] {data_path.name} valid: {size_bytes} bytes, "
        f"{len(category_news)} categories, {len(titles)} news titles, "
        f"{duplicate_count} duplicate title(s), no javascript: URLs."
    )


if __name__ == "__main__":
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_DATA_FILE
    validate_data(target)

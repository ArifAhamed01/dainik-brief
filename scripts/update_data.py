#!/usr/bin/env python3
"""Fetch latest RSS news & trending GitHub AI repositories and update data.js.
Uses only Python standard library so no pip installs are required.
"""

import datetime
import email.utils
import html
import http.client
import json
import os
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

from validate_data import _extract_json_block

USER_AGENT = "DainikBriefBot/1.0 (+https://github.com/ArifAhamed01/dainik-brief)"
DATA_FILE = "data.js"

FEEDS = {
    "বাংলাদেশ": [
        ("BBC বাংলা", "local", "https://feeds.bbci.co.uk/bengali/rss.xml"),
        ("প্রথম আলো", "local", "https://www.prothomalo.com/stories.rss"),  # Daily Star frontpage feed stopped in 2022
        ("ঢাকা পোস্ট", "local", "https://www.dhakapost.com/rss/rss.xml"),
    ],
    "আন্তর্জাতিক": [
        ("BBC World", "world", "https://feeds.bbci.co.uk/news/world/rss.xml"),
        ("Al Jazeera", "world", "https://www.aljazeera.com/xml/rss/all.xml"),
    ],
    "অর্থনীতি": [
        ("BBC Business", "world", "https://feeds.bbci.co.uk/news/business/rss.xml"),
        ("The Daily Star", "local", "https://www.thedailystar.net/business/rss.xml"),
    ],
    "খেলাধুলা": [
        ("BBC Sport", "world", "https://feeds.bbci.co.uk/sport/rss.xml"),
        ("The Daily Star", "local", "https://www.thedailystar.net/sports/rss.xml"),
    ],
    "প্রযুক্তি ও এআই": [
        ("TechCrunch AI", "world", "https://techcrunch.com/category/artificial-intelligence/feed/"),
        ("The Verge", "world", "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml"),
    ],
}

BN_DIGITS = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")
BN_MONTHS = {
    1: "জানুয়ারি", 2: "ফেব্রুয়ারি", 3: "মার্চ", 4: "এপ্রিল",
    5: "মে", 6: "জুন", 7: "জুলাই", 8: "আগস্ট",
    9: "সেপ্টেম্বর", 10: "অক্টোবর", 11: "নভেম্বর", 12: "ডিসেম্বর",
}


def strip_html(text: str, limit: int | None = 160) -> str:
    cleaned = re.sub(r"<[^>]+>", " ", text or "")
    cleaned = html.unescape(cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned[:limit]


def fetch_url(url: str, headers=None, timeout: int = 12) -> bytes:
    req = urllib.request.Request(url, headers=headers or {"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def published_bn(node) -> str:
    """The day the feed says it was published, in Dhaka. Blank when the feed gives no usable date."""
    raw = (node.findtext("pubDate") or node.findtext("{http://www.w3.org/2005/Atom}published") or "").strip()
    try:
        when = email.utils.parsedate_to_datetime(raw)
    except ValueError:
        try:
            when = datetime.datetime.fromisoformat(raw)  # Dhaka Post and The Verge
        except ValueError:
            return ""
    when = when.astimezone(datetime.timezone(datetime.timedelta(hours=6)))
    return f"{str(when.day).translate(BN_DIGITS)} {BN_MONTHS[when.month]}"


def parse_rss(xml_bytes: bytes, source: str, scope: str, limit: int = 6):
    items = []
    root = ET.fromstring(xml_bytes)

    nodes = root.findall(".//item")
    if not nodes:
        nodes = root.findall(".//{http://www.w3.org/2005/Atom}entry")

    for node in nodes:
        title_el = node.find("title")
        if title_el is None:
            title_el = node.find("{http://www.w3.org/2005/Atom}title")
        link_el = node.find("link")
        if link_el is None:
            link_el = node.find("{http://www.w3.org/2005/Atom}link")
        desc_el = node.find("description")
        if desc_el is None:
            desc_el = node.find("{http://www.w3.org/2005/Atom}summary")

        title = strip_html("".join(title_el.itertext()) if title_el is not None else "")
        link = ""
        if link_el is not None:
            link = (link_el.text or link_el.attrib.get("href") or "").strip()
        summary = strip_html(desc_el.text if desc_el is not None else "")

        if not title or not link.startswith(("https://", "http://")):
            continue

        items.append({
            "scope": scope,
            "source": source,
            "time": published_bn(node),
            "title": title,
            "summary": summary,
            "url": link,
        })
        if len(items) >= limit:
            break
    return items


def is_organic(repo) -> bool:
    """Copycat repos with bought stars have almost no forks."""
    stars = repo.get("stargazers_count", 0)
    # shortcut: 5% fork ratio, also drops a few real repos; tune if the list gets short
    return stars < 50 or repo.get("forks_count", 0) * 20 >= stars


def fetch_github_trending():
    since = (datetime.date.today() - datetime.timedelta(days=30)).isoformat()
    url = f"https://api.github.com/search/repositories?q=topic:ai+created:>{since}&sort=stars&order=desc&per_page=30"
    headers = {"User-Agent": USER_AGENT, "Accept": "application/vnd.github+json"}
    token = os.environ.get("GITHUB_TOKEN")
    if token:
        headers["Authorization"] = f"Bearer {token}"

    data = json.loads(fetch_url(url, headers=headers).decode("utf-8"))
    repos = []
    for r in [r for r in data.get("items", []) if is_organic(r)][:10]:
        stars = r.get("stargazers_count", 0)
        stars_str = f"{stars / 1000:.1f}k" if stars >= 1000 else str(stars)
        repos.append({
            "name": r.get("full_name", ""),
            "lang": r.get("language") or "Code",
            "stars": stars_str,
            "desc": (r.get("description") or "ট্রেন্ডিং ওপেন-সোর্স AI প্রজেক্ট।")[:140],
            "url": r.get("html_url", "https://github.com/trending"),
        })
    return repos


def main():
    existing = Path(DATA_FILE).read_text(encoding="utf-8")
    old_news = _extract_json_block(existing, "CATEGORY_NEWS") or {}
    fetched = 0
    category_news = {}
    for category, sources in FEEDS.items():
        collected = []
        seen_titles = set()
        for source_name, scope, url in sources:
            try:
                xml_bytes = fetch_url(url)
                parsed = parse_rss(xml_bytes, source_name, scope, limit=6)
                for item in parsed:
                    key = item["title"].lower()
                    if key not in seen_titles:
                        seen_titles.add(key)
                        collected.append(item)
            except (OSError, http.client.HTTPException, ET.ParseError) as exc:
                print(f"[WARN] Failed feed {source_name} ({url}): {exc}")
        if collected:
            # Interleave by position so every source gets a share of the 12 slots.
            seen_per_source = {}
            for item in collected:
                item["_rank"] = seen_per_source[item["source"]] = seen_per_source.get(item["source"], -1) + 1
            collected.sort(key=lambda x: x.pop("_rank"))
            category_news[category] = collected[:12]
            fetched += 1
        elif category in old_news:
            print(f"[WARN] No fresh news for {category}; keeping the previous items.")
            category_news[category] = old_news[category]

    if fetched < 3:
        sys.exit("[FAIL] Too few categories fetched; keeping existing data.js unchanged.")

    try:
        repos = fetch_github_trending()
    except Exception as exc:
        print(f"[WARN] Failed GitHub trending fetch: {exc}")
        repos = []

    updated_utc = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    out = [
        f"// Auto-updated by GitHub Actions on {updated_utc}",
        "",
        f"window.CATEGORY_NEWS = {json.dumps(category_news, ensure_ascii=False, indent=2)};",
        "",
    ]
    if repos:
        out.append(f"window.FALLBACK_GITHUB_REPOS = {json.dumps(repos, ensure_ascii=False, indent=2)};")
        out.append("")
    else:
        gh_match = re.search(r"(window\.FALLBACK_GITHUB_REPOS\s*=\s*\[.*?\];)", existing, flags=re.S)
        if gh_match:
            out.append(gh_match.group(1))
            out.append("")

    with open(DATA_FILE, "w", encoding="utf-8") as f:
        f.write("\n".join(out))
    print(f"[OK] Updated {DATA_FILE} with {sum(len(v) for v in category_news.values())} news items and {len(repos)} repos.")


if __name__ == "__main__":
    main()

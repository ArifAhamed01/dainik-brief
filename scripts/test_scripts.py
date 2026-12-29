#!/usr/bin/env python3
"""Run: python3 scripts/test_scripts.py"""

import datetime
import http.client
import json
import os
import subprocess
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

import daily_brief
import update_data
from validate_data import _extract_json_block, validate_data

RSS = b"<rss><channel>" + b"".join(
    b"<item><title>new %d</title><link>https://e.x/%d</link></item>" % (n, n) for n in range(6)) + b"</channel></rss>"
OLD = 'window.CATEGORY_NEWS = {"বাংলাদেশ": [{"title": "old"}]};\n\nwindow.FALLBACK_GITHUB_REPOS = [{"name": "old/repo"}];\n'
SINCE = datetime.datetime(2026, 12, 26, tzinfo=datetime.timezone.utc)
BN = "এটা খুব কাজের জিনিস"


class UpdateDataTest(unittest.TestCase):
    def run_main(self, fetch):
        cwd = os.getcwd()
        self.addCleanup(os.chdir, cwd)
        os.chdir(tempfile.mkdtemp())
        Path("data.js").write_text(OLD, encoding="utf-8")
        with mock.patch.object(update_data, "fetch_url", fetch):
            update_data.main()
        return _extract_json_block(Path("data.js").read_text(encoding="utf-8"), "CATEGORY_NEWS")

    def test_one_broken_feed_does_not_stop_the_rest(self):
        def fetch(url, **_):
            if "aljazeera" in url:
                raise http.client.IncompleteRead(b"x")
            if "bbci.co.uk/news/world" in url:
                raise ConnectionResetError
            return b'{"items": []}' if "api.github" in url else RSS
        news = self.run_main(fetch)
        self.assertEqual(news["বাংলাদেশ"][0]["title"], "new 0")
        self.assertNotIn("আন্তর্জাতিক", news)

    def test_empty_category_keeps_old_news(self):
        def fetch(url, **_):
            if any(host in url for host in ("bengali", "prothomalo", "dhakapost")):
                raise urllib.error.URLError("down")
            return b'{"items": []}' if "api.github" in url else RSS
        self.assertEqual(self.run_main(fetch)["বাংলাদেশ"], [{"title": "old"}])

    def test_all_feeds_down_fails_and_keeps_file(self):
        with self.assertRaises(SystemExit) as caught:
            self.run_main(mock.Mock(side_effect=urllib.error.URLError("down")))
        self.assertTrue(caught.exception.code)
        self.assertEqual(Path("data.js").read_text(encoding="utf-8"), OLD)

    def test_news_shows_its_own_publish_day_in_dhaka(self):
        def day(tag):
            item = f"<item><title>t</title><link>https://e.x/</link>{tag}</item>"
            return update_data.parse_rss(f"<rss><channel>{item}</channel></rss>".encode(), "S", "world")[0]["time"]
        self.assertEqual(day("<pubDate>Wed, 23 Dec 2026 20:00:00 GMT</pubDate>"), "২৪ ডিসেম্বর")
        self.assertEqual(day("<pubDate>Sat, 26 Dec 26 23:30:00 +0600\n</pubDate>"), "২৬ ডিসেম্বর")  # The Daily Star
        self.assertEqual(day("<pubDate>2026-12-27T06:21:46+06:00</pubDate>"), "২৭ ডিসেম্বর")  # Dhaka Post
        self.assertEqual(day(""), "")
        self.assertEqual(day("<pubDate>soon</pubDate>"), "")
        atom = b"""<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>t</title><link href="https://e.x/"/>
            <updated>2026-12-26T00:00:00Z</updated><published>2026-12-24T13:00:00-05:00</published></entry></feed>"""
        self.assertEqual(update_data.parse_rss(atom, "S", "world")[0]["time"], "২৫ ডিসেম্বর")

    def test_summary_ends_on_a_whole_word_and_falls_back_to_the_article(self):
        def summary(tags):
            feed = f"""<rss xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><item><title>t</title>
                <link>https://e.x/</link>{tags}</item></channel></rss>"""
            return update_data.parse_rss(feed.encode(), "S", "local")[0]["summary"]
        cut = summary(f"<description>{'নিষিদ্ধ ' * 40}</description>")
        self.assertLessEqual(len(cut), 160)
        self.assertEqual(set(cut.rstrip("…").split()), {"নিষিদ্ধ"})
        body = "<content:encoded>&lt;p&gt;মূল লেখা&lt;/p&gt;</content:encoded>"
        self.assertEqual(summary("<description> </description>" + body), "মূল লেখা")
        self.assertEqual(summary("<description>ছোট</description>" + body), "ছোট")

    def test_github_down_keeps_the_whole_old_repo_list(self):
        old = [{"name": "a", "desc": "use a[0]; fast"}, {"name": "b"}]
        def fetch(url, **_):
            if "api.github" in url:
                raise urllib.error.URLError("down")
            return RSS
        with mock.patch(f"{__name__}.OLD", OLD.split("window.FALLBACK")[0]
                        + f"window.FALLBACK_GITHUB_REPOS = {json.dumps(old)};\n"):
            self.run_main(fetch)
        self.assertEqual(_extract_json_block(Path("data.js").read_text(encoding="utf-8"), "FALLBACK_GITHUB_REPOS"), old)

    def test_only_links_are_checked_for_javascript(self):
        def check(title, url):
            news = {"c": [{"title": f"{title} {n}", "url": url, "summary": "x" * 50} for n in range(10)]}
            path = Path(tempfile.mkdtemp()) / "data.js"
            path.write_text(f"window.CATEGORY_NEWS = {json.dumps(news)};\n", encoding="utf-8")
            validate_data(path)
        check("JavaScript: 30 years on", "https://e.x/")
        with self.assertRaises(SystemExit):
            check("News", " JavaScript:alert(1)")

    def test_copycat_repos_are_dropped(self):
        self.assertFalse(update_data.is_organic({"stargazers_count": 734, "forks_count": 4}))
        self.assertTrue(update_data.is_organic({"stargazers_count": 1030, "forks_count": 88}))


class DailyBriefTest(unittest.TestCase):
    def collect(self, reader, seen, dated=False, today="2026-12-27", published=()):
        with mock.patch.object(daily_brief, "robots_allows", return_value=True), \
                mock.patch.object(daily_brief, "fetch_url", return_value=b""):
            return daily_brief.collect([("Site", "https://s.x/", reader, dated)], SINCE, today, published, seen)

    def test_robots_disallow_means_no_page_request(self):
        fetch = mock.Mock(return_value=b"User-agent: *\nDisallow: /\n")
        with mock.patch.object(daily_brief, "fetch_url", fetch):
            items, status = daily_brief.collect(
                [("Reddit", "https://www.reddit.com/r/x/.rss", None, True)], SINCE, "2026-12-27", (), {})
        self.assertEqual([c.args[0] for c in fetch.call_args_list], ["https://www.reddit.com/robots.txt"])
        self.assertEqual((items, status[0]["ok"]), ([], False))

    def test_github_token_goes_only_to_github_api(self):
        fetch = mock.Mock(return_value=b"")
        with mock.patch.object(daily_brief, "fetch_url", fetch), mock.patch.dict(os.environ, GITHUB_TOKEN="t"):
            for url in ("https://api.github.com/search", "https://s.x/", "https://api.github.com.evil.x/"):
                daily_brief.robots_allows(url)
        sent = ["Authorization" in call.args[1] for call in fetch.call_args_list]
        self.assertEqual(sent, [True, False, False])

    def test_bangla_with_many_product_names_is_accepted(self):
        for text in ("Rex-agent হলো Rex terminal-এর জন্য একটি Orchestrator যা Claude Code এবং Codex ব্যবহার করে।",
                     "Asyncopation হলো Django ORM যা sync_to_async ব্যবহার না করে নেটিভ async drivers-এ কাজ করে।",
                     "Vibebrake হলো Claude Code হুক যা A→B→A→B ফাইল-এডিটিং লুপগুলি শনাক্ত করে।"):
            self.assertTrue(daily_brief.is_bangla(text), text)
        for text in ("Eta khub kajer jinish", "এটা একটা khub useful tool ja apnar kaj sohoj kore", "A tool for Claude Code", ""):
            self.assertFalse(daily_brief.is_bangla(text), text)

    def test_undated_site_offers_new_project_until_published(self):
        old, new = ({"name": n, "text": "", "url": f"https://s.x/{n}"} for n in ("old", "new"))
        seen = {}
        self.assertEqual(self.collect(lambda *_: [old], seen, today="2026-12-26")[0], [])
        for today in ("2026-12-27", "2026-12-27", "2026-12-28"):  # same day again, then the next day
            self.assertEqual([i["name"] for i in self.collect(lambda *_: [old, new], seen, today=today)[0]], ["new"])
        self.assertEqual(self.collect(lambda *_: [old, new], seen, published={"s.x/new"})[0], [])

    def test_hacker_news_needs_the_words_claude_code_together(self):
        hits = [{"objectID": "1", "title": "Show HN: Yes, a tool", "story_text": "Built with <b>Claude</b> Code"},
                {"objectID": "2", "title": "Show HN: Also - x", "url": "https://github.com/a/claude-code-x"},
                {"objectID": "3", "title": "Show HN: No - x", "story_text": "I wrote the code, Claude helped"}]
        found = daily_brief.read_hacker_news(json.dumps({"hits": hits}).encode(), SINCE)
        self.assertEqual([i["name"] for i in found], ["Yes", "Also"])

    def test_already_published_and_duplicate_links_are_dropped(self):
        found = [{"name": n, "text": "", "url": u} for n, u in
                 (("a", "http://github.com/A/a/"), ("b", "https://github.com/b/b"), ("b2", "http://github.com/B/b"),
                  ("bad", "javascript:alert(1)"))]
        items, _ = self.collect(lambda *_: found, {}, dated=True, published={"github.com/a/a"})
        self.assertEqual([i["name"] for i in items], ["b"])

    def test_reddit_keeps_last_day_with_showcase_first(self):
        entry = "<entry><title>{}</title><published>{}</published><content>x</content><link href='https://r.x/{}'/></entry>"
        feed = "<feed xmlns='http://www.w3.org/2005/Atom'>" + entry.format("stale", "2026-12-25T23:00:00+00:00", 1) \
            + entry.format("plain", "2026-12-26T05:00:00+00:00", 2) \
            + entry.format("Showcase thread", "2026-12-26T04:00:00+00:00", 3) + "</feed>"
        self.assertEqual([i["name"] for i in daily_brief.read_reddit(feed.encode(), SINCE)], ["Showcase thread", "plain"])

    def test_model_text_is_checked_and_links_come_from_source(self):
        items = [{"name": f"P{n}", "text": "", "url": f"https://p.x/{n}", "source": "S"} for n in range(6)]
        good = [{"id": n, "what": BN, "why": BN + "\n\nheadline: x", "url": "https://made.up"} for n in range(5)]
        bad = [{"id": 99, "what": BN, "why": BN}, {"id": 5, "what": "Eta khub kajer", "why": BN}]
        headline, chosen = daily_brief.write_items(items, lambda *_: {"headline": BN, "projects": good + bad})
        self.assertEqual([c["url"] for c in chosen], [f"https://p.x/{n}" for n in range(5)])
        self.assertEqual((headline, chosen[0]["why"]), (BN, BN))
        with self.assertRaises(SystemExit):
            daily_brief.write_items(items, lambda *_: {"headline": BN, "projects": bad})

    def test_headline_project_must_be_in_the_list(self):
        items = [{"name": f"P{n}", "text": "", "url": f"https://p.x/{n}", "source": "S"} for n in range(7)]
        good = [{"id": n, "what": BN, "why": BN} for n in range(5)]
        lost = [{"id": 6, "what": "Only English", "why": BN}]
        answers = iter([{"headline": BN + " P6", "projects": lost + good}, {"headline": BN + " P0", "projects": good}])
        headline, chosen = daily_brief.write_items(items, lambda *_: next(answers))
        self.assertEqual((headline, chosen[0]["name"]), (BN + " P0", "P0"))



class WeatherTest(unittest.TestCase):
    def run_js(self, script):
        """Runs the part of app.js above the page code, then script, and returns the JSON it prints."""
        app = (Path(__file__).parent.parent / "app.js").read_text(encoding="utf-8").split("const renderWeather =")[0]
        return json.loads(subprocess.run(["node", "-"], input=f"var window = {{}};{app}\n{script}",
                                         capture_output=True, text=True, check=True).stdout)

    def advice(self, hours, **now):
        """hours: (hour, temperature, rain %) from now on."""
        weather = {"currentTemp": 22, "feelsLike": 22, "highTemp": 27, "lowTemp": 20, "windKmh": 3, **now,
                   "hourly": [{"hour": h, "temp": t, "rain": r} for h, t, r in hours]}
        return self.run_js(f"console.log(JSON.stringify(computeWeatherAdvice({json.dumps(weather)})))")

    def test_weather_is_asked_for_a_second_time_only(self):
        for answers, expected in ([200], ["ok", 1]), ([429, 200], ["ok", 2]), (["down", 200], ["ok", 2]), ([429, 429, 200], ["failed", 2]):
            self.assertEqual(self.run_js("""
              let calls = 0;
              globalThis.fetch = async () => {
                const a = %s[calls++];
                if (a === 'down') throw new TypeError('network');
                return { ok: a === 200, json: async () => 'ok' };
              };
              fetchWeatherJson('https://w.x', 1).catch(() => 'failed').then((r) => console.log(JSON.stringify([r, calls])));
            """ % json.dumps(answers)), expected)

    def test_clothing_counts_the_coming_night(self):
        self.assertEqual(self.advice([(19, 22, 0), (5, 10, 0)])["clothing"]["level"], "heavy")
        self.assertEqual(self.advice([(19, 22, 0), (5, 21, 0)])["clothing"]["level"], "normal")

    def test_heat_is_not_called_comfortable(self):
        self.assertEqual(self.advice([(9, 30, 0), (14, 38, 0)], currentTemp=30, highTemp=38)["clothing"]["level"], "hot")
        self.assertEqual(self.advice([(9, 30, 0)], currentTemp=30, feelsLike=37)["clothing"]["level"], "hot")
        # In the evening the day's heat is over.
        evening = self.advice([(20, 27, 0), (21, 26, 0)], currentTemp=27, feelsLike=28, highTemp=36, lowTemp=25)["clothing"]
        self.assertEqual((evening["level"], evening["reason"]), ("normal", "তাপমাত্রা ২৫° থেকে ২৭° এর মধ্যে আরামদায়ক থাকবে।"))

    def test_dry_hours_are_not_called_rain(self):
        self.assertEqual(self.advice([(19, 22, 0), (20, 22, 60), (21, 22, 40), (22, 22, 0), (6, 21, 80)])["rainWindowText"],
                         "রাত ৮টা – রাত ১০টা (সর্বোচ্চ ৬০%), পরে আবার হতে পারে")
        self.assertEqual(self.advice([(22, 22, 0), (23, 22, 50)])["rainWindowText"], "রাত ১১টা – রাত ১২টা (সর্বোচ্চ ৫০%)")


if __name__ == "__main__":
    unittest.main()

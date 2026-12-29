# দৈনিক ব্রিফ (Dainik Brief)

[![Update Daily News & Trending Repos](https://github.com/ArifAhamed01/dainik-brief/actions/workflows/update-news.yml/badge.svg)](https://github.com/ArifAhamed01/dainik-brief/actions/workflows/update-news.yml)

**লাইভ লিংক:** [https://arifahamed01.github.io/dainik-brief/](https://arifahamed01.github.io/dainik-brief/)

একটি হালকা ও আধুনিক বাংলা ওয়েব অ্যাপ যেখানে রয়েছে:
- GPS অটো-ডিটেক্ট আবহাওয়া (ঢাকা ফলব্যাক) ও স্মার্ট পোশাক পরামর্শ
- বৃষ্টি থাকলে স্বয়ংক্রিয় ছাতা পরামর্শ ও বৃষ্টির সম্ভাব্য সময়
- হোম পেজে টপ ১৪টি খবর (৭টি বাংলাদেশ + ৭টি আন্তর্জাতিক)
- প্রতিটি ক্যাটাগরিতে কমপক্ষে ১০টি নির্বাচিত খবর
- আলাদা **টেক আপডেট** পেজ: ট্রেন্ডিং AI নিউজ ও GitHub রিপোজিটরি
- **আজকের ব্রিফ** পেজ: মানুষ Claude Code দিয়ে কী কী বানাচ্ছে, সঙ্গে পুরনো ব্রিফের তালিকা
- কাস্টম RSS সোর্স যোগ ও WhatsApp ব্রিফিং শেয়ার অপশন
- ডার্ক মোড ও স্পষ্ট Noto Sans Bengali ফন্ট

## অটো-আপডেট ও ভ্যালিডেশন আর্কিটেকচার
- **GitHub Actions (`.github/workflows/update-news.yml`):** দিনে ৩-৪ বার এবং ম্যানুয়াল `workflow_dispatch`-এ রান হয়। সময় দেওয়া আছে প্রতি ৩ ঘণ্টায় (`cron: '30 */3 * * *'`), কিন্তু GitHub অনেক রান দেরিতে চালায় বা বাদ দেয়। `concurrency` গার্ড দিয়ে একাধিক রান একসাথে কনফ্লিক্ট করা আটকানো হয়।
- **ডেটা সংগ্রহ (`scripts/update_data.py`):** শুধু Python স্ট্যান্ডার্ড লাইব্রেরি ব্যবহার করে RSS ফিড ও GitHub ট্রেন্ডিং AI রিপোজিটরি সংগ্রহ করে `data.js` আপডেট করে।
- **স্বয়ংক্রিয় ভ্যালিডেশন (`scripts/validate_data.py`):** কমিট ও পুশ করার আগে যাচাই করে যে `data.js` উপস্থিত ও ন্যূনতম ৫০০ বাইট, `node --check data.js` সিনট্যাক্স চেক পাস করে, অন্তত ১০টি খবরের শিরোনাম আছে, ডুপ্লিকেট শিরোনামের সংখ্যা লগ করে এবং কোনো `javascript:` URL নেই।
- **টেস্ট (`.github/workflows/tests.yml`):** প্রতিটা push আর PR-এ নিজে থেকে চলে, বটের খবর আর ব্রিফ আপডেট বাদে। PR-এ লাল ক্রস দেখালে merge করবেন না। হাতে চালাতে: `python3 scripts/test_scripts.py`।

## আজকের ব্রিফ
প্রতিদিন রাত ১২:১৭ থেকে ভোর ৫:১৭ পর্যন্ত (ঢাকা) প্রতি ঘণ্টায় `.github/workflows/daily-brief.yml` চলার কথা। GitHub অনেক রান দেরি করে বা বাদ দেয়, তাই এতগুলো সময়। প্রথম যেটা চলে সেটাই ব্রিফ বানায়, বাকিগুলো কিছু না করে থামে। কাজটা করে `scripts/daily_brief.py`।

- **সূত্র:** Reddit r/ClaudeCode, Claude Builds, Claude Creations, Hacker News (Show HN) আর GitHub-এর নতুন `claude-code` রিপো। প্রতিটার robots.txt আগে দেখা হয়। Reddit এখন সব বট নিষেধ করে, তাই ওটা "পড়া যায়নি" দেখাবে।
- **AI:** ওপেন মডেল Gemma 4 workflow-এর ভেতরেই চলে। কোনো API key লাগে না।
- **ফলাফল:** `data/briefs/`-এ দিনের ফাইল `YYYY-MM-DD.json`, সর্বশেষটা `latest.json`, তালিকা `index.json`। `seen.json` মনে রাখে তারিখ ছাড়া সাইটগুলোতে আগে কী ছিল। ওটা মুছবেন না।

### হাতে চালানো
1. রিপোর **Actions** ট্যাবে যান, বাঁ দিক থেকে **Daily Brief** বাছুন।
2. **Run workflow** চাপুন, ব্রাঞ্চ `main` রাখুন, আবার সবুজ **Run workflow** চাপুন।
3. কয়েক মিনিট পরে সবুজ টিক এলে অ্যাপে "আজকের ব্রিফ" খুলুন। একই দিনে আবার চালালে সেদিনের ব্রিফ নতুন করে লেখা হয়।

### ব্রিফ না এলে
**Actions → Daily Brief**-এ সবচেয়ে ওপরের রানটা খুলুন, তারপর লাল ধাপটায় চাপুন।

| যা দেখছেন | মানে কী, কী করবেন |
|---|---|
| আজকের কোনো রানই নেই | GitHub দেরি করছে বা বাদ দিয়েছে। হাতে চালান। |
| `Install Ollama` বা `Download the model` লাল | ডাউনলোড হয়নি। একটু পরে আবার চালান। |
| `No source could be read` | কোনো সূত্রই পড়া যায়নি। একটু পরে আবার চালান। |
| `The model gave no usable Bangla brief` | AI ঠিকমতো লেখেনি। আবার চালান। |
| `Commit and push` লাল | **Settings → Actions → General → Workflow permissions** দেখুন। |
| রান সবুজ, অ্যাপে পুরনো ব্রিফ | **pages build and deployment** রান শেষ হয়েছে কি না দেখুন, তারপর অ্যাপ রিফ্রেশ করুন। |

ব্যর্থ হলে আগের ব্রিফ অক্ষত থাকে। কোনো একটা সূত্র না এলে সেটা ব্রিফের নিচে লেখা থাকে।

কোড বদলালে টেস্ট চালান: `python3 scripts/test_scripts.py`

## GitHub Pages-এ চালু করার নিয়ম
1. Repository-র **Settings → Pages**-এ যান।
2. **Source** হিসেবে `Deploy from a branch` নির্বাচন করুন এবং `main` ব্রাঞ্চের `/ (root)` সিলেক্ট করে **Save** করুন।
3. কয়েক সেকেন্ডের মধ্যে আপনার লাইভ লিংক তৈরি হয়ে যাবে।

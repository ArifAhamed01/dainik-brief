# দৈনিক ব্রিফ (Dainik Brief)

[![Update Daily News & Trending Repos](https://github.com/ArifAhamed01/dainik-brief/actions/workflows/update-news.yml/badge.svg)](https://github.com/ArifAhamed01/dainik-brief/actions/workflows/update-news.yml)

**লাইভ লিংক:** [https://arifahamed01.github.io/dainik-brief/](https://arifahamed01.github.io/dainik-brief/)

একটি হালকা ও আধুনিক বাংলা ওয়েব অ্যাপ যেখানে রয়েছে:
- GPS অটো-ডিটেক্ট আবহাওয়া (ঢাকা ফলব্যাক) ও স্মার্ট পোশাক পরামর্শ
- বৃষ্টি থাকলে স্বয়ংক্রিয় ছাতা পরামর্শ ও বৃষ্টির সম্ভাব্য সময়
- হোম পেজে টপ ১৪টি খবর (৭টি বাংলাদেশ + ৭টি আন্তর্জাতিক)
- প্রতিটি ক্যাটাগরিতে কমপক্ষে ১০টি নির্বাচিত খবর
- আলাদা **টেক আপডেট** পেজ: ট্রেন্ডিং AI নিউজ ও GitHub রিপোজিটরি
- কাস্টম RSS সোর্স যোগ ও WhatsApp ব্রিফিং শেয়ার অপশন
- ডার্ক মোড ও স্পষ্ট Noto Sans Bengali ফন্ট

## অটো-আপডেট ও ভ্যালিডেশন আর্কিটেকচার
- **GitHub Actions (`.github/workflows/update-news.yml`):** প্রতি ৩ ঘণ্টায় (`cron: '30 */3 * * *'`) এবং ম্যানুয়াল `workflow_dispatch`-এ রান হয়। `concurrency` গার্ড দিয়ে একাধিক রান একসাথে কনফ্লিক্ট করা আটকানো হয়।
- **ডেটা সংগ্রহ (`scripts/update_data.py`):** শুধু Python স্ট্যান্ডার্ড লাইব্রেরি ব্যবহার করে RSS ফিড ও GitHub ট্রেন্ডিং AI রিপোজিটরি সংগ্রহ করে `data.js` আপডেট করে।
- **স্বয়ংক্রিয় ভ্যালিডেশন (`scripts/validate_data.py`):** কমিট ও পুশ করার আগে যাচাই করে যে `data.js` উপস্থিত ও ন্যূনতম ৫০০ বাইট, `node --check data.js` সিনট্যাক্স চেক পাস করে, অন্তত ১০টি খবরের শিরোনাম আছে, ডুপ্লিকেট শিরোনামের সংখ্যা লগ করে এবং কোনো `javascript:` URL নেই।

## GitHub Pages-এ চালু করার নিয়ম
1. Repository-র **Settings → Pages**-এ যান।
2. **Source** হিসেবে `Deploy from a branch` নির্বাচন করুন এবং `main` ব্রাঞ্চের `/ (root)` সিলেক্ট করে **Save** করুন।
3. কয়েক সেকেন্ডের মধ্যে আপনার লাইভ লিংক তৈরি হয়ে যাবে।

// Without data.js the tabs, weather and brief must still work.
window.CATEGORY_NEWS ||= {};
window.FALLBACK_GITHUB_REPOS ||= [];

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const toBn = (val) => String(val).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
const escapeHtml = (str) => String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const safeUrl = (url) => {
  try {
    const u = new URL(String(url || ''));
    return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '#';
  } catch {
    return '#';
  }
};

const safeGetStorage = (k, fb) => { try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : fb; } catch { return fb; } };
const safeSetStorage = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

const WEATHER_TTL_MS = 15 * 60 * 1000;

const readCache = (key, ttlMs) => {
  const entry = safeGetStorage(key, null);
  if (!entry || !entry.ts || !entry.data) return null;
  if (Date.now() - entry.ts > ttlMs) return null;
  return entry.data;
};

const writeCache = (key, data) => {
  safeSetStorage(key, { ts: Date.now(), data });
};

const showToast = (msg) => {
  const el = document.getElementById('toast');
  document.getElementById('toast-text').textContent = msg;
  el.classList.remove('opacity-0');
  el.classList.add('opacity-100');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => {
    el.classList.remove('opacity-100');
    el.classList.add('opacity-0');
  }, 2400);
};

const formatBnDate = (d = new Date()) =>
  new Intl.DateTimeFormat('bn-BD', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);

const formatBnTime = (d = new Date()) =>
  new Intl.DateTimeFormat('bn-BD', { hour: '2-digit', minute: '2-digit', hour12: true }).format(d);

const formatHourBn = (h24) => {
  const h = h24 % 24;
  const suffix = h < 6 ? 'রাত' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকেল' : h < 20 ? 'সন্ধ্যা' : 'রাত';
  return `${suffix} ${toBn(h % 12 === 0 ? 12 : h % 12)}টা`;
};

const getMergedCategoryNews = () => {
  const merged = {};
  for (const [k, v] of Object.entries(window.CATEGORY_NEWS)) {
    merged[k] = [...v];
  }
  state.customNews.forEach((item) => {
    const cat = item.category || 'সাধারণ';
    if (!merged[cat]) merged[cat] = [];
    merged[cat].unshift(item);
  });
  return merged;
};

const getHomeTop14 = () => {
  const local7 = (window.CATEGORY_NEWS['বাংলাদেশ'] || []).slice(0, 7).map((n, i) => ({ ...n, id: `h-bd-${i}`, category: 'বাংলাদেশ' }));
  const world7 = (window.CATEGORY_NEWS['আন্তর্জাতিক'] || []).slice(0, 7).map((n, i) => ({ ...n, id: `h-gl-${i}`, category: 'আন্তর্জাতিক' }));
  return [...local7, ...world7];
};

const state = {
  activePage: 'home',
  homeScope: 'all',
  activeCategory: 'বাংলাদেশ',
  weather: readCache('daily_brief_weather_cache', WEATHER_TTL_MS) || null,
  customSources: safeGetStorage('daily_brief_sources', []),
  customNews: [],
  darkMode: safeGetStorage('daily_brief_dark', false),
};

const wmoToInfo = (code) => {
  if (code === 0) return { label: 'পরিষ্কার আকাশ', emoji: '☀️' };
  if (code === 1 || code === 2) return { label: 'আংশিক রোদ', emoji: '⛅' };
  if (code === 3) return { label: 'মেঘলা আকাশ', emoji: '☁️' };
  if (code === 45 || code === 48) return { label: 'কুয়াশাচ্ছন্ন', emoji: '🌫️' };
  if (code >= 51 && code <= 57) return { label: 'গুঁড়ি গুঁড়ি বৃষ্টি', emoji: '🌦️' };
  if (code >= 61 && code <= 67) return { label: 'বৃষ্টি', emoji: '🌧️' };
  if (code >= 71 && code <= 77) return { label: 'তুষারপাত', emoji: '❄️' };
  if (code >= 80 && code <= 82) return { label: 'মাঝারি বৃষ্টি', emoji: '🌧️' };
  if (code >= 95) return { label: 'বজ্রবৃষ্টি', emoji: '⛈️' };
  return { label: 'আংশিক মেঘলা', emoji: '⛅' };
};

const computeWeatherAdvice = (w) => {
  const hourly = w.hourly || [];
  const maxRain = hourly.length ? Math.max(...hourly.map((h) => h.rain || 0)) : 0;
  const isWet = (h) => (h.rain || 0) >= 30;
  const hasRain = hourly.some(isWet);

  let rainWindowText = '';
  if (hasRain) {
    const start = hourly.findIndex(isWet);
    let end = start;
    while (end < hourly.length && isWet(hourly[end])) end += 1;
    const peak = Math.max(...hourly.slice(start, end).map((h) => h.rain));
    rainWindowText = `${formatHourBn(hourly[start].hour)} – ${formatHourBn(hourly[end - 1].hour + 1)} (সর্বোচ্চ ${toBn(peak)}%)`
      + (hourly.slice(end).some(isWet) ? ', পরে আবার হতে পারে' : '');
  }

  const umbrella = hasRain ? {
    needed: true,
    verdict: maxRain >= 55 ? 'অবশ্যই ছাতা সাথে নিন' : 'ছাতা সাথে রাখা ভালো',
    reason: `বৃষ্টির সম্ভাব্য সময়: ${rainWindowText}।`,
    icon: maxRain >= 55 ? '☔' : '🌂',
  } : { needed: false };

  const cur = Math.round(w.currentTemp);
  const low = Math.min(w.lowTemp, ...hourly.map((h) => h.temp)); // lowTemp is today's; the coming night can be colder
  const peak = Math.max(cur, ...hourly.map((h) => h.temp)); // highTemp may already be over by evening
  const hot = Math.max(peak, w.feelsLike);
  const wind = Math.round(w.windKmh || 0);
  const effLow = low - (wind >= 15 ? 2 : 0);

  let clothing = {
    level: 'normal',
    verdict: 'সাধারণ হালকা পোশাকই যথেষ্ট',
    reason: `তাপমাত্রা ${toBn(low)}° থেকে ${toBn(peak)}° এর মধ্যে আরামদায়ক থাকবে।`,
    icon: '👕',
  };
  if (effLow <= 11 || cur <= 13) {
    clothing = {
      level: 'heavy',
      verdict: 'ভারী শীতের পোশাক ও মাফলার নিন',
      reason: `সর্বনিম্ন তাপমাত্রা ${toBn(low)}° ও বাতাস ${toBn(wind)} কিমি/ঘণ্টা—ঠান্ডা বেশি অনুভূত হবে।`,
      icon: '🧣',
    };
  } else if (effLow <= 18 || cur <= 20) {
    clothing = {
      level: 'light',
      verdict: 'সকালে ও রাতে হালকা শীতের পোশাক নিন',
      reason: `দিনে আরামদায়ক হলেও সন্ধ্যার পর তাপমাত্রা ${toBn(low)}° পর্যন্ত নেমে আসবে।`,
      icon: '🧥',
    };
  } else if (hot >= 33) {
    clothing = {
      level: 'hot',
      verdict: 'পাতলা সুতির ঢিলেঢালা পোশাক পরুন',
      reason: `গরম ${toBn(hot)}° পর্যন্ত লাগতে পারে। সাথে পানি রাখুন।`,
      icon: '🥵',
    };
  }

  return { hasRain, maxRain, rainWindowText, umbrella, clothing };
};

// The free weather server turns some requests away for a moment, so a failed one is tried once more.
const fetchWeatherJson = async (url, waitMs = 5000) => {
  const load = async () => {
    const res = await fetch(url, { signal: AbortSignal.timeout?.(10000) });
    if (!res.ok) throw new Error('Weather error');
    return res.json();
  };
  try { return await load(); } catch {
    await new Promise((done) => setTimeout(done, waitMs));
    return load();
  }
};

const renderWeather = () => {
  const w = state.weather;
  if (!w) return;
  const adv = computeWeatherAdvice(w);

  document.getElementById('weather-location').textContent = w.location;
  document.getElementById('weather-source-badge').textContent = w.badge || '';
  document.getElementById('weather-temp').textContent = `${toBn(Math.round(w.currentTemp))}°`;
  document.getElementById('weather-condition').textContent = w.condition;
  document.getElementById('weather-range').textContent =
    `সর্বোচ্চ ${toBn(Math.round(w.highTemp))}° · সর্বনিম্ন ${toBn(Math.round(w.lowTemp))}° · অনুভূত ${toBn(Math.round(w.feelsLike))}°`;
  document.getElementById('weather-emoji').textContent = w.emoji;

  document.getElementById('stat-humidity').textContent = `আর্দ্রতা: ${toBn(Math.round(w.humidity))}%`;
  document.getElementById('stat-wind').textContent = `বাতাস: ${toBn(Math.round(w.windKmh))} কিমি/ঘণ্টা`;
  document.getElementById('stat-sun').textContent = `সূর্যোদয় ${w.sunrise} · সূর্যাস্ত ${w.sunset}`;

  const rainStat = document.getElementById('stat-rain-max');
  const uCard = document.getElementById('card-umbrella');
  const advGrid = document.getElementById('advice-grid');
  const rwBadge = document.getElementById('rain-window-badge');
  const hourlyHeading = document.getElementById('hourly-heading');

  if (adv.hasRain) {
    rainStat.classList.remove('hidden');
    rainStat.textContent = `বৃষ্টির সম্ভাবনা: ${toBn(Math.round(adv.maxRain))}%`;
    uCard.classList.remove('hidden');
    advGrid.className = 'mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3';
    document.getElementById('icon-umbrella').textContent = adv.umbrella.icon;
    document.getElementById('verdict-umbrella').textContent = adv.umbrella.verdict;
    document.getElementById('reason-umbrella').textContent = adv.umbrella.reason;
    hourlyHeading.textContent = 'বৃষ্টির সম্ভাব্য সময় ও সারাদিনের আবহাওয়া';
    rwBadge.classList.remove('hidden');
    rwBadge.textContent = adv.rainWindowText;
  } else {
    rainStat.classList.add('hidden');
    uCard.classList.add('hidden');
    advGrid.className = 'mt-5 grid grid-cols-1 gap-3';
    hourlyHeading.textContent = 'সারাদিনের আবহাওয়া';
    rwBadge.classList.add('hidden');
  }

  document.getElementById('card-clothing').classList.remove('hidden');
  document.getElementById('icon-clothing').textContent = adv.clothing.icon;
  document.getElementById('verdict-clothing').textContent = adv.clothing.verdict;
  document.getElementById('reason-clothing').textContent = adv.clothing.reason;

  if (w.updatedAt) {
    const at = new Date(w.updatedAt);
    document.getElementById('last-updated').textContent = `সর্বশেষ আপডেট: ${formatBnDate(at)} · ${formatBnTime(at)}`;
  }

  const strip = document.getElementById('hourly-strip');
  strip.innerHTML = w.hourly.slice(0, 12).map((h) => {
    const isWet = adv.hasRain && (h.rain || 0) >= 30;
    const info = wmoToInfo(h.code);
    return `
      <div class="shrink-0 w-[4.4rem] rounded-2xl py-2.5 px-1.5 text-center border transition ${
        isWet
          ? 'bg-sky-100/70 border-sky-300 dark:bg-sky-950/60 dark:border-sky-800'
          : 'bg-white dark:bg-slate-950/60 border-slate-200/70 dark:border-slate-800'
      }">
        <p class="text-[11px] text-slate-500 dark:text-slate-400 font-medium">${formatHourBn(h.hour)}</p>
        <p class="text-lg leading-tight my-1">${isWet ? '🌧️' : info.emoji}</p>
        <p class="text-xs font-bold">${toBn(Math.round(h.temp))}°</p>
        ${adv.hasRain ? `<p class="text-[10px] mt-0.5 ${isWet ? 'text-sky-700 dark:text-sky-300 font-semibold' : 'text-slate-400'}">${toBn(Math.round(h.rain))}%</p>` : ''}
      </div>
    `;
  }).join('');
};

// Keep the last real reading; never show made-up numbers.
const showWeatherFailed = () => {
  if (state.weather) { renderWeather(); return; }
  document.getElementById('weather-source-badge').textContent = 'সংযোগ নেই';
  document.getElementById('weather-condition').textContent = 'আবহাওয়া পাওয়া যায়নি';
};

const renderNewsCard = (item, idx = 0) => {
  const href = escapeHtml(safeUrl(item.url));
  return `
    <article class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 hover:border-slate-300 dark:hover:border-slate-700 transition animate-in-card" style="animation-delay:${Math.min(idx * 20, 180)}ms">
      <div class="flex items-center flex-wrap gap-1.5 mb-1.5 text-[11px]">
        <span class="font-medium text-slate-600 dark:text-slate-300">${escapeHtml(item.source)}</span>
        <span class="ml-auto text-slate-400">${escapeHtml(item.time)}</span>
      </div>
      <h3 class="text-[15px] font-bold leading-snug text-slate-900 dark:text-slate-50">
        <a href="${href}" target="_blank" rel="noopener noreferrer" class="hover:underline underline-offset-2">${escapeHtml(item.title)}</a>
      </h3>
      ${item.summary ? `<p class="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">${escapeHtml(item.summary)}</p>` : ''}
      <div class="mt-2 flex justify-end">
        <a href="${href}" target="_blank" rel="noopener noreferrer" class="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition">মূল খবর →</a>
      </div>
    </article>
  `;
};

const renderHomeNews = () => {
  const top14 = getHomeTop14();
  const customCount = state.customNews.length;
  document.querySelectorAll('.hscope-tab').forEach((btn) => {
    const sc = btn.dataset.hscope;
    if (sc === 'all') btn.textContent = `সব (${toBn(top14.length)})`;
    if (sc === 'local') btn.textContent = 'বাংলাদেশ (৭)';
    if (sc === 'world') btn.textContent = 'আন্তর্জাতিক (৭)';
    if (sc === 'custom') btn.textContent = `আমার সোর্স (${toBn(customCount)})`;
    btn.className = sc === state.homeScope
      ? 'hscope-tab py-2 rounded-xl transition bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
      : 'hscope-tab py-2 rounded-xl transition text-slate-600 dark:text-slate-400';
  });

  const list = state.homeScope === 'custom'
    ? state.customNews
    : state.homeScope === 'local'
      ? top14.filter((n) => n.scope === 'local')
      : state.homeScope === 'world'
        ? top14.filter((n) => n.scope === 'world')
        : top14;

  const box = document.getElementById('home-news-list');
  if (list.length === 0 && (state.homeScope !== 'custom' || state.customSources.length)) {
    box.innerHTML = '<p class="rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm font-semibold">খবর এখনো আসেনি। একটু পরে রিফ্রেশ করুন।</p>';
    return;
  }
  if (list.length === 0) {
    box.innerHTML = `
      <div class="rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center">
        <p class="text-sm font-semibold">এখনো কোনো কাস্টম সোর্স যোগ করা হয়নি</p>
        <button id="empty-add-btn" type="button" class="mt-3 px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-semibold">+ সোর্স যোগ করুন</button>
      </div>`;
    const b = document.getElementById('empty-add-btn');
    if (b) b.addEventListener('click', openSourcesModal);
    return;
  }
  box.innerHTML = list.map((n, i) => renderNewsCard(n, i)).join('');
};

const renderCategoriesPage = () => {
  const merged = getMergedCategoryNews();
  const cats = Object.keys(merged);
  if (!merged[state.activeCategory]) state.activeCategory = cats[0] || 'বাংলাদেশ';

  const pillBox = document.getElementById('cat-pills');
  pillBox.innerHTML = cats.map((cat) => {
    const count = merged[cat].length;
    const active = cat === state.activeCategory;
    return `
      <button type="button" data-cat="${escapeHtml(cat)}" class="cat-pill shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${
        active
          ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-400'
      }">${escapeHtml(cat)} (${toBn(count)})</button>
    `;
  }).join('');

  pillBox.querySelectorAll('.cat-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeCategory = btn.dataset.cat;
      renderCategoriesPage();
    });
  });

  const items = merged[state.activeCategory] || [];
  document.getElementById('cat-news-list').innerHTML = items.map((n, i) => renderNewsCard(n, i)).join('');
};

const renderTechPage = () => {
  document.getElementById('github-list').innerHTML = window.FALLBACK_GITHUB_REPOS.map((r) => `
    <a href="${escapeHtml(safeUrl(r.url))}" target="_blank" rel="noopener noreferrer"
      class="block rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 hover:border-indigo-400 dark:hover:border-indigo-600 transition">
      <div class="flex items-start justify-between gap-2">
        <p class="text-sm font-bold text-slate-900 dark:text-white break-all leading-snug">${escapeHtml(r.name)}</p>
        <span class="shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">★ ${escapeHtml(r.stars)}</span>
      </div>
      <p class="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">${escapeHtml(r.desc)}</p>
      <div class="mt-2 flex items-center justify-between text-[10px] font-medium text-slate-500">
        <span class="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800">${escapeHtml(r.lang)}</span>
        <span class="text-indigo-600 dark:text-indigo-400">GitHub →</span>
      </div>
    </a>
  `).join('');

  document.getElementById('ai-news-list').innerHTML = (window.CATEGORY_NEWS['প্রযুক্তি ও এআই'] || []).slice(0, 10).map((n, i) => renderNewsCard(n, i)).join('');
};

const fetchBriefFile = async (name) => {
  const res = await fetch(`./data/briefs/${name}.json`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Brief ${name}: ${res.status}`);
  return res.json();
};

const renderBrief = (brief) => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
  const dateText = formatBnDate(new Date(`${brief.date}T12:00:00`));
  const failed = brief.sources.filter((s) => !s.ok);
  document.getElementById('brief-title').textContent = brief.date === today ? `আজকের ব্রিফ — ${dateText}` : `ব্রিফ — ${dateText}`;
  document.getElementById('brief-content').innerHTML = `
    <div class="rounded-2xl p-3.5 border bg-sky-50/70 border-sky-200/80 dark:bg-sky-950/30 dark:border-sky-900/60">
      <p class="text-[11px] font-semibold text-sky-700 dark:text-sky-400">সেরা জিনিস</p>
      <p class="text-sm font-bold text-slate-900 dark:text-white mt-0.5">${escapeHtml(brief.headline)}</p>
    </div>
    ${brief.items.map((item) => {
      const href = escapeHtml(safeUrl(item.url));
      return `
    <article class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 hover:border-slate-300 dark:hover:border-slate-700 transition animate-in-card">
      <p class="mb-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">${escapeHtml(item.source)}</p>
      <h3 class="text-[15px] font-bold leading-snug text-slate-900 dark:text-slate-50">
        <a href="${href}" target="_blank" rel="noopener noreferrer" class="hover:underline underline-offset-2">${escapeHtml(item.name)}</a>
      </h3>
      <p class="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">${escapeHtml(item.what)}</p>
      <p class="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed"><strong class="font-semibold text-slate-800 dark:text-slate-200">কেন কাজের:</strong> ${escapeHtml(item.why)}</p>
      <div class="mt-2 flex justify-end">
        <a href="${href}" target="_blank" rel="noopener noreferrer" class="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition">মূল লিংক →</a>
      </div>
    </article>`;
    }).join('')}
    ${failed.length ? `<p class="text-xs text-amber-700 dark:text-amber-400">পড়া যায়নি: ${failed.map((s) => `${escapeHtml(s.name)} (${escapeHtml(s.note)})`).join(', ')}</p>` : ''}`;
};

const loadBrief = async (name = 'latest') => {
  state.briefName = name;
  try {
    const [brief, index] = await Promise.all([fetchBriefFile(name), fetchBriefFile('index')]);
    if (state.briefName !== name) return;  // a newer click won
    renderBrief(brief);
    const box = document.getElementById('brief-archive');
    box.innerHTML = index.map((b) => `
      <button type="button" data-brief="${escapeHtml(b.date)}" ${b.date === brief.date ? 'aria-current="true"' : ''} class="block w-full p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition" style="text-align:left">
        <span class="block text-xs font-semibold text-slate-800 dark:text-slate-100">${formatBnDate(new Date(`${b.date}T12:00:00`))}</span>
        <span class="block mt-0.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">${escapeHtml(b.headline)}</span>
      </button>`).join('');
    box.querySelectorAll('button').forEach((btn) => btn.addEventListener('click', () => { loadBrief(btn.dataset.brief); window.scrollTo(0, 0); }));
  } catch {
    if (state.briefName !== name) return;
    document.getElementById('brief-content').innerHTML = '<p class="rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm font-semibold">ব্রিফ লোড হয়নি। একটু পরে আবার চেষ্টা করুন।</p>';
  }
};

const switchPage = (page) => {
  state.activePage = page;
  ['home', 'categories', 'tech', 'brief'].forEach((p) => document.getElementById(`page-${p}`).classList.toggle('hidden', page !== p));
  if (page === 'brief') loadBrief();

  document.querySelectorAll('.page-tab').forEach((btn) => {
    btn.className = btn.dataset.page === page
      ? 'page-tab py-2 rounded-xl transition bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
      : 'page-tab py-2 rounded-xl transition text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white';
  });
};

const fetchOpenMeteo = async (lat, lon, label, badge = 'ঢাকা (ডিফল্ট)') => {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&hourly=temperature_2m,precipitation_probability,weather_code&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset&timezone=auto&forecast_days=2`;
  const data = await fetchWeatherJson(url);
  const cur = data.current;
  const daily = data.daily;
  const info = wmoToInfo(cur.weather_code);

  // Hours follow the clock of the place, not of the phone: abroad with GPS off, this shows Dhaka.
  const from = data.hourly.time.findIndex((t) => t >= cur.time.slice(0, 13));
  const hourly = data.hourly.time.slice(from, from + 12).map((t, i) => ({
    hour: Number(t.slice(11, 13)),
    temp: Math.round(data.hourly.temperature_2m[from + i]),
    rain: Math.round(data.hourly.precipitation_probability[from + i] ?? 0),
    code: data.hourly.weather_code[from + i],
  }));

  state.weather = {
    location: label,
    badge,
    currentTemp: Math.round(cur.temperature_2m),
    feelsLike: Math.round(cur.apparent_temperature),
    highTemp: Math.round(daily.temperature_2m_max[0]),
    lowTemp: Math.round(daily.temperature_2m_min[0]),
    humidity: Math.round(cur.relative_humidity_2m),
    windKmh: Math.round(cur.wind_speed_10m),
    condition: info.label,
    emoji: info.emoji,
    sunrise: toBn(daily.sunrise?.[0]?.split('T')[1]?.slice(0, 5) || '06:35'),
    sunset: toBn(daily.sunset?.[0]?.split('T')[1]?.slice(0, 5) || '17:15'),
    hourly,
    updatedAt: Date.now(),
  };
  writeCache('daily_brief_weather_cache', state.weather);
  renderWeather();
};

const detectAndFetchWeather = (force = false) => {
  if (!force) {
    const cached = readCache('daily_brief_weather_cache', WEATHER_TTL_MS);
    if (cached) {
      state.weather = cached;
      renderWeather();
      return;
    }
  }
  document.getElementById('weather-source-badge').textContent = 'আপডেট হচ্ছে…';
  if (!navigator.geolocation) {
    fetchOpenMeteo(23.8103, 90.4125, 'ঢাকা, বাংলাদেশ').catch(() => { showWeatherFailed(); });
    return;
  }
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      // About 1 km is enough for weather and the city name; the exact spot stays on the phone.
      const latitude = pos.coords.latitude.toFixed(2);
      const longitude = pos.coords.longitude.toFixed(2);
      let city = 'আপনার অবস্থান';
      try {
        const gRes = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=bn`, { signal: AbortSignal.timeout?.(4000) });
        if (gRes.ok) {
          const g = await gRes.json();
          city = [g.city || g.locality, g.countryName].filter(Boolean).join(', ') || city;
        }
      } catch {}
      safeSetStorage('daily_brief_place', { latitude, longitude, city });
      try { await fetchOpenMeteo(latitude, longitude, city, 'লাইভ GPS'); } catch { showWeatherFailed(); }
    },
    async (err) => {
      // GPS was only slow or off: the last place is a better guess than Dhaka. Not when permission was refused.
      const last = err.code === err.PERMISSION_DENIED ? null : safeGetStorage('daily_brief_place', null);
      try {
        if (last) await fetchOpenMeteo(last.latitude, last.longitude, last.city, 'শেষ জানা জায়গা');
        else await fetchOpenMeteo(23.8103, 90.4125, 'ঢাকা, বাংলাদেশ');
      } catch { showWeatherFailed(); }
    },
    { timeout: 6500, maximumAge: 600000 }
  );
};

const refreshNews = () => {
  const s = document.createElement('script');
  s.src = './data.js';
  s.onload = () => { s.remove(); renderHomeNews(); renderCategoriesPage(); renderTechPage(); };
  s.onerror = () => { s.remove(); showToast('নতুন খবর আনা যায়নি'); };
  document.head.append(s);
};

// Feeds send HTML and codes like &#8217;. A parsed document runs no scripts.
const plainText = (html) => new DOMParser().parseFromString(html || '', 'text/html').body.textContent.trim();

const fetchCustomFeed = async (src) => {
  try {
    const res = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(src.url)}`);
    if (!res.ok) return false;
    const data = await res.json();
    if (data.status !== 'ok' || !Array.isArray(data.items)) return false;
    const parsed = data.items.slice(0, 5).map((item, idx) => ({
      id: `c-${src.id}-${idx}`,
      sourceId: src.id,
      category: src.category || 'সাধারণ',
      source: src.name,
      time: 'সাম্প্রতিক',
      title: plainText(item.title) || 'শিরোনাম নেই',
      summary: plainText(item.description).slice(0, 130),
      url: safeUrl(item.link || src.url),
    }));
    state.customNews = [...state.customNews.filter((n) => n.sourceId !== src.id), ...parsed];
    renderHomeNews();
    renderCategoriesPage();
    return true;
  } catch {
    return false;
  }
};

const renderSavedSourcesList = () => {
  const box = document.getElementById('saved-sources-list');
  if (!state.customSources.length) {
    box.innerHTML = '<p class="text-slate-400 py-2">কোনো কাস্টম সোর্স নেই।</p>';
    return;
  }
  box.innerHTML = state.customSources.map((s) => `
    <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
      <div class="min-w-0">
        <p class="font-semibold text-slate-800 dark:text-slate-100 truncate">${escapeHtml(s.name)} <span class="text-slate-400 font-normal">(${escapeHtml(s.category || 'সাধারণ')})</span></p>
        <p class="text-[10px] text-slate-400 truncate">${escapeHtml(s.url)}</p>
      </div>
      <button type="button" data-del-id="${escapeHtml(s.id)}" class="del-src-btn shrink-0 px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-semibold">মুছুন</button>
    </div>
  `).join('');

  box.querySelectorAll('.del-src-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.delId;
      state.customSources = state.customSources.filter((s) => s.id !== id);
      state.customNews = state.customNews.filter((n) => n.sourceId !== id);
      safeSetStorage('daily_brief_sources', state.customSources);
      renderSavedSourcesList();
      renderHomeNews();
      renderCategoriesPage();
      showToast('সোর্স মুছে ফেলা হয়েছে');
    });
  });
};

const buildWhatsAppText = () => {
  const w = state.weather;
  const localTop = (window.CATEGORY_NEWS['বাংলাদেশ'] || []).slice(0, 3);
  const worldTop = (window.CATEGORY_NEWS['আন্তর্জাতিক'] || []).slice(0, 3);
  const lines = [`📰 দৈনিক ব্রিফ — ${formatBnDate()}`];
  if (w) {
    const adv = computeWeatherAdvice(w);
    lines.push(
      `📍 ${w.location}: ${toBn(Math.round(w.currentTemp))}°C (${w.condition})`,
      `• সর্বোচ্চ/সর্বনিম্ন: ${toBn(Math.round(w.highTemp))}°/${toBn(Math.round(w.lowTemp))}°`,
      `• পোশাক: ${adv.clothing.verdict}`,
    );
    if (adv.hasRain) {
      lines.push(`• ছাতা: ${adv.umbrella.verdict}`);
      lines.push(`• বৃষ্টির সময়: ${adv.rainWindowText}`);
    }
  }
  lines.push('', '🇧🇩 বাংলাদেশ (প্রধান ৩টি):', ...localTop.map((n, i) => `${toBn(i + 1)}. ${n.title} (${n.source})`));
  lines.push('', '🌍 আন্তর্জাতিক (প্রধান ৩টি):', ...worldTop.map((n, i) => `${toBn(i + 1)}. ${n.title} (${n.source})`));
  return lines.join('\n');
};

const openSourcesModal = () => { renderSavedSourcesList(); const m = document.getElementById('modal-sources'); m.classList.remove('hidden'); m.classList.add('flex'); };
const closeSourcesModal = () => { const m = document.getElementById('modal-sources'); m.classList.add('hidden'); m.classList.remove('flex'); };
const openWhatsAppModal = () => {
  const text = buildWhatsAppText();
  document.getElementById('wa-preview').textContent = text;
  document.getElementById('btn-wa-send').href = `https://wa.me/?text=${encodeURIComponent(text)}`;
  const m = document.getElementById('modal-whatsapp');
  m.classList.remove('hidden');
  m.classList.add('flex');
};
const closeWhatsAppModal = () => { const m = document.getElementById('modal-whatsapp'); m.classList.add('hidden'); m.classList.remove('flex'); };

const registerServiceWorker = () => {
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
};

const init = () => {
  document.documentElement.classList.toggle('dark', state.darkMode);
  document.getElementById('header-date').textContent = formatBnDate();
  renderWeather();
  renderHomeNews();
  renderCategoriesPage();
  renderTechPage();

  document.querySelectorAll('.page-tab').forEach((btn) => btn.addEventListener('click', () => switchPage(btn.dataset.page)));
  document.getElementById('btn-go-tech').addEventListener('click', () => switchPage('tech'));
  document.querySelectorAll('.hscope-tab').forEach((btn) => btn.addEventListener('click', () => { state.homeScope = btn.dataset.hscope; renderHomeNews(); }));

  document.getElementById('btn-theme').addEventListener('click', () => {
    state.darkMode = !state.darkMode;
    safeSetStorage('daily_brief_dark', state.darkMode);
    document.documentElement.classList.toggle('dark', state.darkMode);
  });

  document.getElementById('btn-refresh').addEventListener('click', async () => {
    const icon = document.getElementById('refresh-icon');
    icon.classList.add('animate-spin');
    showToast('আপডেট করা হচ্ছে…');
    document.getElementById('header-date').textContent = formatBnDate();
    refreshNews();
    detectAndFetchWeather(true);
    if (state.activePage === 'brief') loadBrief();
    for (const s of state.customSources) await fetchCustomFeed(s);
    setTimeout(() => icon.classList.remove('animate-spin'), 700);
  });

  document.getElementById('btn-gps').addEventListener('click', () => detectAndFetchWeather(true));
  document.getElementById('btn-sources').addEventListener('click', openSourcesModal);
  document.getElementById('btn-open-sources-cat').addEventListener('click', openSourcesModal);
  document.getElementById('close-sources').addEventListener('click', closeSourcesModal);
  document.getElementById('modal-sources').addEventListener('click', (e) => { if (e.target.id === 'modal-sources') closeSourcesModal(); });

  document.getElementById('btn-whatsapp').addEventListener('click', openWhatsAppModal);
  document.getElementById('close-whatsapp').addEventListener('click', closeWhatsAppModal);
  document.getElementById('modal-whatsapp').addEventListener('click', (e) => { if (e.target.id === 'modal-whatsapp') closeWhatsAppModal(); });

  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeSourcesModal(); closeWhatsAppModal(); } });

  document.getElementById('btn-wa-copy').addEventListener('click', async () => {
    const text = buildWhatsAppText();
    try { await navigator.clipboard.writeText(text); } catch {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
    }
    showToast('WhatsApp ব্রিফিং কপি হয়েছে');
  });

  document.getElementById('form-add-source').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('src-name').value.trim();
    const url = document.getElementById('src-url').value.trim();
    const category = document.getElementById('src-cat').value.trim() || 'সাধারণ';
    if (!name || !url.startsWith('https://')) { showToast('সঠিক HTTPS RSS URL দিন'); return; }
    const newSrc = { id: String(Date.now()), name, url, category };
    state.customSources.push(newSrc);
    safeSetStorage('daily_brief_sources', state.customSources);
    e.target.reset();
    document.getElementById('src-cat').value = 'সাধারণ';
    renderSavedSourcesList();
    const ok = await fetchCustomFeed(newSrc);
    if (ok) { state.homeScope = 'custom'; switchPage('home'); renderHomeNews(); showToast('কাস্টম ফিড থেকে খবর লোড হয়েছে'); }
    else { showToast('সোর্স সেভ হয়েছে (ফিড এই মুহূর্তে লোড হয়নি)'); }
  });

  registerServiceWorker();
  detectAndFetchWeather(false);
  state.customSources.forEach((s) => fetchCustomFeed(s));
};

init();

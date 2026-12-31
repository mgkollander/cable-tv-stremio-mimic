// Runs in the browser. Builds every channel's schedule on your device, in your phone's time zone.
(function () {
// Cable TV simulation: 20 made-up channels with daily schedules.
// Schedules are deterministic (same for everyone, same every time you look that day).
const CHANNELS = [
  { num: 2,  call: 'LAFF', name: 'Laff Track',          type: 'series', genre: 'Comedy',      slot: 30, color: '#f5b700' },
  { num: 3,  call: 'TOON', name: 'Toonville',           type: 'series', genre: 'Animation',   slot: 30, color: '#ff6f3c' },
  { num: 4,  call: 'PRST', name: 'Prestige Drama',      type: 'series', genre: 'Drama',       slot: 60, color: '#8e7dff', minRating: 8 },
  { num: 5,  call: 'CASE', name: 'Case Files',          type: 'series', genre: 'Crime',       slot: 60, color: '#d64545' },
  { num: 6,  call: 'NBLA', name: 'Nebula',              type: 'series', genre: 'Sci-Fi',      slot: 60, color: '#28c2ff' },
  { num: 7,  call: 'MYST', name: 'Midnight Mystery',    type: 'series', genre: 'Mystery',     slot: 60, color: '#5a5fd6' },
  { num: 8,  call: 'REAL', name: 'Real World Network',  type: 'series', genre: 'Documentary', slot: 60, color: '#3fb950' },
  { num: 9,  call: 'QST',  name: 'Quest Channel',       type: 'series', genre: 'Adventure',   slot: 60, color: '#e3a008' },
  { num: 10, call: 'FLIX', name: 'Flix Prime',          type: 'movie',  genre: null,          themes: { 1: { name: 'Movie Monday' }, 4: { name: 'Throwback Thursday', yearTo: 1999 }, 0: { name: 'Sunday Night Spotlight', minRating: 8 } }, color: '#c41e3a', minRating: 7.5 },
  { num: 11, call: 'BLST', name: 'Blast!',              type: 'movie',  genre: 'Action',      themes: { 3: { name: 'Heist Wednesday', genre: 'Crime' } }, color: '#ff3b30' },
  { num: 12, call: 'FRGT', name: 'Fright Night',        type: 'movie',  genre: 'Horror',      themes: { 5: { name: 'Friday Fright Night', minRating: 7 }, 2: { name: 'Terror Classics Tuesday', yearTo: 1989 } }, color: '#7a0bc0' },
  { num: 13, call: 'HART', name: 'Heartline',           type: 'movie',  genre: 'Romance',     themes: { 6: { name: 'Saturday Date Night', minRating: 7 } }, color: '#ff5fa2' },
  { num: 14, call: 'FAM',  name: 'Family Room',         type: 'movie',  genre: 'Family',      themes: { 5: { name: 'Family Movie Night' } }, color: '#2ec4b6' },
  { num: 15, call: 'RTRO', name: 'Retroplex',           type: 'movie',  genre: null,          themes: { 3: { name: 'Black & White Wednesday', yearTo: 1959 } }, color: '#b08d57', yearTo: 1989 },
  { num: 16, call: 'RWND', name: 'Rewind 90s',          type: 'movie',  genre: null,          color: '#00d1b2', yearFrom: 1990, yearTo: 1999 },
  { num: 17, call: 'ANIM', name: 'Anima Studios',       type: 'movie',  genre: 'Animation',   themes: { 0: { name: 'Sunday Toon Cinema' } }, color: '#ffa94d' },
  { num: 18, call: 'EDGE', name: 'The Edge',            type: 'movie',  genre: 'Thriller',    themes: { 4: { name: 'Whodunit Thursday', genre: 'Mystery' } }, color: '#495057' },
  { num: 19, call: 'FRTR', name: 'Frontier',            type: 'movie',  genre: 'Western',     color: '#a0522d' },
  { num: 20, call: 'CHRN', name: 'Chronicle',           type: 'movie',  genre: 'History',     themes: { 1: { name: 'War Stories Monday', genre: 'War' } }, color: '#6c757d' },
  { num: 21, call: 'STAR', name: 'Starport Cinema',     type: 'movie',  genre: 'Sci-Fi',      themes: { 2: { name: 'Space Out Tuesday' } }, color: '#1e90ff' },
];

const DAY = 86400e3, MIN = 60e3, HOUR = 3600e3;
// TV days start at 6:00 AM local time on the computer running the addon.
const OFFSET = () => -new Date().getTimezoneOffset() * MIN;
const dayStart = d => d * DAY - OFFSET() + 6 * HOUR;
const dayIndex = t => Math.floor((t + OFFSET() - 6 * HOUR) / DAY);
const EPOCH_DAY = dayIndex(new Date(2026, 0, 5, 12).getTime()); // a Monday: week 0 starts here

function rng(seedStr) { // mulberry32 seeded from a string
  let h = 1779033703 ^ seedStr.length;
  for (const c of seedStr) { h = Math.imul(h ^ c.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function runtimeMin(m) {
  const s = String(m.runtime || ''); const h = /(\d+)\s*h/.exec(s), mm = /(\d+)\s*min/.exec(s);
  const v = (h ? +h[1] * 60 : 0) + (mm ? +mm[1] : 0); return v >= 60 && v <= 240 ? v : 110;
}
// Holidays: date windows (local time), the keyword used to find holiday movies/episodes,
// channels that go all-holiday all day, and channels that switch prime time to holiday movies.
function thanksgiving(y) { const d = new Date(y, 10, 1); return 1 + ((11 - d.getDay()) % 7) + 21; }
function holidayFor(t) {
  const x = new Date(t - 6 * HOUR), y = x.getFullYear(), md = (x.getMonth() + 1) * 100 + x.getDate();
  const tg = 1100 + thanksgiving(y);
  if (md >= 207 && md <= 214) return { id: 'valentine', label: "💘 Valentine's Week", kw: /valentine/i, search: 'valentine', allDay: [13], prime: [10] };
  if (md >= 1017 && md <= 1031) return { id: 'halloween', label: '🎃 Halloween Fright Fest', kw: /halloween|treehouse of horror/i, search: 'halloween', allDay: [12], prime: [10, 14, 17] };
  if (md >= tg - 3 && md <= tg) return { id: 'thanksgiving', label: '🦃 Thanksgiving', kw: /thanksgiving/i, search: 'thanksgiving', allDay: [], prime: [14] };
  if (md >= 1201 && md <= 1225) return { id: 'christmas', label: '🎄 Holiday Classics', kw: /christmas|xmas|holiday/i, search: 'christmas', allDay: [14, 13], prime: [10, 17] };
  if (md >= 1226 || md <= 101) return { id: 'newyear', label: "🎆 New Year's", kw: /new year/i, search: 'new year', allDay: [], prime: [10] };
  return null;
}

function hashInt(str) { return Math.floor(rng(str)() * 2 ** 31); }

function createCable(candidates, fetchMeta, searchPool, yearCatalog) {
  const pools = new Map(), days = new Map(), rosters = new Map(), epCache = new Map(), lists = new Map();
  // ---- realistic schedules for show channels ----
  async function roster(ch) { // fixed set of shows each show channel carries
    if (rosters.has(ch.num)) return rosters.get(ch.num);
    const items = [...await pool(ch)].sort((a, b) => a.id < b.id ? -1 : 1), rand = rng('roster:' + ch.num);
    const size = ch.slot === 30 ? 16 : 12, picks = [];
    while (items.length && picks.length < size) picks.push(items.splice(Math.floor(rand() * items.length), 1)[0]);
    const prime = [...picks].sort((a, b) => (parseFloat(b.imdbRating) || 0) - (parseFloat(a.imdbRating) || 0)).slice(0, 6);
    const r = { shows: picks, prime };
    if (picks.length) { rosters.set(ch.num, r); picks.forEach(m => episodes(m.id)); } // warm episode lists
    return r;
  }
  async function episodes(id) {
    if (!epCache.has(id)) epCache.set(id, Promise.resolve(fetchMeta('series', id)).then(meta => {
      const v = ((meta || {}).videos || []).filter(x => x.season > 0 && (!x.released || new Date(x.released) < new Date()))
        .sort((a, b) => a.season - b.season || (a.episode || a.number) - (b.episode || b.number));
      if (!v.length) epCache.delete(id);
      return v.map((x, i) => ({ id: x.id, season: x.season, episode: x.episode || x.number, title: x.name || x.title,
        released: x.released ? Date.parse(x.released) : 0, finale: !v[i + 1] || v[i + 1].season !== x.season }));
    }).catch(() => { epCache.delete(id); return []; }));
    return epCache.get(id);
  }
  // Weekly grid: weekday "strips" (same show same time every day), a prime-time lineup that differs
  // by night, and weekend marathons. Same grid every week, like a real channel.
  function weekGrid(ch, r) {
    const per = 1440 / ch.slot, grid = [];
    for (let w = 0; w < 7; w++) {
      let prev = null;
      for (let i = 0; i < per; i++) {
        const h = (6 + Math.floor(i * ch.slot / 60)) % 24, weekend = w >= 5;
        let list = r.shows, key;
        if (weekend && h >= 10 && h < 22) key = `mar:${ch.num}:${w}:${Math.floor((h - 10) / 4)}`;
        else if (h >= 19 && h < 23) { list = r.prime; key = `prime:${ch.num}:${w}:${i}`; }
        else key = `strip:${ch.num}:${ch.slot === 30 ? Math.floor(i / 2) : i}`; // half-hour shows air in pairs
        let k = hashInt(key) % list.length, m = list[k];
        if (!key.startsWith('mar') && !key.startsWith('strip') && prev && m.id === prev.id) m = list[(k + 1) % list.length];
        grid.push(m); prev = m;
      }
    }
    const perWeek = {}, ordinal = grid.map(m => (perWeek[m.id] = (perWeek[m.id] || 0) + 1) - 1);
    return { grid, perWeek, ordinal, per };
  }
  async function showDay(ch, d) {
    const r = await roster(ch); if (!r.shows.length) return [];
    if (!r.week) r.week = weekGrid(ch, r);
    const { grid, perWeek, ordinal, per } = r.week, rel = d - EPOCH_DAY;
    const w = ((rel % 7) + 7) % 7, week = Math.floor(rel / 7), slots = [];
    for (let i = 0; i < per; i++) {
      const g = w * per + i, m = grid[g], start = dayStart(d) + i * ch.slot * MIN;
      const airing = week * perWeek[m.id] + ordinal[g]; // counts up by one each time the show airs
      const eps = await Promise.race([episodes(m.id), new Promise(res => setTimeout(() => res(null), 50))]);
      let ep = eps && eps.length ? eps[((airing % eps.length) + eps.length) % eps.length] : null, tag = null;
      const hol = holidayFor(start), hEps = hol && eps ? eps.filter(e => hol.kw.test(e.title || '')) : [];
      if (hEps.length && hashInt('hol:' + m.id + ':' + airing) % 3 === 0) { ep = hEps[airing % hEps.length]; tag = hol.label + ' episode'; }
      const h = (6 + Math.floor(i * ch.slot / 60)) % 24;
      const block = w >= 5 && h >= 10 && h < 22 ? 'Weekend Marathon' : null;
      const slot = { start, end: start + ch.slot * MIN, type: 'series', id: m.id, name: m.name, poster: m.poster,
        background: m.background, year: m.releaseInfo, rating: m.imdbRating, description: m.description, airing,
        episode: ep && { season: ep.season, episode: ep.episode, title: ep.title }, videoId: ep && ep.id,
        badge: ep && episodeBadge(ep, start), block: tag || block };
      slots.push(slot);
    }
    return slots;
  }
  function episodeBadge(ep, at) {
    const fresh = ep.released && at - ep.released < 21 * DAY && at >= ep.released;
    if (ep.season === 1 && ep.episode === 1 && fresh) return 'SERIES PREMIERE';
    if (ep.episode === 1 && fresh) return 'SEASON PREMIERE';
    if (ep.finale && fresh) return 'SEASON FINALE';
    if (fresh) return 'NEW';
    return null;
  }
  // ---- realistic schedules for movie channels ----
  // Each list (a tier, a theme or a holiday) has a fixed shuffled order; each day continues further
  // along it, so a movie doesn't come back on that channel for weeks.
  async function list(key, loader) {
    if (!lists.has(key)) lists.set(key, Promise.resolve(loader()).then(withAvailability).then(items => {
      const r = rng('list:' + key), a = [...items].sort((x, y) => x.id < y.id ? -1 : 1);
      for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
      if (!a.length) lists.delete(key); return a;
    }).catch(() => { lists.delete(key); return []; }));
    return lists.get(key);
  }
  async function tiers(ch) {
    const all = [...await pool(ch)].sort((a, b) => (parseFloat(b.imdbRating) || 0) - (parseFloat(a.imdbRating) || 0));
    const n = all.length, top = Math.max(1, Math.ceil(n * 0.3));
    return {
      prime: await list(ch.num + ':prime', () => all.slice(0, top)),
      all: await list(ch.num + ':all', () => all),
    };
  }
  async function movieDay(ch, d) {
    const key = ch.num + ':' + d;
    if (days.has(key)) return days.get(key);
    const t0 = dayStart(d), primeAt = t0 + 14 * HOUR, end = dayStart(d + 1);
    const w = (((d - EPOCH_DAY) % 7) + 7) % 7, dow = (w + 1) % 7; // 0 = Sunday
    const tier = await tiers(ch); if (!tier.all.length) return [];
    const hol = holidayFor(t0 + 14 * HOUR), used = new Set(), slots = [];
    const holList = hol && (hol.allDay.includes(ch.num) || hol.prime.includes(ch.num))
      ? await list('hol:' + hol.id, () => searchPool('movie', hol.search)) : [];
    const theme = ch.themes && ch.themes[dow];
    const themeList = theme ? await list(ch.num + ':theme:' + dow, () => candidates('movie', {
      minRating: theme.minRating || ch.minRating || 6, yearFrom: theme.yearFrom || ch.yearFrom || 1900,
      yearTo: theme.yearTo || ch.yearTo || 2100, pool: 'mixed' }, theme.genre || ch.genre)) : [];
    // Network premieres: a recent movie joins a channel 6-18 months after the start of its release year.
    // It debuts at 8 PM with a PREMIERE label, then joins the normal rotation with no label.
    // m.avail = digital release date (set for recent movies). Premiere is 3-12 months after it.
    const premDay = m => m.avail ? dayIndex(m.avail) + 90 + hashInt('prem:' + ch.num + ':' + m.id) % 275 : -Infinity;
    const premieres = (await pool(ch)).filter(m => premDay(m) === d);
    const cursors = {};
    function next(name, arr, perDay, maxLen) {
      if (!arr.length) return null;
      cursors[name] = cursors[name] ?? ((d * perDay) % arr.length);
      for (let k = 0; k < Math.min(arr.length, 40); k++) {
        const m = arr[(cursors[name] + k) % arr.length];
        if (used.has(m.id) || premDay(m) >= d || (maxLen && slotLen(m) > maxLen)) continue;
        cursors[name] += k + 1; used.add(m.id); return m;
      }
      return null;
    }
    const slotLen = m => Math.ceil(runtimeMin(m) / 30) * 30;
    function add(t, m, block, badge) {
      const len = m ? slotLen(m) : null;
      slots.push({ start: t, end: t + len * MIN, type: 'movie', id: m.id, name: m.name, poster: m.poster,
        background: m.background, year: m.releaseInfo, rating: m.imdbRating, description: m.description, block, badge });
      return t + len * MIN;
    }
    function filler(t, until) { slots.push({ start: t, end: until, type: 'movie', id: null, name: 'Paid Programming' }); return until; }
    function fill(t, until, name, arr, perDay, block) {
      while (t < until) {
        const m = next(name, arr, perDay, (until - t) / MIN);
        if (!m) return filler(t, until);
        t = add(t, m, block, null);
      }
      return t;
    }
    const allDay = hol && hol.allDay.includes(ch.num) && holList.length;
    let t = t0;
    // daytime: 6 AM until 8 PM
    t = allDay ? fill(t, primeAt, 'hol', holList, 6, hol.label) : fill(t, primeAt, 'all', tier.all, 14, null);
    // prime time: 8 PM movie (double feature Fri/Sat), themed nights, holiday movies
    const usePrimeHol = hol && hol.prime.includes(ch.num) && holList.length;
    const [pName, pList, pBlock] = allDay || usePrimeHol ? ['hol', holList, hol.label]
      : themeList.length ? ['theme', themeList, theme.name] : ['prime', tier.prime, null];
    for (const m of premieres.slice(0, 2)) { used.add(m.id); t = add(t, m, 'Network Premiere', 'PREMIERE'); }
    const features = premieres.length ? 0 : dow === 5 || dow === 6 ? 2 : 1;
    for (let f = 0; f < features && t < end - 3 * HOUR; f++) {
      const m = next(pName, pList, features, null) || next('prime', tier.prime, 1, null); if (!m) break;
      t = add(t, m, features === 2 ? (pBlock ? pBlock + ' · ' : '') + `Double Feature (${f + 1} of 2)` : pBlock || 'Prime Time Movie', null);
    }
    // overnight until 6 AM
    fill(t, end, allDay ? 'hol' : 'all', allDay ? holList : tier.all, 14, allDay ? hol.label : 'Late Night');
    days.set(key, slots);
    return slots;
  }
  // Recent movies: look up when they came out digitally (DVD/digital date, or about 3 months
  // after the theater date). Movies that aren't out digitally yet never air.
  const availCache = new Map();
  async function withAvailability(items) {
    if (!items.length || items[0].type === 'series') return items;
    const recent = new Date().getFullYear() - 1;
    await Promise.all(items.map(async m => {
      const y = parseInt(m.releaseInfo, 10); if (!(y >= recent)) return;
      if (!availCache.has(m.id)) availCache.set(m.id, Promise.resolve(fetchMeta('movie', m.id)).then(meta => {
        const dvd = meta && Date.parse(meta.dvdRelease || ''), rel = meta && Date.parse(meta.released || '');
        return dvd || (rel ? rel + 90 * DAY : new Date(y, 11, 31).getTime() + 90 * DAY);
      }).catch(() => new Date(y, 11, 31).getTime() + 90 * DAY));
      m.avail = await availCache.get(m.id);
    }));
    return items;
  }
  // Movie library: every channel's genre lists plus the most popular movies of every year since 1950.
  // Each movie gets ONE home channel (picked at random among the channels it fits), so the same
  // movie isn't playing on several channels.
  let library = null;
  const genresOf = m => m.genres || m.genre || null;
  const fits = (ch, m) => {
    const r = parseFloat(m.imdbRating) || 0, y = parseInt(m.releaseInfo, 10) || 0;
    if (r < (ch.minRating || 6) || (ch.yearFrom && y < ch.yearFrom) || (ch.yearTo && (!y || y > ch.yearTo))) return false;
    if (!ch.genre) return true;
    const g = genresOf(m); return g ? g.includes(ch.genre) : (m.src || []).includes(ch.num);
  };
  function movieLibrary() {
    if (library) return library;
    const movieChans = CHANNELS.filter(c => c.type === 'movie');
    library = (async () => {
      const byId = new Map(), addAll = (list, num) => list.forEach(m => {
        const e = byId.get(m.id) || Object.assign({}, m, { src: [] }); if (num) e.src.push(num); byId.set(m.id, e); });
      const genreLists = await Promise.all(movieChans.map(c => candidates('movie', { minRating: 0, yearFrom: 1900, yearTo: 2100 }, c.genre)));
      genreLists.forEach((l, i) => addAll(l, movieChans[i].num));
      const years = []; for (let y = new Date().getFullYear() - 2; y >= 1950; y--) years.push(y);
      (await Promise.all(years.map(y => yearCatalog(y)))).forEach(l => addAll(l));
      const home = new Map();
      for (const m of byId.values()) {
        const ok = movieChans.filter(c => fits(c, m));
        if (ok.length) home.set(m.id, ok[hashInt('home:' + m.id) % ok.length].num);
      }
      return { movies: [...byId.values()], home };
    })();
    return library;
  }
  async function pool(ch) {
    if (ch.type === 'movie' && !pools.has(ch.num)) pools.set(ch.num, movieLibrary()
      .then(L => L.movies.filter(m => L.home.get(m.id) === ch.num))
      .then(withAvailability)
      .then(p => { if (!p.length) { pools.delete(ch.num); library = null; } return p; }));
    if (!pools.has(ch.num)) pools.set(ch.num, candidates(ch.type, {
      minRating: ch.minRating || 6, yearFrom: ch.yearFrom || 1900, yearTo: ch.yearTo || 2100, pool: 'mixed' }, ch.genre)
      .then(withAvailability)
      .then(p => { if (!p.length) pools.delete(ch.num); return p; }));
    return pools.get(ch.num);
  }
  async function day(ch, d) { // schedule for one 24h block (UTC day index d)
    if (ch.type === 'series' && ch.schedule !== 'random') return showDay(ch, d);
    if (ch.type === 'movie' && ch.schedule !== 'random') return movieDay(ch, d);
    const key = ch.num + ':' + d;
    if (days.has(key)) return days.get(key);
    const items = await pool(ch), rand = rng(key), slots = [];
    let t = dayStart(d), last = [];
    while (t < dayStart(d + 1)) {
      let m = items.length ? items[Math.floor(rand() * items.length)] : null;
      for (let k = 0; m && last.includes(m.id) && k < 5; k++) m = items[Math.floor(rand() * items.length)];
      let len = ch.slot || Math.ceil((runtimeMin(m || {})) / 30) * 30;
      if (ch.type === 'series' && m && rand() < 0.35) len = ch.slot; // occasional back-to-back
      const slot = { start: t, end: t + len * MIN, type: ch.type, seed: rand(),
        id: m ? m.id : null, name: m ? m.name : 'Paid Programming', poster: m && m.poster, background: m && m.background,
        year: m && m.releaseInfo, rating: m && m.imdbRating, description: m && m.description };
      slots.push(slot); t = slot.end;
      if (m) { last.push(m.id); last = last.slice(-6); }
    }
    if (items.length) days.set(key, slots);
    return slots;
  }
  async function range(ch, from, to) {
    const out = [];
    for (let d = dayIndex(from) - 1; d <= dayIndex(to); d++)
      for (const s of await day(ch, d)) if (s.end > from && s.start < to) out.push(s);
    return out;
  }
  async function guide(from, hours) {
    const to = from + hours * 3600e3;
    return Promise.all(CHANNELS.map(async ch => ({ ...ch, slots: (await range(ch, from, to)).map(({ seed, ...s }) => s) })));
  }
  async function tune(num, now) {
    const ch = CHANNELS.find(c => c.num === num); if (!ch) return null;
    const [s] = await range(ch, now, now + 1); if (!s) return null;
    let episode = null, link = s.id ? `stremio:///detail/${s.type}/${s.id}` : null;
    if (s.type === 'series' && s.id && s.airing !== undefined) {
      const eps = await episodes(s.id);
      const v = eps.length ? eps[((s.airing % eps.length) + eps.length) % eps.length] : null;
      if (s.videoId) link = `stremio:///detail/series/${s.id}/${encodeURIComponent(s.videoId)}`;
      else if (v) link = `stremio:///detail/series/${s.id}/${encodeURIComponent(v.id)}`;
      episode = s.episode || (v && { season: v.season, episode: v.episode, title: v.title });
    } else if (s.type === 'series' && s.id) {
      const vids = ((await fetchMeta('series', s.id)) || {}).videos || [];
      const eligible = vids.filter(v => v.season > 0 && (!v.released || new Date(v.released) < new Date()));
      const v = eligible[Math.floor(s.seed * eligible.length)];
      if (v) { episode = { season: v.season, episode: v.episode || v.number, title: v.name || v.title };
        link = `stremio:///detail/series/${s.id}/${encodeURIComponent(v.id)}`; }
    }
    const { seed, ...slot } = s;
    return { channel: ch, slot, episode, link, now };
  }
  return { CHANNELS, guide, tune, warm: () => Promise.all(CHANNELS.map(c => c.type === 'series' ? roster(c) : pool(c))),
    warmEpisodes: () => Promise.all(CHANNELS.filter(c => c.type === 'series').map(c => roster(c).then(r => Promise.all(r.shows.map(m => episodes(m.id))))))  };
}
window.Cable = { createCable, CHANNELS };

})();

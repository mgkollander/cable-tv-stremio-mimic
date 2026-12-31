// Gets movie & show info straight from Stremio's public catalog (Cinemeta).
(function () {
  const CINEMETA = 'https://v3-cinemeta.strem.io';
  const mem = new Map();
  let active = 0; const queue = [];
  function limit(fn) { return new Promise((res, rej) => { const run = () => { active++; fn().then(res, rej).finally(() => { active--; queue.length && queue.shift()(); }); };
    active < 6 ? run() : queue.push(run); }); }
  async function getJSON(url) {
    if (mem.has(url)) return mem.get(url);
    const p = limit(async () => { const r = await fetch(url); if (!r.ok) throw new Error(r.status); return r.json(); })
      .catch(e => { mem.delete(url); throw e; });
    mem.set(url, p); return p;
  }
  const slim = m => ({ id: m.id, type: m.type, name: m.name, poster: m.poster, background: m.background, releaseInfo: m.releaseInfo,
    imdbRating: m.imdbRating, runtime: m.runtime, genres: m.genres || m.genre, description: m.description && m.description.slice(0, 400) });
  async function cinemeta(type, list, genre, skip, search) {
    const extras = [search && `search=${encodeURIComponent(search)}`, genre && `genre=${encodeURIComponent(genre)}`, skip && `skip=${skip}`].filter(Boolean).join('&');
    try { return ((await getJSON(`${CINEMETA}/catalog/${type}/${list}${extras ? '/' + extras : ''}.json`)).metas || []).map(slim); }
    catch { return []; }
  }
  async function candidates(type, cfg, genre) {
    const jobs = [];
    for (const list of ['top', 'imdbRating']) for (let skip = 0; skip < 300; skip += 100) jobs.push(cinemeta(type, list, genre, skip));
    const seen = new Map();
    for (const m of (await Promise.all(jobs)).flat()) if (m && /^tt\d+$/.test(m.id) && !seen.has(m.id)) seen.set(m.id, m);
    return [...seen.values()].filter(m => {
      const rating = parseFloat(m.imdbRating) || 0, year = parseInt(String(m.releaseInfo || '').slice(0, 4), 10);
      if (rating < cfg.minRating) return false;
      if (year && (year < cfg.yearFrom || year > cfg.yearTo)) return false;
      if (!year && (cfg.yearFrom > 1900 || cfg.yearTo < 2100)) return false;
      return true;
    });
  }
  async function fetchMeta(type, id) { try { return (await getJSON(`${CINEMETA}/meta/${type}/${id}.json`)).meta; } catch { return null; } }
  async function searchPool(type, q) { return (await cinemeta(type, 'top', null, null, q)).filter(m => /^tt\d+$/.test(m.id)); }
  // Most popular movies of one year (two pages).
  async function yearCatalog(y) {
    const l = (await Promise.all([0, 100].map(skip => cinemeta('movie', 'year', String(y), skip)))).flat();
    return l.filter(m => /^tt\d+$/.test(m.id));
  }
  window.Data = { candidates, fetchMeta, searchPool, yearCatalog };
})();

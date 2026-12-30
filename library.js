'use strict';

// PhimAPI adapter. Stable identifiers remain readable from an existing Stremio library.
const axios = require('axios');
const phim = 'https://phimapi.com';
const genres = {
  'hanh-dong': 'Hành động', 'phieu-luu': 'Phiêu lưu', 'hai-huoc': 'Hài hước',
  'tinh-cam': 'Tình cảm', 'chinh-kich': 'Chính kịch', 'tam-ly': 'Tâm lý',
  'gia-dinh': 'Gia đình', 'hoat-hinh': 'Hoạt hình', 'tre-em': 'Trẻ em',
  'hinh-su': 'Hình sự', 'bi-an': 'Bí ẩn', 'kinh-di': 'Kinh dị',
  'vien-tuong': 'Viễn tưởng', 'khoa-hoc': 'Khoa học', 'than-thoai': 'Thần thoại',
  'co-trang': 'Cổ trang', 'vo-thuat': 'Võ thuật', 'chien-tranh': 'Chiến tranh',
  'the-thao': 'Thể thao', 'hoc-duong': 'Học đường', 'am-nhac': 'Âm nhạc',
  'tai-lieu': 'Tài liệu', 'kinh-dien': 'Kinh điển', 'phim-18': 'Phim 18+',
  'lich-su': 'Lịch sử', 'mien-tay': 'Miền Tây', 'phim-ngan': 'Phim ngắn'
};

const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const types = new Set(['movie', 'series']);
const caches = new Map();
const inflight = new Map();
let paused = 0;
async function download(url) {
  const item = caches.get(url);
  if (item?.until > Date.now()) return item.data;
  if (inflight.has(url)) return inflight.get(url);
  if (inflight.size >= 16 || (url.startsWith(phim + '/') && paused > Date.now())) {
    throw Error('Busy');
  }
  const job = axios.get(url, {
    timeout: 4100, signal: AbortSignal.timeout(4200), maxRedirects: 0,
    responseType: 'json', maxContentLength: 4 * 1024 * 1024
  }).then(({data}) => {
    if (!data || typeof data !== 'object' || data.status === false) throw Error('No result');
    caches.delete(url);
    while (caches.size >= 80) caches.delete(caches.keys().next().value);
    caches.set(url, {data, until: Date.now() + 120000});
    return data;
  }).catch(err => {
    if (url.startsWith(phim + '/') && err.response?.status === 429) paused = Date.now() + 8000;
    throw Error('Provider unavailable');
  }).finally(() => inflight.delete(url));
  inflight.set(url, job);
  return job;
}

function plain(v) {
  return String(v ?? '').replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ')
    .replace(/&amp;/gi,'&').replace(/\s+/gu,' ').trim().slice(0, 4000);
}
function fold(v) {
  return plain(v).toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'')
    .replace(/đ/g,'d').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
function picture(path) {
  if (!path) return;
  try {
    const u = new URL(path, 'https://phimimg.com/');
    if (u.protocol === 'https:' && !u.username && !u.password && !u.port &&
        /(^|\.)(phimimg\.com|phimapi\.com|tmdb\.org)$/.test(u.hostname)) return u.href;
  } catch {}
}
function medium(m) {
  if (m?.type === 'series' || m?.type === 'tvshows') return 'series';
  if (m?.type === 'single') return 'movie';
  if (m?.tmdb?.type === 'movie' || m?.tmdb?.type === 'tv') return m.tmdb.type === 'tv' ? 'series' : 'movie';
  if (/^full$/i.test(m?.episode_current)) return 'movie';
  if (/^tap \d/.test(fold(m?.episode_current)) || parseInt(m?.episode_total, 10) > 1) return 'series';
}
function seasonOf(m) {
  const n = Number(m.tmdb?.season);
  if (Number.isSafeInteger(n) && n > 0) return n;
  const found = fold([m.name,m.origin_name,m.slug].join(' ')).match(/\b(?:phan|season|ss|s) ?(\d{1,3})\b/);
  return Number(found?.[1]) || 1;
}

function episodeOf(part) {
  for (const value of [part.name, part.slug]) {
    const match = /^(?:(?:tap|ep|episode|e) *)?0*(\d{1,5})(?: (?:end|final|cuoi|het|hd|full))?$/.exec(fold(value));
    if (match && Number(match[1]) > 0) return Number(match[1]);
  }
}

// Join by episode identity, never by the same array offset on another server.
// Use the longest edition as the original index, then append missing episodes.
function chapters(servers) {
  const rows = new Map();
  const lists = (Array.isArray(servers) ? servers : []).filter(s => Array.isArray(s?.server_data))
    .sort((a,b) => b.server_data.length - a.server_data.length);
  for (const server of lists) {
    for (const part of server.server_data) {
      if (!part) continue;
      const number = episodeOf(part);
      const key = number ? 'ep:' + number : fold(part.name || part.slug);
      if (!key) continue;
      if (!rows.has(key)) rows.set(key, {number, name: plain(part.name), variants: []});
      rows.get(key).variants.push({part, server});
    }
  }
  return [...rows.values()];
}
function seriesData(movie, episodes, index) {
  const rows = chapters(episodes);
  const row = rows[index];
  return {season: seasonOf(movie), episode: row?.number, hasNext: !!row && !!rows[index + 1]};
}

function card(m, type) {
  return {
    type, id: 'kkphim:' + m.slug, name: plain(m.name || m.origin_name),
    poster: picture(m.poster_url), background: picture(m.thumb_url),
    releaseInfo: m.year ? String(m.year) : undefined,
    description: plain(m.content || m.origin_name)
  };
}
function edition(server) {
  const name = fold(server.server_name);
  if (name.includes('thuyet minh')) return 'Thuyết Minh';
  if (name.includes('long tieng')) return 'Lồng Tiếng';
  if (/viet ?sub|phu de/.test(name)) return 'Vietsub';
  return 'Gốc';
}
function format(quality) {
  const q = fold(quality);
  if (/\b(?:uhd|4k|2160p?)\b/.test(q)) return '4K';
  if (/\b(?:fhd|full hd|1080p?)\b/.test(q)) return '1080p';
  if (/\b(?:hd|720p?)\b/.test(q)) return '720p';
  if (/\b480p?\b/.test(q)) return '480p';
  return '';
}
function playable(value) {
  try {
    const u = new URL(value);
    if (u.protocol === 'https:' && !u.port && !u.username && !u.password &&
        u.pathname.endsWith('.m3u8') &&
        /(?:^|\.)(?:kvp\d+\.com|kkphimplayer\d+\.com|phim1280\.tv)$/i.test(u.hostname)) return u.href;
  } catch {}
}
const known = {
  tt1375666: {type:'movie', name:'Inception', year:2010, tmdb:27205, key:'ke-danh-cap-giac-mo'},
  tt12042730: {type:'movie', name:'Project Hail Mary', year:2026, tmdb:687163, key:'thoat-khoi-tan-the'},
  tt0903747: {type:'series', name:'Breaking Bad', year:2008, years:[2008,2009,2010,2011,2012], tmdb:1396, key:'tap-lam-nguoi-xau-phan-'}
};
function matches(m, target, season) {
  if (!m || (medium(m) && medium(m) !== target.type)) return false;
  if (season && seasonOf(m) !== season) return false;
  const imdb = /^tt\d+$/.test(m.imdb?.id) ? m.imdb.id : null;
  const tmdb = Number(m.tmdb?.id) || null;
  if (imdb && target.imdb && imdb !== target.imdb) return false;
  if (tmdb && target.tmdb && Number(target.tmdb) !== tmdb) return false;
  if ((imdb && imdb === target.imdb) || (tmdb && Number(target.tmdb) === tmdb)) return true;
  if (!fold(target.name) || !target.year || Number(m.year) !== target.year) return false;
  return [m.name, m.origin_name].some(t =>
    fold(t).replace(/ *(?:season|phan|ss) \d+$/, '') === fold(target.name));
}

function createLibrary(read = download) {
  async function detail(key) {
    if (typeof key !== 'string' || !slug.test(key) || key.length > 240) throw Error('Invalid film identifier');
    const record = await read(phim + '/phim/' + key);
    if (record?.movie?.slug !== key) throw Error('Unexpected response');
    const m = record.movie;
    if (!m.imdb?.id && !m.tmdb?.id) {
      for (const [imdb, alias] of Object.entries(known)) {
        const season = alias.type === 'series' ? seasonOf(m) : undefined;
        if (key !== alias.key + (season || '')) continue;
        if (matches(m, {...alias,year:season ? alias.years[season-1] : alias.year}, season)) {
          return {...record,movie:{...m,imdb:{id:imdb}}};
        }
      }
    }
    return record;
  }

  const mixed = new Map();
  async function catalog({type, id, extra = {}}) {
    if (!types.has(type)) return {metas: []};
    const category = typeof id === 'string' && id.startsWith('genre-') ? id.slice(6) : '';
    if (id !== 'kkphim-' + type && !Object.hasOwn(genres, category)) return {metas: []};
    const offset = Number(extra.skip || 0);
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000) return {metas: []};
    const query = plain(extra.search).slice(0, 150);
    const path = query ? 'tim-kiem' : category ? 'the-loai/' + category :
      'danh-sach/' + (type === 'movie' ? 'phim-le' : 'phim-bo');
    const size = 24;
    const page = Math.floor(offset / size) + 1;
    const fetchPage = async n => {
      const params = new URLSearchParams({page: String(n), limit: String(size)});
      if (query) params.set('keyword', query);
      const o = await read(phim + '/v1/api/' + path + '?' + params).catch(() => null);
      const data = o?.data;
      if (Number(data?.params?.pagination?.totalPages) < n) return [];
      if (data?.params?.pagination?.currentPage && Number(data.params.pagination.currentPage) !== n) return [];
      return Array.isArray(data?.items) ? data.items : [];
    };
    // For mixed feeds the offset counts the returned items after filtering.
    // Continue scanning from the last provider page, with bounded work per call.
    if (query || category) {
      const cacheKey = JSON.stringify([type, category, query]);
      let cursor = mixed.get(cacheKey);
      if (!cursor || cursor.expires < Date.now()) {
        cursor = {page:1, metas:[], seen:new Set(), expires:Date.now()+120000};
        if (mixed.size >= 24) mixed.delete(mixed.keys().next().value);
        mixed.set(cacheKey, cursor);
      }
      for (let count=0; count<5 && !cursor.done && cursor.metas.length<offset+size; count++) {
        const requested = cursor.page;
        const source = await fetchPage(requested);
        if (requested !== cursor.page) continue;
        if (!source.length) break;
        for (const row of source) {
          if (!slug.test(row?.slug || '') || !row.name || cursor.seen.has(row.slug)) continue;
          if (medium(row) !== type) continue;
          if (category && query && !row.category?.some(g=>g.slug===category)) continue;
          cursor.seen.add(row.slug);
          cursor.metas.push(card(row,type));
        }
        cursor.done = source.length < size || cursor.page >= 500;
        cursor.page++;
      }
      return {metas:cursor.metas.slice(offset,offset+size)};
    }
    const items = await fetchPage(page);
    const start = offset % size;
    const rows = items.slice(start, start + size);
    if (start && items.length === size) rows.push(...(await fetchPage(page + 1)).slice(0, start));
    const unique = new Map();
    for (const row of rows) {
      if (!slug.test(row?.slug || '') || !row.name || unique.has(row.slug)) continue;
      const kind = medium(row);
      if (kind && kind !== type) continue;
      unique.set(row.slug, card(row, type));
    }
    return {metas: [...unique.values()]};
  }

  async function meta({type, id}) {
    const key = /^kkphim:([-\da-z]+)$/.exec(id)?.[1];
    if (!key || !types.has(type)) return {meta: null};
    const result = await detail(key).catch(() => null);
    const m = result?.movie;
    if (!m || (medium(m) && medium(m) !== type)) return {meta: null};
    const info = card(m, type);
    info.genres = (m.category || []).map(g => plain(g.name)).filter(Boolean);
    if (m.time) info.runtime = plain(m.time);
    if (Array.isArray(m.actor)) info.cast = m.actor.map(plain).filter(Boolean);
    if (Array.isArray(m.director)) info.director = m.director.map(plain).filter(Boolean);
    if (type === 'series') {
      const list = chapters(result.episodes);
      let last = list.reduce((max, ch) => Math.max(max, ch.number || 0), 0);
      info.videos = list.map((ch, index) => ({
        id: id + ':' + index, season: seasonOf(m), episode: ch.number || ++last,
        title: ch.number ? 'Tập ' + ch.number : ch.name, thumbnail: info.background
      })).sort((a,b) => a.episode - b.episode);
    }
    return {meta: info};
  }

  async function external(type, key, season) {
    const byImdb = key.startsWith('tt');
    const aliasId = byImdb ? key : Object.keys(known).find(k =>
      known[k].tmdb === Number(key) && known[k].type === type);
    const fallback = known[aliasId];
    if (fallback && fallback.type !== type) return;
    const target = byImdb ? {...fallback, type, imdb:key} : {...fallback, type, imdb:aliasId, tmdb:Number(key)};
    if (fallback?.years && season) target.year = fallback.years[season-1];
    const api = byImdb ? 'imdb/title/' + key + '?type=' + (type === 'series' ? 'tv' : 'movie') : 'tmdb/' + (type === 'movie' ? 'movie/' : 'tv/') + key;
    const first = await read(phim + '/' + api).catch(() => null);
    const check = record => record?.episodes?.length && matches(record.movie, target, season);
    if (check(first)) return first;
    if (fallback) {
      const candidate = await detail(fallback.key + (season || '')).catch(() => null);
      if (check(candidate)) return candidate;
    }
    if (byImdb && !fallback) {
      const ref = await read('https://v3-cinemeta.strem.io/meta/' + type + '/' + key + '.json').catch(() => null);
      if (ref?.meta?.id !== key) return;
      target.name = ref.meta.name;
      const firstEpisode = ref.meta.videos?.find(ep => ep.season === season && ep.released);
      target.year = parseInt(firstEpisode?.released || ref.meta.year || ref.meta.releaseInfo, 10);
      target.tmdb = Number(ref.meta.moviedb_id || ref.meta.tmdb_id) || undefined;
      if (check(first)) return first;
    }
    if (byImdb && target.tmdb) {
      const candidate = await read(phim + '/tmdb/' + (type === 'series' ? 'tv/' : 'movie/') + target.tmdb).catch(() => null);
      if (check(candidate)) return candidate;
    }
    const title = target.name || plain(first?.movie?.origin_name)
      .replace(/\s*[(](?:season|phần|mùa)\s+\d+[)]$/i,'');
    if (!fold(title)) return;
    const hits = await read(phim + '/v1/api/tim-kiem?limit=24&keyword=' + encodeURIComponent(title)).catch(() => null);
    const options = (hits?.data?.items || []).filter(row => matches(row, target, season)).slice(0,3);
    for (const row of options) {
      const candidate = await detail(row.slug).catch(() => null);
      if (check(candidate)) return candidate;
    }
  }

  async function primary({type,id}) {
    const empty = {streams: []};
    if (!types.has(type) || typeof id !== 'string' || id.length > 270) return empty;
    const local = /^kkphim:([a-z0-9-]+)(?::(\d{1,5}))?$/.exec(id);
    const foreign = /^(tt\d{5,12}|tmdb:\d{1,12})(?::([1-9]\d{0,3}):([1-9]\d{0,4}))?$/.exec(id);
    const identifier = local || foreign;
    if (!identifier || (type === 'series') !== !!identifier[2]) return empty;
    const result = local ? await detail(local[1]).catch(() => null) :
      await external(type, foreign[1].replace(/^tmdb:/,''), Number(foreign[2]) || undefined);
    const m = result?.movie;
    if (!m || !Array.isArray(result.episodes) || (medium(m) && medium(m) !== type)) return empty;
    let choices;
    if (type === 'series') {
      const rows = chapters(result.episodes);
      const row = local ? rows[Number(local[2])] : rows.find(r => r.number === Number(foreign[3]));
      choices = row?.variants || [];
    } else {
      choices = result.episodes.map(server => ({server, part: server.server_data?.[0]}));
    }
    const sources = new Map();
    for (const {part, server} of choices) {
      const url = playable(part?.link_m3u8);
      if (!url || sources.has(url)) continue;
      sources.set(url, {
        name: [plain(m.name || m.origin_name), m.year].filter(Boolean).join(' • '),
        title: ['Goose Film', edition(server), format(m.quality)].filter(Boolean).join(' • '),
        url
      });
      if (sources.size >= 12) break;
    }
    return {streams: Array.from(sources.values())};
  }
  return {catalog,meta,detail,primary};
}

module.exports = {...createLibrary(), seriesData, genres, createLibrary};

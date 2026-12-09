'use strict';
const BASE = 'https://api.themoviedb.org/3';
const IMAGE = 'https://image.tmdb.org/t/p/w500';
const KEY = () => process.env.TMDB_API_KEY || '';

async function request(path) {
  const key = KEY();
  if (!key) return null;
  let last;
  for (let attempt = 0; attempt < 3; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const response = await fetch(`${BASE}${path}${path.includes('?') ? '&' : '?'}api_key=${encodeURIComponent(key)}&language=ar-SA`, {
        headers: { Accept: 'application/json', 'User-Agent': 'CinemaPlatform/5.0' }, signal: controller.signal,
      });
      if (response.status === 429 || response.status >= 500) {
        const retryAfter = Math.min(Number(response.headers.get('retry-after')) || (attempt + 1), 4);
        if (attempt < 2) { await new Promise(resolve => setTimeout(resolve, retryAfter * 1000)); continue; }
      }
      if (!response.ok) throw new Error(`TMDB HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      last = error;
      if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 300 * (attempt + 1)));
    } finally { clearTimeout(timer); }
  }
  throw last || new Error('TMDB unavailable');
}
function normalize(item, kind) {
  const tv = kind === 'tv';
  const title = tv ? item.name : item.title;
  return {
    id: `tmdb:${kind}:${item.id}`, source: 'tmdb', tmdbId: item.id, tmdbType: kind,
    title: title || '', type: tv ? 'مسلسل' : 'فيلم', year: String((tv ? item.first_air_date : item.release_date) || '').slice(0, 4),
    desc: item.overview || '', poster: item.poster_path ? IMAGE + item.poster_path : null,
    backdrop: item.backdrop_path ? `https://image.tmdb.org/t/p/w1280${item.backdrop_path}` : null,
    rating: Number.isFinite(item.vote_average) ? item.vote_average : null,
    genreIds: Array.isArray(item.genre_ids) ? item.genre_ids : [], playable: false,
    availability: 'metadata_available', license: 'بيانات وصفية فقط — TMDB',
  };
}
async function search(query) {
  if (!KEY()) return [];
  const q = encodeURIComponent(query);
  const results = await Promise.allSettled([
    request(`/search/movie?query=${q}&include_adult=false`),
    request(`/search/tv?query=${q}&include_adult=false`),
  ]);
  return results.flatMap((r, index) => r.status === 'fulfilled' && r.value?.results
    ? r.value.results.map(item => normalize(item, index ? 'tv' : 'movie')) : []);
}
async function trending() {
  if (!KEY()) return [];
  const result = await request('/trending/all/week');
  return (result?.results || []).map(item => normalize(item, item.media_type === 'tv' ? 'tv' : 'movie'));
}
async function details(kind, id) {
  if (!KEY()) return null;
  const result = await request(`/${kind}/${encodeURIComponent(id)}?append_to_response=credits`);
  if (!result) return null;
  const normalized = normalize(result, kind);
  normalized.genres = (result.genres || []).map(genre => genre.name);
  normalized.cast = [];
  if (Array.isArray(result.credits?.cast)) normalized.cast = result.credits.cast.slice(0, 12).map(person => person.name);
  normalized.sourceAttribution = 'TMDB';
  return normalized;
}
module.exports = { search, trending, details, normalize, enabled: () => Boolean(KEY()) };

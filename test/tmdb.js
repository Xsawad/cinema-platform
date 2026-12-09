'use strict';
const assert = require('assert');
const tmdb = require('../server/lib/sources/tmdb');

const movie = tmdb.normalize({
  id: 42, title: 'Example Film', release_date: '2020-01-01',
  poster_path: '/poster.jpg', backdrop_path: '/backdrop.jpg', vote_average: 7.4,
  genre_ids: [18], overview: 'metadata only',
}, 'movie');
assert.strictEqual(movie.id, 'tmdb:movie:42');
assert.strictEqual(movie.source, 'tmdb');
assert.strictEqual(movie.playable, false);
assert.strictEqual(movie.videoUrl, undefined);
assert.strictEqual(movie.availability, 'metadata_available');
assert.match(movie.poster, /image\.tmdb\.org/);
console.log('✔ TMDB normalization is metadata-only');

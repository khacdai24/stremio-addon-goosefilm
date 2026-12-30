'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const { prepare, filterVod, mountHls } = require('../hls');

const base = 'https://a.kvp1226.com/film/720p/list.m3u8';
const insert = [
  '#EXT-X-DISCONTINUITY', '#EXT-X-KEY:METHOD=NONE',
  ...[5.833,2.733,4.167,4.7,4.7,2.0,5.2,3.367,2.0].flatMap((n,i) =>
    ['#EXTINF:' + n + ',', '/v9/d3b54219ece57fa7c8af6d2076384ce0/segment_000' + (i+1) + '.ts']),
  '#EXT-X-DISCONTINUITY'
].join('\n');
const start = '#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:4,\na.ts?keep=1';
const finish = '#EXTINF:5,\n/film/b.ts\n#EXT-X-ENDLIST';
const media = [start,insert,finish].join('\n');
const master = '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=3500000\n720p/list.m3u8';

test('remove just the known insert and join both original segments', () => {
  const result = filterVod(media.replaceAll('\n','\r\n'),base);
  assert.equal(result.removed,1);
  assert.equal(result.text, start.replace('a.ts','https://a.kvp1226.com/film/720p/a.ts') + '\n' +
      finish.replace('/film/b.ts','https://a.kvp1226.com/film/b.ts') + '\n');
  assert.equal(filterVod(result.text,base),null);
});

test('preserve unrelated transitions and handle repeated inserts', () => {
  const changed = [start,insert,'#EXTINF:3,\nmid.ts\n#EXT-X-DISCONTINUITY\n#EXTINF:3,\nconvertv9/next.ts',insert,finish].join('\n');
  const result = filterVod(changed,base);
  assert.equal(result.removed,2);
  assert.equal(result.text.match(/#EXT-X-DISCONTINUITY/g).length,1);
  assert.match(result.text,/convertv9\/next.ts/);
});

test('do not cut on a generic transition, partial match or a different path or duration', () => {
  for (const s of [media.replace('segment_0008','segment_0007'),media.replace(insert,'#EXT-X-DISCONTINUITY'),
    media.replace('d3b54219','other'),media.replace('5.833','5.834'),media.replace('a.ts?keep=1',''),
    media.replace('#EXT-X-DISCONTINUITY\n#EXTINF:5,','#EXTINF:5,')]) {
    assert.equal(filterVod(s,base),null);
  }
});

test('pass through unsupported playlist state, live playlists and untrusted media hosts',()=>{
  for (const s of [media.replace('METHOD=NONE','METHOD=AES-128'),media.replace('#EXT-X-ENDLIST',''),
    media.replace('a.ts?keep=1','https://example.invalid/a.ts'),media.replace('#EXTINF:4,','#EXT-X-BYTERANGE:12@0\n#EXTINF:4,')]) {
    assert.equal(filterVod(s,base),null);
  }
});

test('follow a single child relative to the master, never choose between multiple tracks',async()=>{
  const seen = [];
  const result = await prepare('https://a.kvp1226.com/film/index.m3u8',async url=>{
    seen.push(url);
    return seen.length===1 ? master : media;
  });
  assert.equal(seen[1],base);
  assert.equal(result.removed,1);
  assert.equal(await prepare(base,async()=>master+'\n#EXT-X-STREAM-INF:BANDWIDTH=90000\nother.m3u8'),null);
  await assert.rejects(prepare(base,async()=>master.replace('720p/list.m3u8','https://example.invalid/next.m3u8')));
});

test('local route accepts an issued ID, supports GET and HEAD and falls back on network errors',async t=>{
  const app = express();
  const server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const origin = 'http://127.0.0.1:' + server.address().port;
  const local = mountHls(app,origin,async url=>{
    if (url===base) return media;
    throw Error('timeout');
  });
  const stream=await local({name:'Test',url:base});
  assert.match(stream.name,/Đã lọc/);
  assert.equal(stream.behaviorHints.notWebReady,true);
  const r=await fetch(stream.url);
  assert.equal(r.status,200);
  assert.match(r.headers.get('content-type'),/mpegurl/);
  assert.equal(r.headers.get('access-control-allow-origin'),'*');
  assert.equal(await r.text(),filterVod(media,base).text);
  assert.equal((await fetch(stream.url,{method:'HEAD'})).status,200);
  assert.equal((await fetch(origin+'/hls/missing.m3u8')).status,404);
  const orig=await local({name:'Test',url:base+'?failed=1'});
  assert.equal(orig.url,base+'?failed=1');
  assert.match(orig.name,/Gốc/);
});

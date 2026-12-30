'use strict';
const {test}=require('node:test');
const {once}=require('node:events');
const assert=require('node:assert/strict');
const {configuration,createServer}=require('../index');
const {extras}=require('../protocol');

test('preserve UTF-8, ampersands, plus and slashes in Stremio search extras',()=>{
  const q='Mùa 2 / A+B & C';
  assert.deepEqual(extras('movie/films/search='+encodeURIComponent(q)+'&skip=24&unused=x.json'),{search:q,skip:'24'});
});

test('default and configured routes, origin checks and protocol errors',async t=>{
  const cfg=configuration({VIETSTREAM:'0',PORT:17219});
  const api={genres:{drama:'Drama'},catalog:async args=>({metas:[args]}),meta:async({id})=>({meta:{id}})};
  const srv=createServer(cfg,api).listen(0,'127.0.0.1');
  t.after(()=>srv.close());
  await once(srv,'listening');
  const host='http://127.0.0.1:'+srv.address().port;
  for(const root of ['','/config/movie,drama']){
    const load=(path,opts)=>fetch(host+root+path,opts);
    const manifest=await load('/manifest.json');
    assert.equal((await manifest.json()).name,'Goose Film');
    const results=await (await load('/catalog/movie/kkphim-movie/search=A%26B%2FC%20D&skip=24.json')).json();
    assert.deepEqual(results.metas[0].extra,{search:'A&B/C D',skip:'24'});
    assert.equal((await (await load('/meta/series/kkphim%3Ademo.json')).json()).meta.id,'kkphim:demo');
    assert.deepEqual(await (await load('/stream/series/no-such-id.json')).json(),{streams:[]});
    assert.deepEqual(await (await load('/subtitles/movie/tt1375666/videoSize=10.json')).json(),{subtitles:[]});
    assert.equal((await load('/catalog/movie/x.json',{method:'OPTIONS'})).status,204);
    assert.equal((await load('/meta/series/a%2Fb.json')).status,400);
  }
  assert.equal((await fetch(host+'/config/unknown/manifest.json')).status,400);
  assert.equal((await fetch(host+'/package.json')).status,404);
  assert.equal((await fetch(host+'/session/abc.json')).status,404);
  assert.equal((await fetch(host+'/watch')).status,404);
});

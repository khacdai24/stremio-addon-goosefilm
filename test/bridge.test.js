'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createBridge,route}=require('../bridge');
const base='https://example.invalid/private';
const args={type:'movie',id:'kkphim:test'};
const original='https://a.kvp1226.com/film/index.m3u8';
test('encode search, skip, series identifiers and restrict paths',()=>{
  assert.equal(route('catalog',{type:'movie',id:'kkphim-movie',extra:{search:'a & b',skip:24}}),'/catalog/movie/kkphim-movie/search=a%20%26%20b&skip=24.json');
  assert.equal(route('stream',{type:'series',id:'kkphim:test:0'}),'/stream/series/kkphim:test:0.json');
  assert.throws(()=>route('meta',{...args,id:'../manifest'}));
});
test('VPS provides catalog and meta, Mac receives only sanitized direct URLs',async()=>{
  const read=async url=>{
    if (url.includes('/catalog/')) return {metas:[args]};
    if (url.includes('/meta/')) return {meta:{...args,name:'Test'}};
    return {streams:[{url:original,name:'Goose Film · Gốc\nTest',title:'HD',behaviorHints:{bad:true}}]};
  };
  const b=createBridge(base,read);
  const fail=()=>assert.fail();
  assert.equal((await b.wrap('catalog',fail)(args)).metas.length,1);
  assert.equal((await b.wrap('meta',fail)(args)).meta.name,'Test');
  const x=await b.stream(args,async s=>({...s,url:'filtered'}),fail);
  assert.deepEqual(x.streams,[{name:'Test',title:'HD',url:'filtered'}]);
  assert.deepEqual(b.health().counts.vps,{catalog:1,meta:1,stream:1});
});
test('connection failure switches immediately to Mac then retries after 20 seconds',async()=>{
  let now=0,calls=0;
  const b=createBridge(base,async()=>{ if(++calls===1) throw Error('offline'); return {metas:[args]}; },()=>now);
  const local=async()=>({local:true});
  assert((await b.wrap('catalog',local)(args)).local);
  assert((await b.wrap('meta',local)(args)).local);
  assert((await b.stream(args,()=>assert.fail(),local)).local);
  assert.equal(calls,1);
  now=20001;
  assert.equal((await b.wrap('catalog',local)(args)).metas.length,1);
  assert.equal(calls,2);
  assert(!b.health().cooldown);
});
test('bad response or remote-only stream uses the original Mac resolver',async()=>{
  for (const payload of [{}, {streams:[]}, {streams:[{name:'Goose Film · Gốc\nFoo',title:'HD',url:base+'/hls/a.m3u8'}]}]) {
    const b=createBridge(base,async()=>payload);
    const x=await b.stream(args,()=>assert.fail(),async()=>({local:true}));
    assert.equal(x.local,true);
  }
});

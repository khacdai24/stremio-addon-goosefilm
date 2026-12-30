'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const express=require('express');
const {once}=require('node:events');
const {createCombined}=require('../combined');
const {createSources,fromDetail,parseStreams,site,publicPlaylist}=require('../sources');
const {filterVod,restoreOriginals}=require('../hls');
const {firstVideoTime,verify}=require('../verify-video');
const root='https://a.kvp1226.com/film/';
const file=root+'index.m3u8';
const header='#EXTM3U\n#EXT-X-VERSION:3\n';
const part=x=>'#EXTINF:5,\n'+x+'\n';
const d='#EXT-X-DISCONTINUITY\n';
const end='#EXT-X-ENDLIST\n';
const colored=header+part(root+'a.ts')+d+part(root+'convertv9/b.ts')+d+part(root+'convertv9/c.ts')+d+part(root+'d.ts')+end;
test('restore a continuous group in full or preserve the exact original',async()=>{
  const signal=AbortSignal.timeout(2000);
  const run=async times=>restoreOriginals({text:colored},(group,s)=>verify(group,s,async url=>times[url.split('/').pop()[0]]),signal);
  const good=await run({a:2000,b:7000,c:12000,d:17000});
  assert.equal(good.restored,2);
  assert.equal(good.text,colored.replaceAll('convertv9/','').replaceAll(d,''));
  for(const c of [13000,null,NaN,undefined]){
    const bad=await run({a:2000,b:7000,c,d:17000});
    assert.equal(bad.restored,0);assert.equal(bad.text,colored);
  }
  assert.equal(firstVideoTime(Buffer.alloc(560)),null);
});
test('isolate only numbered ad sequences between film segments',()=>{
  const block=part('/ads/abc/segment_0001.ts')+part('/ads/abc/segment_0002.ts');
  const s=header+part(root+'a.ts')+d+block+d+part(root+'b.ts')+end;
  assert.equal(filterVod(s,file).removed,1);
  for(const v of [s.replaceAll('/ads/','/film/'),s.replace('0002','0004'),s.replace('film/b.ts','next/b.ts'),s.replace(d,''),s.replace(block,part('/ads/abc/segment_0001.ts'))])assert.equal(filterVod(v,file),null);
});
test('convert catalog episode index to a season and episode, reject mismatches',()=>{
  const detail={movie:{slug:'test',tmdb:{id:123,type:'tv'}}};
  const series=(_m,_e,i)=>({season:2,episode:i+1,hasNext:i===0});
  assert.deepEqual(fromDetail('series','kkphim:test:0',detail,series),{id:'tmdb:123:2:1',next:'kkphim:test:1'});
  assert.equal(fromDetail('movie','kkphim:test',detail,series),null);
  assert.equal(fromDetail('series','kkphim:test:2',detail,series).next,null);
  assert.equal(fromDetail('series','kkphim:other:0',detail,series),null);
});
const alt={url:site+'/clean.m3u8?url=one',name:'Phim4K\nHD · Vietsub',description:'Test\nSạch QC'};
test('remove duplicate providers, unsafe URLs, torrents and untrusted headers',()=>{
  const {streams,missing}=parseStreams({streams:[{...alt,behaviorHints:{proxyHeaders:{}}},alt,{...alt,infoHash:'hash'},{...alt,url:'magnet:foo'},{...alt,url:'https://example.invalid/clean.m3u8'},{name:'Torrent đã lọc',url:alt.url},{...alt,name:'KKphim\nHD · Vietsub',url:site+'/clean.m3u8?url='+encodeURIComponent(file)}]});
  assert.equal(streams.length,1);assert.equal(missing.length,1);
  assert.equal(missing[0].url,file);
  assert(!streams[0].behaviorHints.proxyHeaders);assert.doesNotMatch(streams[0].title,/Sạch/);
});
test('HLS retains tracks and byte ranges, rejects non-media and local URLs',()=>{
  const body=header+'#EXT-X-MEDIA:URI="track.m3u8"\n#EXT-X-STREAM-INF:BANDWIDTH=100\nrel.m3u8';
  const out=publicPlaylist(body,alt.url);
  assert(out.includes(site+'/track.m3u8') && out.includes(site+'/rel.m3u8'));
  for(const s of ['<html>',body.replace('rel.m3u8','http://127.0.0.1/'),body.replace('rel.m3u8','https://127.0.0.1/x')])assert.throws(()=>publicPlaylist(s,alt.url));
});
const cues='1\n00:01:00,000 --> 00:01:03,100\nXin chào!\n';
test('only serve Vietnamese subtitles with verified path and timed text',async()=>{
  for(const [url,body,n] of [[site+'/subtitles/auto/movie/tt12042730.srt',cues,1],[site+'/subtitles/auto/movie/tt12042730.srt','error',0],[site+'/other',cues,0]]){
    const s=createSources({read:async q=>q.endsWith('.json')?{subtitles:[{lang:'vie',url}]}:body});
    assert.equal((await s.subtitles('movie','tt12042730')).length,n);
  }
});
async function setup(t,{read,primary,enabled=true}){
  const app=express(),server=app.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const local=Object.assign(x=>x,{onPlay(){},getText(){}});
  return createCombined({app,origin,preview:{close(){}},local,primary,read,enabled});
}
const kk={name:'Goose Film · Gốc',title:'Goose Film • Vietsub • 1080p',url:file};
test('primary survives Worker timeout or disabled integration',async t=>{
  let n=0;
  for(const enabled of [true,false]){
    const c=await setup(t,{enabled,primary:async()=>({streams:[kk]}),read:async()=>{n++;throw Error('unavailable')}});
    const result=await c.resolve({id:'tt12042730',type:'movie'});
    const raw=await fetch(result.streams[0].url,{redirect:'manual'});
    assert.equal(raw.status,302);assert.equal(raw.headers.get('location'),file);
  }
  assert.equal(n,2);
});
test('Worker remains available when primary throws, same-language fallback and one-ahead prefetch',async t=>{
  let lookups=0;
  const read=async url=>{
    if(url.includes('/subtitles/'))return {subtitles:[]};
    if(url.endsWith('.json')){
      lookups++;
      return {streams:[alt,{...alt,name:'YanHH3D\n4K · Thuyết Minh',url:site+'/yan.m3u8?src=other'},{...alt,name:'Tram3D\nHD · Vietsub',url:site+'/clean.m3u8?url=two'}]};
    }
    if(url.endsWith('one'))throw Error('fallback');
    assert(url.endsWith('two'));return header+part(root+'a.ts')+end;
  };
  const c=await setup(t,{primary:async()=>{throw Error('offline')},read});
  const args={type:'series',id:'tt0903747:1:1'};
  const [a,b]=await Promise.all([c.resolve(args),c.resolve(args)]);
  assert.deepEqual(a,b);assert.equal(a.streams.length,3);assert.equal(lookups,1);
  const u=a.streams[0].url;
  assert.equal((await fetch(u,{method:'HEAD'})).status,200);
  assert.equal(c.health().prefetch,0);
  assert((await fetch(u).then(r=>r.text())).includes(root+'a.ts'));
  await fetch(u);
  assert.equal(lookups,2);
  const r=await c.resolve({...args,id:'tt0903747:1:2'});
  assert.equal(r.streams.length,3);assert.equal(c.health().used,1);
  assert.equal(c.health().prefetch,1);
  assert.equal((await fetch(u.replace(/alt\/.+/,'alt/missing.m3u8'))).status,404);
});

test('inline subtitle and standalone SRT share one verified file',async t=>{
  const read=async url=>{
    if(url.includes('/stream/'))return {streams:[alt]};
    if(url.endsWith('.srt'))return cues;
    return {subtitles:[{url:site+'/subtitles/auto/movie/tt1375666.srt',lang:'vie'}]};
  };
  const c=await setup(t,{primary:async()=>({streams:[kk]}),read});
  const args={type:'movie',id:'tt1375666'};
  const [a,b]=await Promise.all([c.resolve(args),c.subtitles(args)]);
  assert.equal(a.streams.length,2);
  assert.deepEqual(a.streams[0].subtitles,b.subtitles);
  assert.deepEqual(a.streams[1].subtitles,b.subtitles);
  assert.equal((await fetch(b.subtitles[0].url).then(r=>r.text())),cues);
  assert.equal(c.health().tracks,1);
});
test('restore convertv7 only after validation and preserve duration',async()=>{
  const text=colored.replaceAll('convertv9','convertv7');
  const good=await restoreOriginals({text},async group=>group.every(x=>!x.url.includes('convertv7')),AbortSignal.timeout(500));
  assert.equal(good.restored,2);
  assert.equal(good.text,text.replaceAll('convertv7/','').replaceAll(d,''));
});
test('local backup of same language remains available on playlist 403',async t=>{
  const read=async url=>{
    if(url.includes('/stream/'))return {streams:[alt]};
    throw Error('403');
  };
  const c=await setup(t,{primary:async()=>({streams:[kk]}),read});
  const result=await c.resolve({type:'movie',id:'tt1375666'});
  const r=await fetch(result.streams[1].url,{redirect:'manual'});
  assert.equal(r.status,302);
  assert.equal(r.headers.get('location'),file);
  assert.equal(c.health().failover,1);
});

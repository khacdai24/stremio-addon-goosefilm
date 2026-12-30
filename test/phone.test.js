'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {configuration,createServer}=require('../index');
const {sanitize}=require('../mobile');
const source='https://s5.phim1280.tv/film/master.m3u8';
const vod='#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:5.5,\nhttps://s5.phim1280.tv/film/hd/one.ts\n#EXT-X-ENDLIST\n';
const domain='https://test.invalid';
const path='/'+require('node:crypto').randomBytes(24).toString('hex');
const base=domain+path;
test('isolated private root and incorrect server settings',()=>{
  for(const b of ['http://test.invalid'+path,domain,base+'/',base+'?s=1'])assert.throws(()=>configuration({PUBLIC_BASE_URL:b}));
  assert.equal(configuration({PUBLIC_BASE_URL:base}).mode,'vps');
});
test('mobile accepts only plain VOD from the issued media directory',()=>{
  assert.equal(sanitize(vod,source),vod);
  for(const other of ['https://other.invalid/film/hd/x.ts','https://s5.phim1280.tv/film2/x.ts',
    'https://s5.phim1280.tv/film/../x.ts','data:text/plain,ignore','https://s5.phim1280.tv/film/h.ts\n#EXT-X-KEY:METHOD=AES-128'])
    assert.ok(!sanitize(vod.replace(/https:.+/,other),source));
  assert.ok(!sanitize(vod.replace('#EXT-X-ENDLIST',''),source));
});
test('Stremio manifest, iOS fallback, repeat lookups, same-origin upload, reusing prepared videos',async t=>{
  const library={genres:{action:'Action'},primary:async()=>({streams:[{name:'Test',title:'Vietsub',url:source}]}),
    catalog:async()=>({metas:[]}),meta:async()=>({meta:null})};
  const cfg=configuration({PUBLIC_BASE_URL:base,VIETSTREAM:'0'});
  const axios=require('axios');
  t.mock.method(axios,'get',async()=>{throw Error('offline')});
  const srv=createServer(cfg,library).listen(0,'127.0.0.1');
  t.after(()=>srv.close());
  await once(srv,'listening');
  const host='http://127.0.0.1:'+srv.address().port;
  const request=(u,opts)=>fetch(host+path+u,opts);
  assert.equal((await fetch(host+'/manifest.json')).status,404);
  assert.equal((await request('/manifest.json')).headers.get('access-control-allow-origin'),'*');
  const m=await (await request('/config/movie,action/manifest.json')).json();
  assert.equal(m.name,'Goose Film');
  assert.deepEqual(m.catalogs.map(x=>x.id),['kkphim-movie','genre-action']);
  const streams=async()=>(await (await request('/stream/movie/tt1375666.json')).json()).streams;
  const [watch,raw]=await streams();
  assert.equal(raw.url,source);
  assert.equal(raw.behaviorHints.notWebReady,false);
  assert.equal((await streams())[0].externalUrl,watch.externalUrl);
  const id=watch.externalUrl.split('#').pop();
  const endpoint='/session/'+id+'.json';
  const headers={'content-type':'application/json','x-goose-player':'1',origin:domain};
  const upload=(text,o=domain)=>request(endpoint,{method:'POST',headers:{...headers,origin:o},body:JSON.stringify({text})});
  assert.equal((await request(endpoint)).headers.get('access-control-allow-origin'),null);
  assert.equal((await upload(vod,'https://other.invalid')).status,403);
  assert.equal((await upload(vod.replace('one.ts','one.mp4'))).status,422);
  const {url}=await (await upload(vod)).json();
  assert.equal((await streams())[0].url,url);
  const m3u=await request(url.slice(base.length));
  assert.match(m3u.headers.get('content-type'),/mpegurl/);
  assert.equal(await m3u.text(),vod);
});

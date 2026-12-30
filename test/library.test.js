'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const {createLibrary,seriesData} = require('../library');

function mock(t, body) {
  const read = t.mock.fn(async url=>body(new URL(url)));
  return {...createLibrary(read), read};
}

const media = path => 'https://video.kvp1226.com/' + path + '.m3u8';
const row = (n, path) => ({name:'Tập ' + n, link_m3u8:media(path)});
const sample = {
  movie:{name:'Thử nghiệm (Phần 2)', type:'series',slug:'thu-phan-2',quality:'FHD'},
  episodes:[
    {server_name:'Thuyết Minh',server_data:[row(3,'d3'),row(1,'d1')]},
    {server_name:'Vietsub',server_data:[row(1,'a'),row(2,'b'),row(3,'c')]},
    {server_name:'Vietsub',server_data:[row(1,'a'),row(2,'b')]}
  ]
};

test('stable zero-based IDs resolve the same episode across missing and rearranged audio tracks',async t=>{
  const {primary,meta}=mock(t,()=>sample);
  const id='kkphim:thu-phan-2';
  const {meta:show}=await meta({type:'series',id});
  assert.equal(show.videos.length,3);
  assert.equal(show.videos[0].id,id+':0');
  assert.equal(show.videos[0].season,2);
  const urls=async i=>(await primary({type:'series',id:id+':'+i})).streams.map(x=>x.url);
  assert.deepEqual(await urls(0),[media('a'),media('d1')]);
  assert.deepEqual(await urls(1),[media('b')]);
  assert.deepEqual(await urls(2),[media('c'),media('d3')]);
  assert.deepEqual(await urls(3),[]);
  assert.deepEqual(seriesData(sample.movie,sample.episodes,2),{season:2,episode:3,hasNext:false});
});

test('reject malformed identifiers without querying the index',async t=>{
  const {read,primary,catalog,detail}=mock(t,()=>sample);
  await assert.rejects(detail('../broken'));
  for (const id of ['kkphim:../broken','kkphim:test:0','tmdb:7:1:2','tt1234567:2:1']) {
    assert.deepEqual((await primary({type:'movie',id})).streams,[]);
  }
  assert.deepEqual((await catalog({type:'movie',id:'genre-__proto__'})).metas,[]);
  assert.equal(read.mock.callCount(),0);
});

test('match the requested season by exact external ID even when another season is returned first', async t=>{
  const m={...sample.movie,tmdb:{id:'301',season:2},origin_name:'Foo (Season 2)'};
  m.slug='test-season';
  const requests = [];
  const {primary}=mock(t,url=>{
    requests.push(url.pathname);
    if (url.pathname==='/tmdb/tv/301') return {movie:{...m,tmdb:{id:'301',season:4}},episodes:sample.episodes};
    if (url.pathname==='/v1/api/tim-kiem' && url.searchParams.get('keyword')==='Foo') return {data:{items:[m]}};
    if (url.pathname==='/phim/test-season') return {...sample,movie:m};
  });
  const result=await primary({type:'series',id:'tmdb:301:2:2'});
  assert.deepEqual(result.streams.map(s=>s.url),[media('b')]);
  assert.equal(requests.length,3);
  assert.deepEqual(await primary({type:'series',id:'tmdb:301:3:2'}),{streams:[]});
});

test('IMDb resolves through Cinemeta when a provider record has no foreign keys',async t=>{
  const movie={slug:'mock-title',name:'Phim',origin_name:'Test movie',type:'single',year:2014};
  const {primary}=mock(t,url=>{
    if (url.hostname==='v3-cinemeta.strem.io') return {meta:{id:'tt5678901',name:'Test movie',releaseInfo:'2014'}};
    if (url.pathname==='/v1/api/tim-kiem') return {data:{items:[{...movie,slug:'remake',year:2024},movie]}};
    if (url.pathname==='/phim/mock-title') return {movie,episodes:[{server_name:'Vietsub',server_data:[row(1,'film')]}]};
  });
  const {streams}=await primary({type:'movie',id:'tt5678901'});
  assert.equal(streams[0].url,media('film'));
  assert.equal(streams[0].title,'Goose Film • Vietsub');
});

test('mixed search pagination uses offsets after filtering and does not repeat results', async t=>{
  const {catalog}=mock(t,url=>{
    const page=Number(url.searchParams.get('page'));
    const items=Array.from({length:24},(_,i)=>({name:'Test',slug:'item-'+page+'-'+i,type:i%2?'series':'single'}));
    return {data:{items,params:{pagination:{totalPages:4}}}};
  });
  const read=skip=>catalog({type:'movie',id:'kkphim-movie',extra:{search:'abc',skip}});
  const [{metas:a},{metas:b}]=await Promise.all([read(0),read(24)]);
  assert.equal(a.length,24);
  assert.equal(b.length,24);
  assert.equal(new Set([...a,...b].map(m=>m.id)).size,48);
  assert.deepEqual((await read(48)).metas,[]);
});

test('legacy TV series retain one series ID for seasons released after the first year', async t=>{
  const key='tap-lam-nguoi-xau-phan-2';
  const movie={...sample.movie,slug:key,origin_name:'Breaking Bad (Season 2)',year:2009};
  const {primary,detail}=mock(t,url=>url.pathname==='/phim/'+key ? {...sample,movie} : null);
  assert.equal((await detail(key)).movie.imdb.id,'tt0903747');
  for (const id of ['tmdb:1396:2:2','tt0903747:2:2']) {
    const found=await primary({type:'series',id});
    assert.deepEqual(found.streams.map(s=>s.url),[media('b')]);
  }
});

test('use the direct provider IMDb index only when the returned ID is correct', async t=>{
  const {primary}=mock(t,url=>{
    if (url.pathname!=='/imdb/title/tt1234567'||url.searchParams.get('type')!=='tv') return null;
    return {...sample,movie:{...sample.movie,imdb:{id:'tt1234567'}}};
  });
  assert.equal((await primary({type:'series',id:'tt1234567:2:2'})).streams.length,1);
  assert.equal((await primary({type:'series',id:'tt1234567:3:2'})).streams.length,0);
});
